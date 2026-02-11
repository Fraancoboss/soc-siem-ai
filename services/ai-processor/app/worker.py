"""AI processor worker: consume from ingest queue, process, store results.

Features:
- Retry with exponential backoff (attempt count tracked per message)
- Dead letter queue for permanently failed items
- Idempotent DB writes via INSERT ... ON CONFLICT
- correlation_id propagated through all log lines
- Prometheus metrics for every stage
"""

import json
import time
import uuid
from datetime import datetime

import structlog
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.config import settings
from app.pipeline import run_pipeline
from soc_shared.constants import (
    MAX_RETRY_ATTEMPTS,
    REDIS_QUEUE_DEAD_LETTER,
    REDIS_QUEUE_INGEST,
    REDIS_QUEUE_PROCESSING,
    RETRY_BACKOFF_BASE_SECONDS,
)
from soc_shared.logging import bind_correlation, unbind_correlation
from soc_shared.metrics import (
    PROCESSOR_DURATION,
    PROCESSOR_ITEMS_DLQ,
    PROCESSOR_ITEMS_FAILED,
    PROCESSOR_ITEMS_PROCESSED,
    PROCESSOR_RETRIES,
    QUEUE_DEPTH_DEAD_LETTER,
    QUEUE_DEPTH_INGEST,
)
from soc_shared.redis_client import get_redis
from soc_shared.schemas import IntelItem

logger = structlog.get_logger()

# Database engine for the worker
engine = create_async_engine(settings.database_url, pool_size=5, max_overflow=10)
SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


async def store_result(item: IntelItem, analysis_result) -> None:
    """Store article + AI analysis idempotently via ON CONFLICT."""
    async with SessionLocal() as db:
        url_hash = item.url_hash()

        # ── Upsert source ──
        source_row = (
            await db.execute(
                text("SELECT id FROM sources WHERE name = :n"),
                {"n": item.source_name},
            )
        ).first()

        if source_row:
            source_id = source_row[0]
        else:
            source_id = uuid.uuid4()
            await db.execute(
                text(
                    "INSERT INTO sources (id, name, url, source_type, is_active) "
                    "VALUES (:id, :name, :url, :type, :is_active) "
                    "ON CONFLICT (name) DO NOTHING"
                ),
                {
                    "id": source_id,
                    "name": item.source_name,
                    "url": item.url,
                    "type": "rss",
                    "is_active": True,
                },
            )
            # Re-fetch in case of race condition
            source_row = (
                await db.execute(
                    text("SELECT id FROM sources WHERE name = :n"),
                    {"n": item.source_name},
                )
            ).first()
            if source_row:
                source_id = source_row[0]

        # ── Upsert article (idempotent by url_hash) ──
        article_id = uuid.uuid4()
        await db.execute(
            text(
                "INSERT INTO articles (id, source_id, correlation_id, title, url, url_hash, "
                "raw_content, published_at, fetched_at) "
                "VALUES (:id, :sid, :cid, :title, :url, :hash, :content, :pub, :fetch) "
                "ON CONFLICT (url_hash) DO UPDATE SET "
                "title = EXCLUDED.title, raw_content = EXCLUDED.raw_content"
            ),
            {
                "id": article_id,
                "sid": source_id,
                "cid": item.correlation_id,
                "title": item.title,
                "url": item.url,
                "hash": url_hash,
                "content": item.raw_content,
                "pub": item.published_at,
                "fetch": item.fetched_at,
            },
        )

        # Get actual article_id (may differ if article existed)
        row = (
            await db.execute(
                text("SELECT id FROM articles WHERE url_hash = :h"),
                {"h": url_hash},
            )
        ).first()
        if row:
            article_id = row[0]

        # ── Upsert AI analysis (idempotent by article_id) ──
        entities_json = json.dumps(
            analysis_result.entities.model_dump() if analysis_result.entities else {}
        )

        await db.execute(
            text(
                "INSERT INTO ai_analyses (id, article_id, summary, category, "
                "severity_score, entities, model_used, processed_at) "
                "VALUES (:id, :aid, :summary, :cat, :score, CAST(:ent AS jsonb), :model, :ts) "
                "ON CONFLICT (article_id) DO UPDATE SET "
                "summary = EXCLUDED.summary, category = EXCLUDED.category, "
                "severity_score = EXCLUDED.severity_score, entities = EXCLUDED.entities, "
                "model_used = EXCLUDED.model_used, processed_at = EXCLUDED.processed_at"
            ),
            {
                "id": uuid.uuid4(),
                "aid": article_id,
                "summary": analysis_result.summary,
                "cat": str(analysis_result.category),
                "score": analysis_result.severity_score,
                "ent": entities_json,
                "model": analysis_result.model_used,
                "ts": datetime.utcnow(),
            },
        )

        await db.commit()
        logger.info("result_stored", article_id=str(article_id), stage="store")


async def send_to_dead_letter(item: IntelItem, reason: str) -> None:
    """Move a permanently failed item to the dead letter queue."""
    redis = await get_redis()
    item.last_error = reason
    await redis.lpush(REDIS_QUEUE_DEAD_LETTER, item.model_dump_json())
    PROCESSOR_ITEMS_DLQ.inc()
    logger.warning("item_dead_lettered", reason=reason, attempts=item.attempt, stage="dlq")


async def requeue_with_backoff(item: IntelItem, error: str) -> None:
    """Re-enqueue an item with incremented attempt count and backoff delay."""
    redis = await get_redis()
    item.attempt += 1
    item.last_error = error

    # Simple backoff: sleep before requeuing (5s, 10s, 20s)
    backoff = RETRY_BACKOFF_BASE_SECONDS * (2 ** (item.attempt - 1))
    logger.info(
        "item_requeued",
        attempt=item.attempt,
        backoff_seconds=backoff,
        error=error,
        stage="retry",
    )
    PROCESSOR_RETRIES.inc()

    import asyncio
    await asyncio.sleep(backoff)
    await redis.lpush(REDIS_QUEUE_INGEST, item.model_dump_json())


async def update_queue_gauges() -> None:
    """Update Prometheus gauges for queue depths."""
    redis = await get_redis()
    QUEUE_DEPTH_INGEST.set(await redis.llen(REDIS_QUEUE_INGEST))
    QUEUE_DEPTH_DEAD_LETTER.set(await redis.llen(REDIS_QUEUE_DEAD_LETTER))


async def process_queue() -> int:
    """Pop items from ingest queue and process them. Returns count processed."""
    redis = await get_redis()
    processed = 0

    for _ in range(settings.batch_size):
        raw = await redis.rpop(REDIS_QUEUE_INGEST)
        if not raw:
            break

        item: IntelItem | None = None
        try:
            item = IntelItem.model_validate_json(raw)
            bind_correlation(
                item.correlation_id,
                source=item.source_name,
                stage="process",
            )

            start = time.monotonic()
            result = await run_pipeline(item)
            elapsed = time.monotonic() - start

            await store_result(item, result)
            processed += 1

            PROCESSOR_ITEMS_PROCESSED.labels(category=str(result.category)).inc()
            PROCESSOR_DURATION.observe(elapsed)
            logger.info(
                "item_processed",
                category=str(result.category),
                severity_score=result.severity_score,
                latency_ms=round(elapsed * 1000),
                stage="done",
            )

        except Exception as exc:
            error_type = type(exc).__name__
            error_msg = str(exc)[:200]
            PROCESSOR_ITEMS_FAILED.labels(error_type=error_type).inc()
            logger.exception("process_item_failed", error_type=error_type, stage="error")

            if item is not None:
                if item.attempt >= MAX_RETRY_ATTEMPTS:
                    await send_to_dead_letter(item, f"{error_type}: {error_msg}")
                else:
                    await requeue_with_backoff(item, f"{error_type}: {error_msg}")
        finally:
            unbind_correlation()

    # Update queue depth gauges
    await update_queue_gauges()

    return processed

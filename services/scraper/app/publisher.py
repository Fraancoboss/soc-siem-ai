import time

import structlog

from soc_shared.constants import REDIS_PROCESSED_SET, REDIS_QUEUE_INGEST
from soc_shared.logging import bind_correlation, unbind_correlation
from soc_shared.metrics import SCRAPER_ITEMS_PUBLISHED
from soc_shared.redis_client import get_redis
from soc_shared.schemas import IntelItem

logger = structlog.get_logger()


async def publish_items(items: list[IntelItem]) -> int:
    """Publish normalized items to ingest queue, skipping duplicates.

    Returns the number of new items published.
    """
    redis = await get_redis()
    published = 0

    for item in items:
        url_hash = item.url_hash()
        bind_correlation(item.correlation_id, source=item.source_name, stage="publish")

        # Dedup check
        already_seen = await redis.sismember(REDIS_PROCESSED_SET, url_hash)
        if already_seen:
            logger.debug("item_duplicate_skipped")
            unbind_correlation()
            continue

        # Push to ingest queue and mark as seen
        await redis.lpush(REDIS_QUEUE_INGEST, item.model_dump_json())
        await redis.sadd(REDIS_PROCESSED_SET, url_hash)
        published += 1
        SCRAPER_ITEMS_PUBLISHED.labels(source=item.source_name).inc()
        logger.info("item_published")
        unbind_correlation()

    logger.info(
        "publish_batch_completed",
        total=len(items),
        new=published,
        duplicates=len(items) - published,
    )
    return published

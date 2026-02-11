from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.middleware.auth import require_api_key
from soc_shared.constants import (
    REDIS_QUEUE_DEAD_LETTER,
    REDIS_QUEUE_INGEST,
    REDIS_PROCESSED_SET,
)
from soc_shared.redis_client import get_redis

router = APIRouter(tags=["health"])


@router.get("/health")
async def health_check(db: AsyncSession = Depends(get_db)):
    """Public health check — used by monitoring and load balancers."""
    checks = {"status": "ok", "database": "unknown", "redis": "unknown"}

    # Check database
    try:
        await db.execute(text("SELECT 1"))
        checks["database"] = "connected"
    except Exception as e:
        checks["database"] = f"error: {e}"
        checks["status"] = "degraded"

    # Check Redis
    try:
        redis = await get_redis()
        await redis.ping()
        checks["redis"] = "connected"
    except Exception as e:
        checks["redis"] = f"error: {e}"
        checks["status"] = "degraded"

    return checks


@router.get("/health/detailed", dependencies=[Depends(require_api_key)])
async def detailed_health(db: AsyncSession = Depends(get_db)):
    """Protected detailed health — includes queue depths and DB stats."""
    checks = await health_check(db)

    try:
        redis = await get_redis()
        checks["queues"] = {
            "ingest_depth": await redis.llen(REDIS_QUEUE_INGEST),
            "dead_letter_depth": await redis.llen(REDIS_QUEUE_DEAD_LETTER),
            "processed_total": await redis.scard(REDIS_PROCESSED_SET),
        }
    except Exception:
        checks["queues"] = "error"

    try:
        row = (await db.execute(text("SELECT count(*) FROM articles"))).scalar()
        checks["articles_total"] = row or 0
    except Exception:
        checks["articles_total"] = "error"

    return checks

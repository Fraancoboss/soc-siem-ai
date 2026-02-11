import uuid
from datetime import datetime, timezone

import structlog
from sqlalchemy import Boolean, Column, MetaData, String, Table
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.source_registry import SourceConfig

logger = structlog.get_logger()

metadata = MetaData()

sources_table = Table(
    "sources",
    metadata,
    Column("id", UUID(as_uuid=True)),
    Column("name", String(255)),
    Column("url", String(2048)),
    Column("source_type", String(50)),
    Column("is_active", Boolean),
    Column("is_premium", Boolean),
    Column("schedule_cron", String(100)),
)


async def sync_sources(session: AsyncSession, sources: list[SourceConfig]) -> int:
    if not sources:
        return 0

    rows = [
        {
            "id": uuid.uuid4(),
            "name": source.name,
            "url": source.url,
            "source_type": source.source_type,
            "is_active": source.is_active,
            "is_premium": False,
            "schedule_cron": None,
        }
        for source in sources
    ]

    stmt = insert(sources_table).values(rows)
    stmt = stmt.on_conflict_do_update(
        index_elements=["name"],
        set_={
            "url": stmt.excluded.url,
            "source_type": stmt.excluded.source_type,
            "is_active": stmt.excluded.is_active,
            "schedule_cron": stmt.excluded.schedule_cron,
        },
    )

    await session.execute(stmt)

    logger.info(
        "source_registry_synced",
        sources=len(rows),
        synced_at=datetime.now(timezone.utc).isoformat(),
    )
    return len(rows)

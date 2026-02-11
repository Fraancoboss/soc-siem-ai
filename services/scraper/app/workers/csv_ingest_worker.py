from collections.abc import Awaitable, Callable

import httpx
import structlog
from sqlalchemy.ext.asyncio import AsyncSession

logger = structlog.get_logger()

CsvIngestFn = Callable[[str, str, AsyncSession], Awaitable[int]]
CsvFallbackFn = Callable[[str, AsyncSession], Awaitable[int]]


class CSVIngestWorker:
    def __init__(
        self,
        *,
        name: str,
        url: str,
        ingest_fn: CsvIngestFn,
        params: dict[str, str | int] | None = None,
        fallback_fn: CsvFallbackFn | None = None,
    ):
        self.name = name
        self.url = url
        self.ingest_fn = ingest_fn
        self.params = params or {}
        self.fallback_fn = fallback_fn

    async def run(self, session: AsyncSession) -> int:
        try:
            async with httpx.AsyncClient(
                timeout=60,
                follow_redirects=True,
                headers={"User-Agent": "SOC-SIEM-AI/1.0 (+https://localhost)"},
            ) as client:
                response = await client.get(self.url, params=self.params)
                response.raise_for_status()
                csv_payload = response.text
        except httpx.HTTPStatusError as exc:
            if self.fallback_fn is None:
                raise
            logger.warning(
                "csv_ingest_primary_unavailable",
                source=self.name,
                status_code=exc.response.status_code,
            )
            count = await self.fallback_fn(self.name, session)
            logger.info("csv_ingest_fallback_completed", source=self.name, rows=count)
            return count

        count = await self.ingest_fn(self.name, csv_payload, session)
        logger.info("csv_ingest_completed", source=self.name, rows=count)
        return count

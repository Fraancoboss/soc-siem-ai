from collections.abc import Awaitable, Callable
from typing import Any

import httpx
import structlog
from sqlalchemy.ext.asyncio import AsyncSession

logger = structlog.get_logger()

JsonPayload = dict[str, Any] | list[Any]
JsonIngestFn = Callable[[str, JsonPayload, AsyncSession], Awaitable[int]]


class JSONIngestWorker:
    def __init__(
        self,
        *,
        name: str,
        url: str,
        ingest_fn: JsonIngestFn,
        params: dict[str, str | int] | None = None,
    ):
        self.name = name
        self.url = url
        self.ingest_fn = ingest_fn
        self.params = params or {}

    async def run(self, session: AsyncSession) -> int:
        async with httpx.AsyncClient(
            timeout=45,
            follow_redirects=True,
            headers={"User-Agent": "SOC-SIEM-AI/1.0 (+https://localhost)"},
        ) as client:
            response = await client.get(self.url, params=self.params)
            response.raise_for_status()
            payload = response.json()

        count = await self.ingest_fn(self.name, payload, session)
        logger.info("json_ingest_completed", source=self.name, rows=count)
        return count

from datetime import datetime

import feedparser
import httpx
import structlog

from app.sources.base import BaseScraper
from soc_shared.schemas import IntelItem

logger = structlog.get_logger()


class RSSGenericScraper(BaseScraper):
    """Generic RSS/Atom feed scraper. Subclass and set _name and _url."""

    _name: str = ""
    _url: str = ""

    @property
    def name(self) -> str:
        return self._name

    @property
    def url(self) -> str:
        return self._url

    async def fetch(self) -> list[IntelItem]:
        items: list[IntelItem] = []

        async with httpx.AsyncClient(
            timeout=30,
            follow_redirects=True,
            headers={"User-Agent": "SOC-SIEM-AI/1.0 (+https://localhost)"},
        ) as client:
            try:
                response = await client.get(self.url)
                response.raise_for_status()
            except httpx.HTTPError as exc:
                status_code = exc.response.status_code if exc.response is not None else None
                logger.warning(
                    "rss_fetch_unavailable",
                    source=self.name,
                    url=self.url,
                    status_code=status_code,
                )
                return []

        feed = feedparser.parse(response.text)
        logger.info("rss_fetched", source=self.name, entries=len(feed.entries))

        for entry in feed.entries:
            published = None
            if hasattr(entry, "published_parsed") and entry.published_parsed:
                published = datetime(*entry.published_parsed[:6])

            # Extract content - prefer summary, fall back to content
            content = ""
            if hasattr(entry, "summary"):
                content = entry.summary
            elif hasattr(entry, "content") and entry.content:
                content = entry.content[0].get("value", "")

            items.append(
                IntelItem(
                    title=entry.get("title", "Untitled"),
                    url=entry.get("link", ""),
                    source_name=self.name,
                    raw_content=content,
                    published_at=published,
                )
            )

        return items

from abc import ABC, abstractmethod

from soc_shared.schemas import IntelItem


class BaseScraper(ABC):
    """Base class for all intelligence source scrapers.

    To add a new source:
    1. Create a new file in sources/
    2. Inherit from BaseScraper
    3. Implement name, url, fetch(), and parse()
    4. Register in scheduler.py
    """

    @property
    @abstractmethod
    def name(self) -> str:
        """Unique name for this source."""
        ...

    @property
    @abstractmethod
    def url(self) -> str:
        """URL of the source feed or page."""
        ...

    @abstractmethod
    async def fetch(self) -> list[IntelItem]:
        """Fetch and return normalized intelligence items from this source."""
        ...

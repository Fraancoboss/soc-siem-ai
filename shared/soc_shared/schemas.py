import hashlib
from datetime import datetime

from pydantic import BaseModel, Field

from soc_shared.constants import Category, Severity


class IntelItem(BaseModel):
    """Canonical normalized format for all ingested intelligence items."""

    title: str
    url: str
    source_name: str
    raw_content: str = ""
    published_at: datetime | None = None
    fetched_at: datetime = Field(default_factory=datetime.utcnow)
    correlation_id: str = ""

    # Retry metadata (populated by queue consumer, not by scrapers)
    attempt: int = 0
    last_error: str = ""

    def url_hash(self) -> str:
        """Deterministic hash for deduplication."""
        return hashlib.sha256(self.url.encode()).hexdigest()

    def compute_correlation_id(self) -> str:
        """Stable correlation_id: sha256(source_name + url).

        This ID follows the item through scraper → queue → ai-processor → DB → API.
        """
        raw = f"{self.source_name}:{self.url}"
        return hashlib.sha256(raw.encode()).hexdigest()[:16]

    def model_post_init(self, __context) -> None:
        if not self.correlation_id:
            self.correlation_id = self.compute_correlation_id()


class ExtractedEntities(BaseModel):
    """Entities extracted by AI from an intelligence item."""

    companies: list[str] = Field(default_factory=list)
    cves: list[str] = Field(default_factory=list)
    sectors: list[str] = Field(default_factory=list)
    threat_actors: list[str] = Field(default_factory=list)
    countries: list[str] = Field(default_factory=list)


class AIAnalysisResult(BaseModel):
    """Result of the AI processing pipeline for a single item."""

    summary: str = ""
    category: Category = Category.GENERAL
    severity: Severity = Severity.INFO
    severity_score: int = Field(default=1, ge=1, le=10)
    entities: ExtractedEntities = Field(default_factory=ExtractedEntities)
    model_used: str = ""
    raw_response: dict | None = None

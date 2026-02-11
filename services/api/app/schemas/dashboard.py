from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel


class TimeSeriesPoint(BaseModel):
    date: date
    value: float


class NamedCount(BaseModel):
    name: str
    count: int


class ThreatPostureResponse(BaseModel):
    days: int
    kev_trend: list[TimeSeriesPoint]
    top_vendors: list[NamedCount]
    epss_buckets: list[NamedCount]
    high_risk_count: int
    kev_total: int
    critical_kev_last_7d: int
    high_epss_vulnerabilities: int
    top_affected_vendor: str | None = None
    new_cves_today: int
    avg_severity_7d: float | None = None
    last_sync_at: datetime | None = None


class AIBenchmarkPoint(BaseModel):
    model: str
    elo: float
    type: Literal["open", "closed"] = "open"
    updated_at: datetime
    category_tags: str | None = None
    size: str | None = None
    license: str | None = None


class AIBenchmarkTrendPoint(BaseModel):
    date: date
    model: str
    elo: float


class AIBenchmarksResponse(BaseModel):
    top_models: list[AIBenchmarkPoint]
    elo_trend: list[AIBenchmarkTrendPoint]
    last_sync_at: datetime | None = None


class PriceSeriesData(BaseModel):
    series_key: str
    source: str
    points: list[TimeSeriesPoint]


class HardwarePricesResponse(BaseModel):
    range_months: int
    series: list[PriceSeriesData]
    memory_prices_note: str | None = None
    last_sync_at: datetime | None = None


class ThreatAlertItem(BaseModel):
    id: str
    title: str
    severity: int
    category: str
    sector: str
    cves: list[str]
    score: int
    published_at: datetime | None = None
    source: str


class DashboardAlertsResponse(BaseModel):
    alerts: list[ThreatAlertItem]


class MitreSummaryItem(BaseModel):
    id: str
    name: str
    count: int


class MitreSummaryResponse(BaseModel):
    top_tactics: list[MitreSummaryItem]
    top_techniques: list[MitreSummaryItem]

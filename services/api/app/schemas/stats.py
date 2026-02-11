from pydantic import BaseModel


class CategoryCount(BaseModel):
    category: str
    count: int


class SeverityDistribution(BaseModel):
    severity_score: int
    count: int


class SourceCount(BaseModel):
    source_name: str
    count: int


class TrendPoint(BaseModel):
    date: str
    count: int


class OverviewStats(BaseModel):
    total_articles: int
    articles_today: int
    sources_active: int
    avg_severity: float
    categories: list[CategoryCount]
    severity_distribution: list[SeverityDistribution]
    top_sources: list[SourceCount]


class TrendResponse(BaseModel):
    period: str
    data: list[TrendPoint]

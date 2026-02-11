from datetime import datetime, timedelta

from sqlalchemy import case, cast, func, select, Date
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AIAnalysis, Article, Source
from app.schemas.stats import (
    CategoryCount,
    OverviewStats,
    SeverityDistribution,
    SourceCount,
    TrendPoint,
    TrendResponse,
)


async def get_overview(db: AsyncSession) -> OverviewStats:
    """Get dashboard overview statistics."""
    today = datetime.utcnow().date()

    # Total articles
    total = (await db.execute(select(func.count(Article.id)))).scalar() or 0

    # Articles today
    articles_today = (
        await db.execute(
            select(func.count(Article.id)).where(
                cast(Article.fetched_at, Date) == today
            )
        )
    ).scalar() or 0

    # Active sources
    sources_active = (
        await db.execute(
            select(func.count(Source.id)).where(Source.is_active.is_(True))
        )
    ).scalar() or 0

    # Average severity
    avg_sev = (
        await db.execute(select(func.avg(AIAnalysis.severity_score)))
    ).scalar() or 0.0

    # Category breakdown
    cat_rows = (
        await db.execute(
            select(AIAnalysis.category, func.count(AIAnalysis.id))
            .group_by(AIAnalysis.category)
            .order_by(func.count(AIAnalysis.id).desc())
        )
    ).all()
    categories = [CategoryCount(category=r[0], count=r[1]) for r in cat_rows]

    # Severity distribution
    sev_rows = (
        await db.execute(
            select(AIAnalysis.severity_score, func.count(AIAnalysis.id))
            .group_by(AIAnalysis.severity_score)
            .order_by(AIAnalysis.severity_score)
        )
    ).all()
    severity_distribution = [
        SeverityDistribution(severity_score=r[0], count=r[1]) for r in sev_rows
    ]

    # Top sources
    src_rows = (
        await db.execute(
            select(Source.name, func.count(Article.id))
            .join(Article.source)
            .group_by(Source.name)
            .order_by(func.count(Article.id).desc())
            .limit(10)
        )
    ).all()
    top_sources = [SourceCount(source_name=r[0], count=r[1]) for r in src_rows]

    return OverviewStats(
        total_articles=total,
        articles_today=articles_today,
        sources_active=sources_active,
        avg_severity=round(float(avg_sev), 2),
        categories=categories,
        severity_distribution=severity_distribution,
        top_sources=top_sources,
    )


async def get_trends(
    db: AsyncSession, days: int = 30
) -> TrendResponse:
    """Get article count trends over time."""
    since = datetime.utcnow() - timedelta(days=days)

    rows = (
        await db.execute(
            select(
                cast(Article.fetched_at, Date).label("date"),
                func.count(Article.id).label("count"),
            )
            .where(Article.fetched_at >= since)
            .group_by("date")
            .order_by("date")
        )
    ).all()

    data = [TrendPoint(date=str(r[0]), count=r[1]) for r in rows]

    return TrendResponse(period=f"{days}d", data=data)

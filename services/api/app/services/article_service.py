import uuid

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models import AIAnalysis, Article, Source


async def get_articles(
    db: AsyncSession,
    page: int = 1,
    per_page: int = 20,
    category: str | None = None,
    source_name: str | None = None,
    min_severity: int | None = None,
    include_premium_sources: bool = True,
) -> tuple[list[Article], int]:
    """Fetch paginated articles with optional filters."""
    query = (
        select(Article)
        .options(
            joinedload(Article.source),
            joinedload(Article.ai_analysis),
            joinedload(Article.tags),
        )
        .order_by(Article.published_at.desc().nullslast())
    )

    count_query = select(func.count(Article.id))

    # Apply filters
    joined_source = False

    if category:
        query = query.join(Article.ai_analysis).where(
            AIAnalysis.category == category
        )
        count_query = count_query.join(Article.ai_analysis).where(
            AIAnalysis.category == category
        )

    if source_name:
        query = query.join(Article.source).where(Source.name == source_name)
        count_query = count_query.join(Article.source).where(
            Source.name == source_name
        )
        joined_source = True

    if not include_premium_sources:
        if not joined_source:
            query = query.join(Article.source)
            count_query = count_query.join(Article.source)
        query = query.where(Source.is_premium.is_(False))
        count_query = count_query.where(Source.is_premium.is_(False))

    if min_severity is not None:
        if not category:
            query = query.join(Article.ai_analysis)
            count_query = count_query.join(Article.ai_analysis)
        query = query.where(AIAnalysis.severity_score >= min_severity)
        count_query = count_query.where(AIAnalysis.severity_score >= min_severity)

    # Get total count
    total = (await db.execute(count_query)).scalar() or 0

    # Paginate
    offset = (page - 1) * per_page
    query = query.offset(offset).limit(per_page)
    result = await db.execute(query)
    articles = list(result.unique().scalars().all())

    return articles, total


async def get_article_by_id(
    db: AsyncSession, article_id: uuid.UUID
) -> Article | None:
    """Fetch a single article with all relations."""
    query = (
        select(Article)
        .options(
            joinedload(Article.source),
            joinedload(Article.ai_analysis),
            joinedload(Article.tags),
        )
        .where(Article.id == article_id)
    )
    result = await db.execute(query)
    return result.unique().scalar_one_or_none()

from fastapi import APIRouter, Depends, Query
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.database import get_db
from app.models import AIAnalysis, Article
from app.schemas.article import ArticleOut

router = APIRouter(prefix="/search", tags=["search"])


@router.get("", response_model=list[ArticleOut])
async def search_articles(
    q: str = Query(..., min_length=2, max_length=500),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    """Basic text search across article titles and AI summaries."""
    pattern = f"%{q}%"
    query = (
        select(Article)
        .outerjoin(Article.ai_analysis)
        .options(
            joinedload(Article.source),
            joinedload(Article.ai_analysis),
            joinedload(Article.tags),
        )
        .where(
            or_(
                Article.title.ilike(pattern),
                AIAnalysis.summary.ilike(pattern),
            )
        )
        .order_by(Article.published_at.desc().nullslast())
        .limit(limit)
    )
    result = await db.execute(query)
    articles = result.unique().scalars().all()
    return [ArticleOut.model_validate(a) for a in articles]

import re
import uuid
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import JSONResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.database import get_db
from app.dependencies.auth_user import get_optional_authenticated_user, require_authenticated_user
from app.models import Article, UserProfile
from app.models.user import PlanTier, User
from app.schemas.article import ArticleListResponse, ArticleOut
from app.schemas.prioritization import CriticalAlertsResponse
from app.services.article_service import get_article_by_id, get_articles
from app.services.prioritization_service import get_top_critical_articles

router = APIRouter(prefix="/articles", tags=["articles"])
FRESH_CANDIDATE_LIMIT = 250
MY_NEWS_MAX_LIMIT = 50
MY_NEWS_CANDIDATE_LIMIT = 500


def _extract_profile_keywords(profile: UserProfile | None) -> set[str]:
    if profile is None:
        return set()

    values = [profile.role, profile.stack, profile.sector, profile.interests]
    keywords: set[str] = set()
    for value in values:
        for token in re.split(r"[^a-zA-Z0-9]+", value.lower()):
            if len(token) >= 3:
                keywords.add(token)
    return keywords


def _article_relevance(article: Article, keywords: set[str]) -> int:
    summary = article.ai_analysis.summary if article.ai_analysis else ""
    category = article.ai_analysis.category if article.ai_analysis else ""
    blob = f"{article.title} {summary or ''} {category}".lower()
    return sum(1 for keyword in keywords if keyword in blob)


def _split_profile_values(value: str | None) -> list[str]:
    if not value:
        return []
    return [
        token.strip().lower()
        for token in re.split(r"[,;|]+", value)
        if token and token.strip()
    ]


def _article_event_time(article: Article) -> datetime | None:
    return article.published_at or article.fetched_at


def _article_blob(article: Article) -> str:
    summary = article.ai_analysis.summary if article.ai_analysis and article.ai_analysis.summary else ""
    category = article.ai_analysis.category if article.ai_analysis else ""
    source_name = article.source.name if article.source else ""
    return f"{article.title} {summary} {category} {source_name}".lower()


def _matches_any(text: str, values: list[str]) -> bool:
    if not text or not values:
        return False
    return any(value in text for value in values)


def _score_my_news_article(
    article: Article,
    profile: UserProfile | None,
    now: datetime,
) -> int:
    score = 0
    blob = _article_blob(article)

    stack_values = _split_profile_values(profile.stack if profile else "")
    interests_values = _split_profile_values(profile.interests if profile else "")
    sector_values = _split_profile_values(profile.sector if profile else "")

    if _matches_any(blob, stack_values):
        score += 3

    category = (article.ai_analysis.category if article.ai_analysis else "") or ""
    category_lc = category.lower()
    if category_lc and any(
        interest in category_lc or category_lc in interest for interest in interests_values
    ):
        score += 2

    if _matches_any(blob, sector_values):
        score += 2

    severity = article.ai_analysis.severity_score if article.ai_analysis else 0
    if severity >= 7:
        score += 1

    event_time = _article_event_time(article)
    if event_time and event_time >= now - timedelta(hours=12):
        score += 1

    return score


@router.get("", response_model=ArticleListResponse)
async def list_articles(
    page: int = Query(1, ge=1),
    per_page: int = Query(20, ge=1, le=100),
    category: str | None = None,
    source: str | None = None,
    min_severity: int | None = Query(None, ge=1, le=10),
    db: AsyncSession = Depends(get_db),
    current_user: User | None = Depends(get_optional_authenticated_user),
):
    include_premium_sources = bool(
        current_user and current_user.plan in {PlanTier.premium, PlanTier.pro}
    )

    articles, total = await get_articles(
        db,
        page=page,
        per_page=per_page,
        category=category,
        source_name=source,
        min_severity=min_severity,
        include_premium_sources=include_premium_sources,
    )
    pages = (total + per_page - 1) // per_page

    return ArticleListResponse(
        items=[ArticleOut.model_validate(a) for a in articles],
        total=total,
        page=page,
        per_page=per_page,
        pages=pages,
    )


@router.get("/fresh", response_model=list[ArticleOut])
async def fresh_articles(
    limit: int = Query(20, ge=1, le=50),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    if current_user.plan != PlanTier.pro:
        return JSONResponse(status_code=403, content={"error": "pro_required"})

    profile = (
        await db.execute(
            select(UserProfile).where(UserProfile.user_id == current_user.id)
        )
    ).scalar_one_or_none()
    keywords = _extract_profile_keywords(profile)

    candidates = (
        await db.execute(
            select(Article)
            .options(
                joinedload(Article.source),
                joinedload(Article.ai_analysis),
                joinedload(Article.tags),
            )
            .order_by(Article.published_at.desc().nullslast())
            .limit(max(FRESH_CANDIDATE_LIMIT, limit * 5))
        )
    ).unique().scalars().all()

    ranked = [(article, _article_relevance(article, keywords)) for article in candidates]

    if keywords:
        ranked.sort(
            key=lambda item: (
                item[1],
                item[0].published_at is not None,
                item[0].published_at,
            ),
            reverse=True,
        )
    else:
        ranked.sort(
            key=lambda item: (item[0].published_at is not None, item[0].published_at),
            reverse=True,
        )

    selected = [article for article, _ in ranked[:limit]]
    return [ArticleOut.model_validate(article) for article in selected]


@router.get("/my-news", response_model=list[ArticleOut])
async def my_news_articles(
    limit: int = Query(50, ge=1, le=MY_NEWS_MAX_LIMIT),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    if current_user.plan != PlanTier.pro:
        return JSONResponse(status_code=403, content={"error": "pro_required"})

    now = datetime.now(timezone.utc)
    cutoff_24h = now - timedelta(hours=24)

    profile = (
        await db.execute(
            select(UserProfile).where(UserProfile.user_id == current_user.id)
        )
    ).scalar_one_or_none()

    candidates = (
        await db.execute(
            select(Article)
            .options(
                joinedload(Article.source),
                joinedload(Article.ai_analysis),
                joinedload(Article.tags),
            )
            .where(func.coalesce(Article.published_at, Article.fetched_at) >= cutoff_24h)
            .order_by(func.coalesce(Article.published_at, Article.fetched_at).desc())
            .limit(max(MY_NEWS_CANDIDATE_LIMIT, limit * 5))
        )
    ).unique().scalars().all()

    ranked = [
        (article, _score_my_news_article(article, profile, now))
        for article in candidates
    ]

    ranked.sort(
        key=lambda item: (
            item[1],
            _article_event_time(item[0]) is not None,
            _article_event_time(item[0]),
        ),
        reverse=True,
    )

    selected = [article for article, _ in ranked[:limit]]
    return [ArticleOut.model_validate(article) for article in selected]


@router.get("/critical", response_model=CriticalAlertsResponse)
async def critical_articles(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    if current_user.plan not in {PlanTier.premium, PlanTier.pro}:
        raise HTTPException(status_code=403, detail="Premium or Pro plan required")
    alerts = await get_top_critical_articles(db, current_user, limit=3)
    return CriticalAlertsResponse(alerts=alerts)


@router.get("/{article_id}", response_model=ArticleOut)
async def get_article(
    article_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
):
    article = await get_article_by_id(db, article_id)
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")
    return ArticleOut.model_validate(article)

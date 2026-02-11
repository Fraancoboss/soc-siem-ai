from datetime import datetime, timedelta, timezone
import re

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import JSONResponse
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload
import structlog

from app.database import get_db
from app.dependencies.auth_user import require_authenticated_user
from app.models import AnalystNote, Article, NoteArticle, PlanTier, User, UserAIUsage, UserProfile
from app.schemas.chat import (
    ArticleChatRequest,
    ArticleChatResponse,
    MyNewsChatRequest,
    MyNewsChatResponse,
    NoteChatRequest,
    NoteChatResponse,
)
from app.services.llm_service import call_llm, call_llm_with_metadata

router = APIRouter(prefix="/chat", tags=["chat"])
logger = structlog.get_logger()

FREE_CHAT_LIMIT = 3
MY_NEWS_CONTEXT_LIMIT = 20
MY_NEWS_CANDIDATE_LIMIT = 500


def _build_user_prompt(payload: ArticleChatRequest, article: Article) -> str:
    summary = article.ai_analysis.summary if article.ai_analysis else payload.summary
    title = article.title or payload.title
    return (
        f"Article title: {title}\n"
        f"Article summary: {summary or 'No summary available.'}\n\n"
        f"User question:\n{payload.question}"
    )


def _build_system_prompt(
    current_user: User,
    profile: UserProfile | None,
) -> str:
    base_prompt = (
        "You are a cybersecurity analyst assistant. "
        "Explain threats clearly and adapt your language to the user’s request. "
        "If the user asks for a simple explanation, use simple language."
    )

    if current_user.plan != PlanTier.pro:
        return base_prompt

    role = (profile.role if profile else "") or "Not specified"
    stack = (profile.stack if profile else "") or "Not specified"
    sector = (profile.sector if profile else "") or "Not specified"
    interests = (profile.interests if profile else "") or "Not specified"

    return (
        "You are a cybersecurity analyst assistant. "
        f"The user is a {role} working in {sector}. "
        f"Their technical stack includes: {stack}. "
        f"Their interests are: {interests}. "
        "Prioritize explanations relevant to this context. "
        "Focus on applicable risks, tools, and attack surfaces. "
        "Avoid personal data. Keep it technical."
    )


def _split_profile_values(value: str | None) -> list[str]:
    if not value:
        return []
    return [
        token.strip().lower()
        for token in re.split(r"[,;|]+", value)
        if token and token.strip()
    ]


def _matches_any(text: str, values: list[str]) -> bool:
    if not text or not values:
        return False
    return any(value in text for value in values)


def _article_event_time(article: Article) -> datetime | None:
    return article.published_at or article.fetched_at


def _article_blob(article: Article) -> str:
    summary = article.ai_analysis.summary if article.ai_analysis and article.ai_analysis.summary else ""
    category = article.ai_analysis.category if article.ai_analysis else ""
    source_name = article.source.name if article.source else ""
    return f"{article.title} {summary} {category} {source_name}".lower()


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


def _build_my_news_context(articles: list[Article]) -> str:
    if not articles:
        return "No personalized threat items available."

    lines: list[str] = []
    for index, article in enumerate(articles, start=1):
        analysis = article.ai_analysis
        summary = analysis.summary if analysis and analysis.summary else "No summary available."
        category = analysis.category if analysis and analysis.category else "general"
        severity = int(analysis.severity_score if analysis else 0)
        lines.append(
            f"{index}. title: {article.title}\n"
            f"   summary: {summary}\n"
            f"   category: {category}\n"
            f"   severity: {severity}"
        )
    return "\n".join(lines)


def _build_note_context(note: AnalystNote) -> str:
    tags = ", ".join(tag.tag for tag in note.tags) if note.tags else "none"
    linked_articles = []
    for item in note.linked_articles:
        if item.article is None:
            continue
        severity = int(item.article.ai_analysis.severity_score if item.article.ai_analysis else 0)
        linked_articles.append(
            f"- {item.article.title} (severity: {severity})"
        )

    article_lines = "\n".join(linked_articles) if linked_articles else "- none"
    content = note.content_markdown.strip() or "No note content."
    return (
        f"Note title: {note.title}\n"
        f"Tags: {tags}\n"
        f"Linked articles:\n{article_lines}\n\n"
        f"Note content:\n{content}"
    )


@router.post("/article", response_model=ArticleChatResponse)
async def chat_about_article(
    payload: ArticleChatRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    article = (
        await db.execute(
            select(Article)
            .options(
                joinedload(Article.source),
                joinedload(Article.ai_analysis),
            )
            .where(Article.id == payload.article_id)
        )
    ).scalar_one_or_none()
    if not article:
        raise HTTPException(status_code=404, detail="Article not found")

    usage = (
        await db.execute(
            select(UserAIUsage).where(
                UserAIUsage.user_id == current_user.id,
                UserAIUsage.article_id == payload.article_id,
            )
        )
    ).scalar_one_or_none()

    current_count = usage.message_count if usage else 0
    if current_user.plan == PlanTier.free and current_count >= FREE_CHAT_LIMIT:
        return JSONResponse(
            status_code=402,
            content={"error": "free_limit_reached"},
        )

    profile = None
    if current_user.plan == PlanTier.pro:
        profile = (
            await db.execute(
                select(UserProfile).where(UserProfile.user_id == current_user.id)
            )
        ).scalar_one_or_none()

    system_prompt = _build_system_prompt(current_user, profile)
    user_prompt = _build_user_prompt(payload, article)

    try:
        answer = await call_llm(prompt=user_prompt, system_prompt=system_prompt)
    except Exception:
        logger.exception("chat_llm_failed")
        return JSONResponse(status_code=500, content={"error": "llm_failed"})

    if usage is None:
        usage = UserAIUsage(
            user_id=current_user.id,
            article_id=payload.article_id,
            message_count=1,
        )
        db.add(usage)
    else:
        usage.message_count += 1

    await db.flush()

    return ArticleChatResponse(answer=answer)


@router.post("/my-news", response_model=MyNewsChatResponse)
async def chat_about_my_news(
    payload: MyNewsChatRequest,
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
            .limit(max(MY_NEWS_CANDIDATE_LIMIT, MY_NEWS_CONTEXT_LIMIT * 5))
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
    selected = [article for article, _ in ranked[:MY_NEWS_CONTEXT_LIMIT]]

    system_prompt = (
        "You are a cybersecurity assistant. Answer using only the provided threat intelligence "
        "context. Be concise and practical."
    )
    user_prompt = f"CONTEXT:\n{_build_my_news_context(selected)}\n\nUSER:\n{payload.question}"

    try:
        answer, model, tokens_used = await call_llm_with_metadata(
            prompt=user_prompt,
            system_prompt=system_prompt,
        )
    except Exception:
        logger.exception("my_news_chat_llm_failed")
        return JSONResponse(status_code=500, content={"error": "llm_failed"})

    return MyNewsChatResponse(answer=answer, model=model, tokens_used=tokens_used)


@router.post("/note", response_model=NoteChatResponse)
async def chat_about_note(
    payload: NoteChatRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    note = (
        await db.execute(
            select(AnalystNote)
            .options(
                joinedload(AnalystNote.tags),
                joinedload(AnalystNote.linked_articles)
                .joinedload(NoteArticle.article)
                .joinedload(Article.ai_analysis),
            )
            .where(
                AnalystNote.id == payload.note_id,
                AnalystNote.user_id == current_user.id,
            )
        )
    ).unique().scalar_one_or_none()

    if note is None:
        raise HTTPException(status_code=404, detail="Note not found")

    system_prompt = "You are a cybersecurity analyst assistant."
    user_prompt = f"{_build_note_context(note)}\n\nUser question:\n{payload.question}"

    try:
        answer, model, tokens_used = await call_llm_with_metadata(
            prompt=user_prompt,
            system_prompt=system_prompt,
        )
    except Exception:
        logger.exception("note_chat_llm_failed")
        return JSONResponse(status_code=500, content={"error": "llm_failed"})

    return NoteChatResponse(answer=answer, model=model, tokens=tokens_used)

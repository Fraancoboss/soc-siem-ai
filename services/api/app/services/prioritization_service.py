"""Actionable threat prioritization engine for personalized user alerts."""

from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models import Article, UserProfile
from app.models.epss_score import EpssScore
from app.models.kev_item import KevItem
from app.models.user import User
from app.services.dashboard_data_service import (
    _article_event_time,
    _extract_cves_from_entities,
    _matches_any_token,
    _tokenize_profile_field,
)

CVE_RE = re.compile(r"CVE-\d{4}-\d{4,}", re.IGNORECASE)


def _article_blob(article: Article) -> str:
    summary = article.ai_analysis.summary if article.ai_analysis and article.ai_analysis.summary else ""
    category = article.ai_analysis.category if article.ai_analysis else ""
    source_name = article.source.name if article.source else ""
    return f"{article.title} {summary} {category} {source_name}".lower()


def score_article(
    article: Article,
    profile: UserProfile | None,
    *,
    kev_cves: set[str],
    high_epss_cves: set[str],
    now: datetime,
) -> int:
    """Composite scoring: stack(+4), sector(+3), interests(+2), severity(+2), epss(+2), fresh(+1), kev(+1)."""
    score = 0
    blob = _article_blob(article)

    stack_tokens = _tokenize_profile_field(profile.stack if profile else "")
    sector_tokens = _tokenize_profile_field(profile.sector if profile else "")
    interest_tokens = _tokenize_profile_field(profile.interests if profile else "")

    if _matches_any_token(blob, stack_tokens):
        score += 4
    if _matches_any_token(blob, sector_tokens):
        score += 3

    category = (article.ai_analysis.category if article.ai_analysis else "").lower()
    if category and any(t in category or category in t for t in interest_tokens):
        score += 2

    severity = article.ai_analysis.severity_score if article.ai_analysis else 0
    if severity >= 8:
        score += 2

    entities = article.ai_analysis.entities if article.ai_analysis else None
    cves = _extract_cves_from_entities(entities)
    if not cves:
        fallback = (
            f"{article.title} "
            f"{article.ai_analysis.summary if article.ai_analysis and article.ai_analysis.summary else ''}"
        ).upper()
        cves = sorted({m.upper() for m in CVE_RE.findall(fallback)})

    if any(c in high_epss_cves for c in cves):
        score += 2
    if any(c in kev_cves for c in cves):
        score += 1

    event_time = _article_event_time(article)
    if event_time and event_time >= now - timedelta(hours=12):
        score += 1

    return score


def _detect_affected_stack(article: Article, profile: UserProfile | None) -> list[str]:
    if not profile or not profile.stack:
        return []
    blob = _article_blob(article)
    tokens = _tokenize_profile_field(profile.stack)
    return [t.title() for t in tokens if t in blob]


def _build_reason(article: Article, profile: UserProfile | None, affected: list[str]) -> str:
    severity = article.ai_analysis.severity_score if article.ai_analysis else 0
    parts: list[str] = []
    if affected:
        parts.append(f"This affects {', '.join(affected)} in your stack.")
    if severity >= 8:
        parts.append(f"Severity is {severity}/10 - critical level.")
    sector_tokens = _tokenize_profile_field(profile.sector if profile else "")
    blob = _article_blob(article)
    matched_sectors = [t.title() for t in sector_tokens if t in blob]
    if matched_sectors:
        parts.append(f"Relevant to your sector: {', '.join(matched_sectors)}.")
    if not parts:
        parts.append("High-severity threat detected in your monitored sources.")
    return " ".join(parts)


def _build_recommended_action(article: Article) -> str:
    severity = article.ai_analysis.severity_score if article.ai_analysis else 0
    category = (article.ai_analysis.category if article.ai_analysis else "").lower()
    entities = article.ai_analysis.entities if article.ai_analysis else {}
    cves = _extract_cves_from_entities(entities) if isinstance(entities, dict) else []
    if cves and severity >= 8:
        return f"Verify exposure to {cves[0]} in your environment. Patch or apply mitigations within 24h."
    if "vulnerability" in category or "exploit" in category:
        return "Review affected systems and apply available patches. Escalate if public exploit exists."
    if "malware" in category or "ransomware" in category:
        return "Check endpoint detection for IoCs mentioned. Verify backup integrity."
    if "data_breach" in category:
        return "Verify if your organization or supply chain is affected. Review credential exposure."
    if severity >= 8:
        return "Assess impact on your infrastructure. Brief your team within 24h."
    return "Review the full article and assess relevance to your environment."


async def get_top_critical_articles(
    db: AsyncSession,
    user: User,
    *,
    limit: int = 3,
    hours: int = 48,
) -> list[dict[str, Any]]:
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=hours)

    profile = (
        await db.execute(select(UserProfile).where(UserProfile.user_id == user.id))
    ).scalar_one_or_none()

    articles = (
        await db.execute(
            select(Article)
            .options(joinedload(Article.source), joinedload(Article.ai_analysis))
            .where(func.coalesce(Article.published_at, Article.fetched_at) >= cutoff)
            .order_by(func.coalesce(Article.published_at, Article.fetched_at).desc())
            .limit(500)
        )
    ).unique().scalars().all()

    all_cves: set[str] = set()
    cves_by_article: dict[str, list[str]] = {}
    for article in articles:
        entities = article.ai_analysis.entities if article.ai_analysis else None
        cves = _extract_cves_from_entities(entities)
        if not cves:
            fallback = (
                f"{article.title} "
                f"{article.ai_analysis.summary if article.ai_analysis and article.ai_analysis.summary else ''}"
            ).upper()
            cves = sorted({m.upper() for m in CVE_RE.findall(fallback)})
        cves_by_article[str(article.id)] = cves
        all_cves.update(cves)

    kev_cves: set[str] = set()
    high_epss_cves: set[str] = set()

    if all_cves:
        kev_rows = (
            await db.execute(select(KevItem.cve_id).where(KevItem.cve_id.in_(all_cves)))
        ).all()
        kev_cves = {str(row[0]).upper() for row in kev_rows}

        latest_epss = (
            select(
                EpssScore.cve_id.label("cve_id"),
                func.max(EpssScore.score_date).label("max_date"),
            )
            .where(EpssScore.cve_id.in_(all_cves))
            .group_by(EpssScore.cve_id)
            .subquery()
        )

        epss_rows = (
            await db.execute(
                select(EpssScore.cve_id, EpssScore.epss).join(
                    latest_epss,
                    and_(
                        EpssScore.cve_id == latest_epss.c.cve_id,
                        EpssScore.score_date == latest_epss.c.max_date,
                    ),
                )
            )
        ).all()
        high_epss_cves = {
            str(cve_id).upper()
            for cve_id, epss in epss_rows
            if epss is not None and float(epss) >= 0.7
        }

    scored: list[tuple[Article, int]] = []
    for article in articles:
        score = score_article(
            article,
            profile,
            kev_cves=kev_cves,
            high_epss_cves=high_epss_cves,
            now=now,
        )
        if score >= 5:
            scored.append((article, score))

    scored.sort(key=lambda item: (item[1], _article_event_time(item[0])), reverse=True)

    results: list[dict[str, Any]] = []
    for article, score in scored[:limit]:
        affected_stack = _detect_affected_stack(article, profile)
        event_time = _article_event_time(article)
        results.append(
            {
                "id": str(article.id),
                "title": article.title,
                "severity": article.ai_analysis.severity_score if article.ai_analysis else 0,
                "affected_stack": affected_stack,
                "reason": _build_reason(article, profile, affected_stack),
                "recommended_action": _build_recommended_action(article),
                "score": score,
                "category": article.ai_analysis.category if article.ai_analysis else "general",
                "cves": cves_by_article.get(str(article.id), []),
                "published_at": event_time.isoformat() if event_time else None,
                "source": article.source.name if article.source else "unknown",
            }
        )

    return results

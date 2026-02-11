"""User alert management: generation, retrieval, acknowledgement."""

from __future__ import annotations

import uuid
from typing import Any

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models import Article
from app.models.user import User
from app.models.user_alert import UserAlert
from app.services.prioritization_service import get_top_critical_articles


async def generate_user_alerts(db: AsyncSession, user: User, *, limit: int = 5) -> int:
    critical = await get_top_critical_articles(db, user, limit=limit, hours=24)
    created = 0

    for item in critical:
        article_id = uuid.UUID(item["id"])
        exists = (
            await db.execute(
                select(UserAlert.id).where(
                    UserAlert.user_id == user.id,
                    UserAlert.article_id == article_id,
                )
            )
        ).scalar_one_or_none()

        if exists is not None:
            continue

        alert = UserAlert(
            user_id=user.id,
            article_id=article_id,
            severity=item["severity"],
            reason=item["reason"],
            recommended_action=item["recommended_action"],
        )
        db.add(alert)
        created += 1

    if created > 0:
        await db.flush()

    return created


async def get_active_alerts(
    db: AsyncSession,
    user: User,
    *,
    include_acknowledged: bool = False,
    limit: int = 20,
) -> list[dict[str, Any]]:
    query = (
        select(UserAlert)
        .options(joinedload(UserAlert.article).joinedload(Article.ai_analysis))
        .where(UserAlert.user_id == user.id)
    )

    if not include_acknowledged:
        query = query.where(UserAlert.acknowledged.is_(False))

    query = query.order_by(UserAlert.created_at.desc()).limit(limit)
    alerts = (await db.execute(query)).unique().scalars().all()

    results: list[dict[str, Any]] = []
    for alert in alerts:
        results.append(
            {
                "id": str(alert.id),
                "article_id": str(alert.article_id),
                "title": alert.article.title if alert.article else "",
                "severity": alert.severity,
                "reason": alert.reason,
                "recommended_action": alert.recommended_action,
                "acknowledged": alert.acknowledged,
                "created_at": alert.created_at.isoformat() if alert.created_at else None,
                "category": (
                    alert.article.ai_analysis.category
                    if alert.article and alert.article.ai_analysis
                    else "general"
                ),
            }
        )

    return results


async def acknowledge_alert(db: AsyncSession, user: User, alert_id: uuid.UUID) -> bool:
    result = await db.execute(
        update(UserAlert)
        .where(UserAlert.id == alert_id, UserAlert.user_id == user.id)
        .values(acknowledged=True)
    )
    return bool(result.rowcount and result.rowcount > 0)

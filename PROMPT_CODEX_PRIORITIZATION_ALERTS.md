PROMPT_FOR_CODEX:

You are implementing two full-stack features on SOC-SIEM-AI, a cybersecurity intelligence platform.
Backend: Python 3.12, FastAPI, SQLAlchemy 2.0 async, PostgreSQL 16, Alembic.
Frontend: React 18.3, TypeScript strict, Vite 5, TailwindCSS 3, Recharts 2.
No new Python or npm dependencies allowed. Use only what is already installed.

CRITICAL: Read every file listed in each task BEFORE editing. Do not guess structure.

---

## CODEBASE REFERENCE (verified, do not contradict)

### Authentication dependency
File: `services/api/app/dependencies/auth_user.py`
```python
async def require_authenticated_user(
    current_user: User | None = Depends(get_optional_authenticated_user),
) -> User:
    if not current_user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return current_user
```
Import: `from app.dependencies.auth_user import require_authenticated_user, get_optional_authenticated_user`

### Database session
File: `services/api/app/database.py`
```python
async def get_db() -> AsyncGenerator[AsyncSession, None]:
```
Import: `from app.database import get_db, Base`

### User model
File: `services/api/app/models/user.py`
- `User.id`: `UUID`, primary key
- `User.email`: `String(320)`, unique
- `User.plan`: `Enum(PlanTier)`, values: `free`, `premium`, `pro`
- `User.profile`: relationship to `UserProfile` (uselist=False)
Import: `from app.models.user import User, PlanTier`

### UserProfile model
File: `services/api/app/models/user_profile.py`
- `UserProfile.user_id`: `UUID`, FK to `users.id`
- `UserProfile.role`: `String(120)`
- `UserProfile.stack`: `Text` (comma/semicolon/pipe delimited)
- `UserProfile.sector`: `String(120)` (comma/semicolon/pipe delimited)
- `UserProfile.interests`: `Text` (comma/semicolon/pipe delimited)
Import: `from app.models import UserProfile`

### Article model
File: `services/api/app/models/article.py`
- `Article.id`: `UUID`, primary key
- `Article.title`: `String(1024)`
- `Article.url`: `String(2048)`, unique
- `Article.published_at`: `DateTime(tz)`, nullable
- `Article.fetched_at`: `DateTime(tz)`
- `Article.source`: relationship to `Source`
- `Article.ai_analysis`: relationship to `AIAnalysis` (uselist=False)
Import: `from app.models import Article`

### AIAnalysis model
File: `services/api/app/models/ai_analysis.py`
- `AIAnalysis.article_id`: `UUID`, FK unique
- `AIAnalysis.summary`: `Text`, nullable
- `AIAnalysis.category`: `String(100)`, default `"general"`
- `AIAnalysis.severity_score`: `Integer`, default 1
- `AIAnalysis.entities`: `JSONB`, default dict. Contains `{"cves": ["CVE-..."], "companies": [...], "sectors": [...], "threat_actors": [...], "countries": [...]}`
Import: `from app.models.ai_analysis import AIAnalysis`

### KevItem model
File: `services/api/app/models/kev_item.py`
- `KevItem.cve_id`: `String(32)`, indexed, unique constraint
- `KevItem.date_added`: `Date`
- `KevItem.vendor_product`: `String(255)`
Import: `from app.models.kev_item import KevItem`

### EpssScore model
File: `services/api/app/models/epss_score.py`
- `EpssScore.cve_id`: `String(32)`, indexed
- `EpssScore.epss`: `Float`
- `EpssScore.score_date`: `Date`, indexed
Import: `from app.models.epss_score import EpssScore`

### Existing scoring in dashboard_data_service.py
File: `services/api/app/services/dashboard_data_service.py`
Already implements alert scoring with: severity>=8 (+3), has CVEs (+2), sector match (+2), stack match (+2), KEV match (+1), high EPSS (+1). Threshold: score >= 6.
Helper functions: `_tokenize_profile_field()`, `_matches_any_token()`, `_extract_cves_from_entities()`, `_article_event_time()`.
These helpers MUST be reused, not duplicated.

### Existing my-news scoring in articles.py
File: `services/api/app/routers/articles.py`
Function: `_score_my_news_article(article, profile, now)` — Stack match (+3), Interest/category match (+2), Sector match (+2), Severity>=7 (+1), Fresh<12h (+1).
Helpers: `_split_profile_values()`, `_article_blob()`, `_matches_any()`.

### Router registration pattern
File: `services/api/app/main.py`
```python
app.include_router(articles.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
```

### Frontend API client pattern
File: `services/frontend/src/services/api.ts`
```typescript
async function request<T>(path: string, query?: Record<string, string | number>, init?: RequestInit): Promise<T>
```
All functions use `return request<Type>("/path", params)`.

### Frontend types
File: `services/frontend/src/types/api.ts`
```typescript
export interface DashboardAlert {
  id: string; title: string; severity: number; category: string;
  sector: string; cves: string[]; score: number;
  published_at: string | null; source: string;
}
export interface ArticleOut {
  id: string; title: string; url: string; published_at: string | null;
  fetched_at: string; source: SourceOut | null; ai_analysis: AIAnalysisOut | null;
}
export interface AIAnalysisOut {
  summary: string | null; category: string; severity_score: number;
  entities: Record<string, unknown> | null;
}
export interface UserProfile {
  role: string; stack: string; sector: string; interests: string;
}
```

### MyNewsPage current structure
File: `services/frontend/src/pages/MyNewsPage.tsx`
- Line 98: `const isPro = user?.plan === "pro"`
- Lines 100-122: `loadMyNews()` calls `getMyNewsArticles(50)` + `getUserProfile()` in parallel
- Lines 129-177: `useMemo` computes summary stats and SOC threat level
- Lines 183-238: JSX with SOC status banner, header, 3 StatCards, ArticleFeed + chat sidebar

### AppShell header structure
File: `services/frontend/src/components/layout/AppShell.tsx`
- Header: `h-16` with flex layout
- Nav items in `<nav className="flex items-center gap-2">`
- Plan badge at line 139: `Plan: {(user?.plan ?? "free").toUpperCase()}`
- Between plan badge and logout button

### CSS design tokens (in `index.css`)
- `--soc-critical: 255 95 117` (dark) / `194 45 75` (light)
- `--soc-high: 245 158 11` (dark) / `180 96 0` (light)
- `--soc-low: 34 197 94` (dark) / `22 140 76` (light)
- `--soc-accent: 0 184 255` (dark) / `0 132 204` (light)
- Panel style: `rounded-xl border border-soc-border bg-soc-card p-3 shadow-panel`

---

## TASK 1 — BACKEND: PRIORITIZATION SERVICE

### Files to read first
```
services/api/app/services/dashboard_data_service.py
services/api/app/routers/articles.py
services/api/app/models/kev_item.py
services/api/app/models/epss_score.py
services/api/app/schemas/dashboard.py
```

### Step 1.1: Create prioritization service

Create file: `services/api/app/services/prioritization_service.py`

```python
"""Actionable threat prioritization engine for personalized user alerts."""

from __future__ import annotations

import re
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any

from sqlalchemy import and_, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models import Article, UserProfile
from app.models.ai_analysis import AIAnalysis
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
        fallback = f"{article.title} {article.ai_analysis.summary if article.ai_analysis and article.ai_analysis.summary else ''}".upper()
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
        parts.append(f"Severity is {severity}/10 — critical level.")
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
    for a in articles:
        entities = a.ai_analysis.entities if a.ai_analysis else None
        cves = _extract_cves_from_entities(entities)
        if not cves:
            fallback = f"{a.title} {a.ai_analysis.summary if a.ai_analysis and a.ai_analysis.summary else ''}".upper()
            cves = sorted({m.upper() for m in CVE_RE.findall(fallback)})
        cves_by_article[str(a.id)] = cves
        all_cves.update(cves)

    kev_cves: set[str] = set()
    high_epss_cves: set[str] = set()

    if all_cves:
        kev_rows = (await db.execute(select(KevItem.cve_id).where(KevItem.cve_id.in_(all_cves)))).all()
        kev_cves = {str(r[0]).upper() for r in kev_rows}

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
        high_epss_cves = {str(cid).upper() for cid, epss in epss_rows if epss is not None and float(epss) >= 0.7}

    scored: list[tuple[Article, int]] = []
    for a in articles:
        s = score_article(a, profile, kev_cves=kev_cves, high_epss_cves=high_epss_cves, now=now)
        if s >= 5:
            scored.append((a, s))

    scored.sort(key=lambda x: (x[1], _article_event_time(x[0])), reverse=True)

    results: list[dict[str, Any]] = []
    for a, s in scored[:limit]:
        affected = _detect_affected_stack(a, profile)
        results.append({
            "id": str(a.id),
            "title": a.title,
            "severity": a.ai_analysis.severity_score if a.ai_analysis else 0,
            "affected_stack": affected,
            "reason": _build_reason(a, profile, affected),
            "recommended_action": _build_recommended_action(a),
            "score": s,
            "category": a.ai_analysis.category if a.ai_analysis else "general",
            "cves": cves_by_article.get(str(a.id), []),
            "published_at": _article_event_time(a).isoformat() if _article_event_time(a) else None,
            "source": a.source.name if a.source else "unknown",
        })

    return results
```

### Step 1.2: Create schema

Add to `services/api/app/schemas/prioritization.py`:

```python
from datetime import datetime
from pydantic import BaseModel


class CriticalAlert(BaseModel):
    id: str
    title: str
    severity: int
    affected_stack: list[str]
    reason: str
    recommended_action: str
    score: int
    category: str
    cves: list[str]
    published_at: str | None = None
    source: str


class CriticalAlertsResponse(BaseModel):
    alerts: list[CriticalAlert]
```

### Step 1.3: Create endpoint

Add to the articles router in `services/api/app/routers/articles.py`.

Read the file first. Then add this endpoint BEFORE the `/{article_id}` catch-all route (path parameter routes must come last):

```python
from app.schemas.prioritization import CriticalAlertsResponse
from app.services.prioritization_service import get_top_critical_articles

@router.get("/critical", response_model=CriticalAlertsResponse)
async def critical_articles(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    if current_user.plan not in {PlanTier.premium, PlanTier.pro}:
        raise HTTPException(status_code=403, detail="Premium or Pro plan required")
    alerts = await get_top_critical_articles(db, current_user, limit=3)
    return CriticalAlertsResponse(alerts=alerts)
```

Verify the import for `HTTPException` already exists in the file (it does — line 4).

---

## TASK 2 — BACKEND: USER ALERTS TABLE + SERVICE + ENDPOINTS

### Files to read first
```
services/api/app/models/__init__.py
services/api/app/database.py
services/api/alembic/env.py
```

### Step 2.1: Create model

Create file: `services/api/app/models/user_alert.py`

```python
import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text, func
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class UserAlert(Base):
    __tablename__ = "user_alerts"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    article_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("articles.id", ondelete="CASCADE"), nullable=False)
    severity: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    reason: Mapped[str] = mapped_column(Text, nullable=False, default="")
    recommended_action: Mapped[str] = mapped_column(Text, nullable=False, default="")
    acknowledged: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    user: Mapped["User"] = relationship()
    article: Mapped["Article"] = relationship()
```

### Step 2.2: Register model in `__init__.py`

Read `services/api/app/models/__init__.py`. Add this import:
```python
from app.models.user_alert import UserAlert
```

### Step 2.3: Create Alembic migration

Run this command to generate the migration:
```bash
cd services/api && alembic revision --autogenerate -m "add_user_alerts_table"
```

Then review the generated migration file and verify it creates the `user_alerts` table correctly.

### Step 2.4: Create alert service

Create file: `services/api/app/services/alert_service.py`

```python
"""User alert management: generation, retrieval, acknowledgement."""

from __future__ import annotations

import uuid
from datetime import datetime, timedelta, timezone

from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models import Article, UserProfile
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
) -> list[dict]:
    query = (
        select(UserAlert)
        .options(joinedload(UserAlert.article).joinedload(Article.ai_analysis))
        .where(UserAlert.user_id == user.id)
    )

    if not include_acknowledged:
        query = query.where(UserAlert.acknowledged == False)  # noqa: E712

    query = query.order_by(UserAlert.created_at.desc()).limit(limit)
    alerts = (await db.execute(query)).unique().scalars().all()

    results: list[dict] = []
    for a in alerts:
        results.append({
            "id": str(a.id),
            "article_id": str(a.article_id),
            "title": a.article.title if a.article else "",
            "severity": a.severity,
            "reason": a.reason,
            "recommended_action": a.recommended_action,
            "acknowledged": a.acknowledged,
            "created_at": a.created_at.isoformat() if a.created_at else None,
            "category": a.article.ai_analysis.category if a.article and a.article.ai_analysis else "general",
        })

    return results


async def acknowledge_alert(db: AsyncSession, user: User, alert_id: uuid.UUID) -> bool:
    result = await db.execute(
        update(UserAlert)
        .where(UserAlert.id == alert_id, UserAlert.user_id == user.id)
        .values(acknowledged=True)
    )
    return result.rowcount > 0
```

### Step 2.5: Create schemas

Create file: `services/api/app/schemas/alerts.py`

```python
from pydantic import BaseModel


class UserAlertOut(BaseModel):
    id: str
    article_id: str
    title: str
    severity: int
    reason: str
    recommended_action: str
    acknowledged: bool
    created_at: str | None = None
    category: str


class UserAlertsResponse(BaseModel):
    alerts: list[UserAlertOut]
    unread_count: int
```

### Step 2.6: Create alerts router

Create file: `services/api/app/routers/alerts.py`

```python
import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_db
from app.dependencies.auth_user import require_authenticated_user
from app.models.user import PlanTier, User
from app.schemas.alerts import UserAlertsResponse
from app.services.alert_service import acknowledge_alert, generate_user_alerts, get_active_alerts

router = APIRouter(prefix="/alerts", tags=["alerts"])


@router.get("", response_model=UserAlertsResponse)
async def list_alerts(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    if current_user.plan not in {PlanTier.premium, PlanTier.pro}:
        raise HTTPException(status_code=403, detail="Premium or Pro plan required")

    await generate_user_alerts(db, current_user, limit=5)
    alerts = await get_active_alerts(db, current_user)
    unread = sum(1 for a in alerts if not a["acknowledged"])
    return UserAlertsResponse(alerts=alerts, unread_count=unread)


@router.post("/{alert_id}/ack")
async def ack_alert(
    alert_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_authenticated_user),
):
    success = await acknowledge_alert(db, current_user, alert_id)
    if not success:
        raise HTTPException(status_code=404, detail="Alert not found")
    return {"status": "acknowledged"}
```

### Step 2.7: Register router in main.py

Read `services/api/app/main.py`. Add after the existing router registrations:

```python
from app.routers import alerts
app.include_router(alerts.router, prefix="/api")
```

---

## TASK 3 — FRONTEND: API CLIENT + TYPES

### Files to read first
```
services/frontend/src/services/api.ts
services/frontend/src/types/api.ts
```

### Step 3.1: Add types to `types/api.ts`

Add at the end of the file:

```typescript
export interface CriticalAlert {
  id: string;
  title: string;
  severity: number;
  affected_stack: string[];
  reason: string;
  recommended_action: string;
  score: number;
  category: string;
  cves: string[];
  published_at: string | null;
  source: string;
}

export interface CriticalAlertsResponse {
  alerts: CriticalAlert[];
}

export interface UserAlertItem {
  id: string;
  article_id: string;
  title: string;
  severity: number;
  reason: string;
  recommended_action: string;
  acknowledged: boolean;
  created_at: string | null;
  category: string;
}

export interface UserAlertsResponse {
  alerts: UserAlertItem[];
  unread_count: number;
}
```

### Step 3.2: Add API functions to `api.ts`

Add at the end of the file (before any default export if one exists):

```typescript
export function getCriticalArticles() {
  return request<CriticalAlertsResponse>("/articles/critical");
}

export function getUserAlerts() {
  return request<UserAlertsResponse>("/alerts");
}

export function acknowledgeAlert(alertId: string) {
  return request<{ status: string }>(`/alerts/${alertId}/ack`, undefined, { method: "POST" });
}
```

Add the imports for the new types at the top of `api.ts` where other types are imported from `../types/api`.

---

## TASK 4 — FRONTEND: "CRITICAL FOR YOU TODAY" PANEL IN MY NEWS

### Files to read first
```
services/frontend/src/pages/MyNewsPage.tsx
services/frontend/src/components/ui/Panel.tsx
```

### Step 4.1: Create CriticalAlertCard component

Create file: `services/frontend/src/components/alerts/CriticalAlertCard.tsx`

```tsx
import type { CriticalAlert } from "../../types/api";

function severityColor(severity: number) {
  if (severity >= 8) return { border: "border-soc-critical/60", bg: "bg-soc-critical/10", text: "text-soc-critical", label: "CRITICAL" };
  if (severity >= 5) return { border: "border-soc-high/60", bg: "bg-soc-high/10", text: "text-soc-high", label: "HIGH" };
  return { border: "border-soc-accent/40", bg: "bg-soc-accent-soft/30", text: "text-soc-accent", label: "MEDIUM" };
}

export function CriticalAlertCard({ alert }: { alert: CriticalAlert }) {
  const colors = severityColor(alert.severity);

  return (
    <div className={`rounded-xl border-2 ${colors.border} ${colors.bg} p-3 shadow-panel`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <span className={`rounded-full ${colors.bg} px-2 py-0.5 text-[10px] font-bold uppercase ${colors.text}`}>
              {colors.label}
            </span>
            <span className="text-[11px] text-soc-muted">{alert.source}</span>
          </div>
          <h3 className="mt-1.5 text-sm font-semibold leading-snug text-soc-text">{alert.title}</h3>
        </div>
        <span className="shrink-0 rounded-md border border-soc-border bg-soc-bg px-2 py-0.5 text-xs font-bold text-soc-text">
          {alert.severity}/10
        </span>
      </div>

      {alert.affected_stack.length > 0 && (
        <p className="mt-2 text-xs text-soc-muted">
          <span className="font-semibold text-soc-text">Affects:</span>{" "}
          {alert.affected_stack.join(", ")}
        </p>
      )}

      <p className="mt-1.5 text-xs leading-relaxed text-soc-muted">{alert.reason}</p>

      <div className="mt-2 rounded-md border border-soc-border bg-soc-bg px-2.5 py-1.5">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-soc-accent">Recommended action</p>
        <p className="mt-0.5 text-xs leading-relaxed text-soc-text">{alert.recommended_action}</p>
      </div>

      {alert.cves.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {alert.cves.slice(0, 3).map((cve) => (
            <span key={cve} className="rounded-full border border-soc-border bg-soc-bg px-2 py-0.5 font-mono text-[10px] text-soc-muted">
              {cve}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
```

### Step 4.2: Modify MyNewsPage.tsx

Read the file. Apply these changes:

**Add imports** at the top:
```tsx
import { getCriticalArticles } from "../services/api";
import type { CriticalAlert } from "../types/api";
import { CriticalAlertCard } from "../components/alerts/CriticalAlertCard";
```

**Add state** after existing state declarations (~line 96):
```tsx
const [criticalAlerts, setCriticalAlerts] = useState<CriticalAlert[]>([]);
```

**Extend loadMyNews** to also fetch critical articles. Inside the `try` block, change the `Promise.all` to:
```tsx
const [articles, userProfile, criticalData] = await Promise.all([
  getMyNewsArticles(50),
  getUserProfile().catch(() => null),
  getCriticalArticles().catch(() => ({ alerts: [] })),
]);
setItems(articles);
setProfile(userProfile);
setCriticalAlerts(criticalData.alerts);
```

**Add the "Critical for you today" panel** in the JSX. Insert it AFTER the 3 StatCard components and BEFORE the ArticleFeed grid. Find the line with `<div className="grid min-h-0 gap-4` (the ArticleFeed grid) and insert before it:

```tsx
{criticalAlerts.length > 0 && (
  <div className="shrink-0">
    <h2 className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-soc-muted">
      Critical for you today
    </h2>
    <div className="grid gap-2 lg:grid-cols-3">
      {criticalAlerts.slice(0, 3).map((alert) => (
        <CriticalAlertCard key={alert.id} alert={alert} />
      ))}
    </div>
  </div>
)}
```

**Update the grid-rows** on the root container. The current `grid-rows-[auto_auto_minmax(0,1fr)]` needs a new `auto` row for the critical panel:
```tsx
grid-rows-[auto_auto_auto_auto_minmax(0,1fr)]
```
This adds room for: SOC banner, header, StatCards, critical panel, feed.

---

## TASK 5 — FRONTEND: ALERT BELL IN HEADER

### Files to read first
```
services/frontend/src/components/layout/AppShell.tsx
```

### Step 5.1: Create AlertBell component

Create file: `services/frontend/src/components/alerts/AlertBell.tsx`

```tsx
import { useCallback, useEffect, useRef, useState } from "react";
import { getUserAlerts, acknowledgeAlert } from "../../services/api";
import type { UserAlertItem } from "../../types/api";

function bellColor(alerts: UserAlertItem[]) {
  const unacked = alerts.filter((a) => !a.acknowledged);
  if (unacked.length === 0) return "text-soc-muted";
  const maxSeverity = Math.max(...unacked.map((a) => a.severity));
  if (maxSeverity >= 8) return "text-soc-critical";
  return "text-soc-high";
}

export function AlertBell({ plan }: { plan: string }) {
  const [alerts, setAlerts] = useState<UserAlertItem[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const isPremiumOrPro = plan === "premium" || plan === "pro";

  const load = useCallback(async () => {
    if (!isPremiumOrPro) return;
    try {
      const data = await getUserAlerts();
      setAlerts(data.alerts);
    } catch {
      /* silent */
    }
  }, [isPremiumOrPro]);

  useEffect(() => {
    void load();
    const interval = setInterval(() => void load(), 120_000);
    return () => clearInterval(interval);
  }, [load]);

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  const onAck = async (id: string) => {
    await acknowledgeAlert(id);
    setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)));
  };

  const unreadCount = alerts.filter((a) => !a.acknowledged).length;
  if (!isPremiumOrPro) return null;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className={`relative rounded-md border border-soc-border p-1.5 transition hover:bg-soc-accent-soft ${bellColor(alerts)}`}
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="h-4.5 w-4.5">
          <path fillRule="evenodd" d="M10 2a6 6 0 0 0-6 6c0 1.887-.454 3.665-1.257 5.234a.75.75 0 0 0 .515 1.076 32.91 32.91 0 0 0 3.256.508 3.5 3.5 0 0 0 6.972 0 32.903 32.903 0 0 0 3.256-.508.75.75 0 0 0 .515-1.076A11.448 11.448 0 0 1 16 8a6 6 0 0 0-6-6ZM8.05 14.943a33.54 33.54 0 0 0 3.9 0 2 2 0 0 1-3.9 0Z" clipRule="evenodd" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-soc-critical text-[9px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-96 rounded-xl border border-soc-border bg-soc-card shadow-lg">
          <div className="border-b border-soc-border px-4 py-3">
            <h3 className="text-sm font-semibold text-soc-text">Threat Alerts</h3>
            <p className="text-[11px] text-soc-muted">{unreadCount} unresolved</p>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {alerts.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-soc-muted">No alerts</p>
            ) : (
              alerts.map((alert) => {
                const sevColor = alert.severity >= 8 ? "text-soc-critical" : alert.severity >= 5 ? "text-soc-high" : "text-soc-muted";
                return (
                  <div
                    key={alert.id}
                    className={`border-b border-soc-border px-4 py-3 ${alert.acknowledged ? "opacity-50" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1">
                        <div className="flex items-center gap-1.5">
                          <span className={`text-[10px] font-bold uppercase ${sevColor}`}>
                            {alert.severity >= 8 ? "CRITICAL" : alert.severity >= 5 ? "HIGH" : "MEDIUM"}
                          </span>
                          <span className="text-[10px] text-soc-muted">{alert.category}</span>
                        </div>
                        <p className="mt-0.5 text-sm font-medium leading-snug text-soc-text">{alert.title}</p>
                        <p className="mt-1 text-xs text-soc-muted">{alert.reason}</p>
                        <p className="mt-1 text-[11px] font-medium text-soc-accent">{alert.recommended_action}</p>
                      </div>
                    </div>
                    {!alert.acknowledged && (
                      <button
                        type="button"
                        onClick={() => void onAck(alert.id)}
                        className="mt-2 rounded-md border border-soc-border bg-soc-bg px-2.5 py-1 text-[11px] font-medium text-soc-text hover:bg-soc-accent-soft"
                      >
                        Mark as resolved
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
```

### Step 5.2: Add AlertBell to AppShell header

Read `services/frontend/src/components/layout/AppShell.tsx`.

**Add import** at top:
```tsx
import { AlertBell } from "../alerts/AlertBell";
```

**Insert the AlertBell** between the theme toggle `<div>` (ends at line 137) and the plan badge `<span>` (line 139). Insert:
```tsx
<AlertBell plan={user?.plan ?? "free"} />
```

---

## TASK 6 — RUN MIGRATIONS AND BUILD

### Step 6.1: Apply migration

```bash
cd /home/fran/developer/Cibersecurity/BlueTeam/Proyects/soc-siem-ai && docker compose exec api alembic upgrade head
```

If Docker is not running, generate the migration file manually:
```bash
cd services/api && alembic revision --autogenerate -m "add_user_alerts_table"
```
Then review the generated file to confirm it creates the `user_alerts` table with columns: `id`, `user_id`, `article_id`, `severity`, `reason`, `recommended_action`, `acknowledged`, `created_at`.

### Step 6.2: Build frontend

```bash
cd services/frontend && npm run build
```

---

## CONSTRAINTS

1. Do NOT modify existing endpoints or their response shapes.
2. Do NOT change the freemium gating logic in existing routes.
3. Do NOT modify AuthContext.tsx, auth.ts, or existing model files (except `__init__.py` for new import).
4. Do NOT install new dependencies (Python or npm).
5. Do NOT remove or alter existing scoring functions in `dashboard_data_service.py` or `articles.py` — import and reuse them.
6. TypeScript strict mode is ON. No `any` types.
7. All new Python code must have type hints.
8. All DB writes must be idempotent (check before insert in `generate_user_alerts`).
9. Use existing CSS design tokens (`bg-soc-card`, `border-soc-border`, `text-soc-critical`, etc.) — no hardcoded colors.

---

## VALIDATION

After all tasks:

- [ ] `alembic upgrade head` succeeds (or migration file generated correctly).
- [ ] `npm run build` succeeds with zero TypeScript errors.
- [ ] `GET /api/articles/critical` returns 403 for free users, array of 0-3 alerts for premium/pro.
- [ ] `GET /api/alerts` returns alerts list with `unread_count`.
- [ ] `POST /api/alerts/{id}/ack` sets `acknowledged=true`.
- [ ] MyNewsPage shows "Critical for you today" panel with max 3 cards above the feed.
- [ ] Header shows bell icon — grey when no alerts, amber/red when unresolved alerts exist.
- [ ] Clicking bell opens dropdown with alert list and "Mark as resolved" buttons.
- [ ] No existing pages, endpoints, or features are broken.

---

## OUTPUT FORMAT

### 1. Files created
```
services/api/app/services/prioritization_service.py
services/api/app/services/alert_service.py
services/api/app/models/user_alert.py
services/api/app/schemas/prioritization.py
services/api/app/schemas/alerts.py
services/api/app/routers/alerts.py
services/api/alembic/versions/XXXX_add_user_alerts_table.py
services/frontend/src/components/alerts/CriticalAlertCard.tsx
services/frontend/src/components/alerts/AlertBell.tsx
```

### 2. Files modified
```
services/api/app/models/__init__.py — Added UserAlert import
services/api/app/routers/articles.py — Added GET /articles/critical endpoint
services/api/app/main.py — Registered alerts router
services/frontend/src/types/api.ts — Added CriticalAlert, UserAlertItem, UserAlertsResponse types
services/frontend/src/services/api.ts — Added getCriticalArticles, getUserAlerts, acknowledgeAlert functions
services/frontend/src/pages/MyNewsPage.tsx — Added critical alerts panel above feed
services/frontend/src/components/layout/AppShell.tsx — Added AlertBell to header
```

### 3. Migration output
```
$ alembic upgrade head
# Paste output
```

### 4. Build output
```
$ cd services/frontend && npm run build
# Paste output confirming success
```

Execute all 6 tasks in order. Do not skip any. Do not partially implement any.

import json
import re
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import structlog
from sqlalchemy import Date, and_, cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from app.models import AIAnalysis, AIBenchmark, Article, EpssScore, KevItem, PriceSeriesPoint, UserProfile
from app.models.user import User
from app.schemas.dashboard import (
    AIBenchmarkPoint,
    AIBenchmarkTrendPoint,
    AIBenchmarksResponse,
    DashboardAlertsResponse,
    HardwarePricesResponse,
    MitreSummaryItem,
    MitreSummaryResponse,
    NamedCount,
    PriceSeriesData,
    ThreatAlertItem,
    ThreatPostureResponse,
    TimeSeriesPoint,
)

logger = structlog.get_logger()

HIGH_RISK_EPSS_THRESHOLD = 0.5
HIGH_RISK_CVSS_THRESHOLD = 8.0
HIGH_EPSS_THRESHOLD = 0.7
CRITICAL_CVSS_THRESHOLD = 9.0
CVE_PATTERN = re.compile(r"CVE-\d{4}-\d{4,}", re.IGNORECASE)
MODEL_SIZE_PATTERN = re.compile(r"(\d+(?:\.\d+)?)\s*[bB]\b")
CLOSED_MODELS_PATH = Path(__file__).resolve().parents[1] / "data" / "closed_ai_models.json"

MITRE_TACTIC_NAMES: dict[str, str] = {
    "TA0001": "Initial Access",
    "TA0002": "Execution",
    "TA0003": "Persistence",
    "TA0004": "Privilege Escalation",
    "TA0005": "Defense Evasion",
    "TA0006": "Credential Access",
    "TA0007": "Discovery",
    "TA0008": "Lateral Movement",
    "TA0009": "Collection",
    "TA0010": "Exfiltration",
    "TA0011": "Command and Control",
    "TA0040": "Impact",
}

MITRE_TECHNIQUE_NAMES: dict[str, str] = {
    "T1190": "Exploit Public-Facing Application",
    "T1566": "Phishing",
    "T1059": "Command and Scripting Interpreter",
    "T1078": "Valid Accounts",
    "T1055": "Process Injection",
    "T1041": "Exfiltration Over C2 Channel",
    "T1195": "Supply Chain Compromise",
    "T1204": "User Execution",
    "T1486": "Data Encrypted for Impact",
    "T0001": "Zero-Day Exploitation",
    "T0002": "Threat Delivery",
    "T0003": "Malicious Execution",
}

CATEGORY_MITRE_FALLBACKS: dict[str, tuple[str, str, str, str]] = {
    "ransomware": ("TA0040", "Impact", "T1486", "Data Encrypted for Impact"),
    "phishing": ("TA0001", "Initial Access", "T1566", "Phishing"),
    "supply_chain": ("TA0001", "Initial Access", "T1195", "Supply Chain Compromise"),
    "zero_day": ("TA0005", "Defense Evasion", "T0001", "Zero-Day Exploitation"),
    "malware": ("TA0002", "Execution", "T1204", "User Execution"),
}

MIN_MITRE_FALLBACK_ITEMS = 3


def _coerce_month_range(range_value: str) -> int:
    value = range_value.strip().lower()
    if value.endswith("m"):
        value = value[:-1]
    try:
        months = int(value)
    except ValueError:
        return 24
    return max(1, min(months, 120))


def _article_event_time(article: Article) -> datetime:
    return article.published_at or article.fetched_at


def _extract_cves_from_entities(entities: dict[str, Any] | None) -> list[str]:
    if not isinstance(entities, dict):
        return []

    cves: set[str] = set()
    raw_cves = entities.get("cves")
    if isinstance(raw_cves, list):
        for item in raw_cves:
            if isinstance(item, str):
                match = CVE_PATTERN.search(item.strip().upper())
                if match:
                    cves.add(match.group(0).upper())

    for key in ("summary", "description", "title"):
        value = entities.get(key)
        if not isinstance(value, str):
            continue
        for match in CVE_PATTERN.findall(value.upper()):
            cves.add(match.upper())

    return sorted(cves)


def _tokenize_profile_field(value: str | None) -> list[str]:
    if not value:
        return []
    tokens = [token.strip().lower() for token in re.split(r"[,;|]+", value) if token and token.strip()]
    return [token for token in tokens if len(token) >= 3]


def _matches_any_token(text: str, tokens: list[str]) -> bool:
    if not text or not tokens:
        return False
    return any(token in text for token in tokens)


def _extract_mitre_ids(entities: dict[str, Any] | None, key: str) -> list[str]:
    if not isinstance(entities, dict):
        return []

    raw_values = entities.get(key)
    if not isinstance(raw_values, list):
        return []

    normalized: list[str] = []
    for item in raw_values:
        if isinstance(item, str):
            value = item.strip().upper()
            if value:
                normalized.append(value)
        elif isinstance(item, dict):
            value = str(item.get("id", "")).strip().upper()
            if value:
                normalized.append(value)
    return normalized


def _extract_license(category_tags: str | None) -> str | None:
    if not category_tags:
        return None
    parts = [part.strip() for part in category_tags.split("|")]
    for part in parts:
        if part.startswith("license:"):
            value = part.removeprefix("license:").strip()
            return value or None
    return None


def _extract_size(model_name: str, category_tags: str | None) -> str | None:
    match = MODEL_SIZE_PATTERN.search(model_name)
    if match:
        return f"{match.group(1)}B"

    if category_tags:
        for part in [entry.strip() for entry in category_tags.split("|")]:
            if part.lower().startswith("size:"):
                value = part.split(":", 1)[1].strip()
                if value:
                    return value
    return None


def _load_closed_models() -> list[dict[str, Any]]:
    try:
        with CLOSED_MODELS_PATH.open("r", encoding="utf-8") as fp:
            payload = json.load(fp)
    except Exception:
        logger.warning("closed_models_load_failed", path=str(CLOSED_MODELS_PATH))
        return []

    if not isinstance(payload, list):
        return []
    return [item for item in payload if isinstance(item, dict)]


async def get_threat_posture_dashboard(
    db: AsyncSession,
    days: int = 30,
) -> ThreatPostureResponse:
    safe_days = max(1, min(days, 365))
    today = datetime.now(timezone.utc).date()
    start_date = today - timedelta(days=safe_days - 1)
    seven_day_start = today - timedelta(days=6)

    kev_items = (
        await db.execute(
            select(KevItem)
            .where(KevItem.date_added >= start_date)
            .order_by(KevItem.date_added.asc())
        )
    ).scalars().all()

    kev_total = len(kev_items)
    cve_ids = [item.cve_id for item in kev_items]

    trend_counts: dict[date, int] = defaultdict(int)
    vendor_counts: dict[str, int] = defaultdict(int)
    for item in kev_items:
        trend_counts[item.date_added] += 1
        vendor = (item.vendor_product or "unknown").strip() or "unknown"
        vendor_counts[vendor] += 1

    top_vendors = [
        NamedCount(name=name, count=count)
        for name, count in sorted(
            vendor_counts.items(),
            key=lambda item: item[1],
            reverse=True,
        )[:10]
    ]

    latest_epss_map: dict[str, EpssScore] = {}
    if cve_ids:
        latest_dates = (
            await db.execute(
                select(
                    EpssScore.cve_id.label("cve_id"),
                    func.max(EpssScore.score_date).label("max_date"),
                )
                .where(EpssScore.cve_id.in_(cve_ids))
                .group_by(EpssScore.cve_id)
            )
        ).all()

        for cve_id, max_date in latest_dates:
            if max_date is None:
                continue
            score = (
                await db.execute(
                    select(EpssScore).where(
                        and_(
                            EpssScore.cve_id == cve_id,
                            EpssScore.score_date == max_date,
                        )
                    )
                )
            ).scalar_one_or_none()
            if score is not None:
                latest_epss_map[cve_id] = score

    bucket_order = [
        "0.0-0.1",
        "0.1-0.3",
        "0.3-0.7",
        "0.7-1.0",
    ]
    bucket_counts: dict[str, int] = {key: 0 for key in bucket_order}
    high_risk_count = 0
    high_epss_vulnerabilities = 0

    items_last_7d = [item for item in kev_items if item.date_added >= seven_day_start]
    critical_kev_last_7d = sum(
        1 for item in items_last_7d if (item.cvss_score or 0.0) >= CRITICAL_CVSS_THRESHOLD
    )
    new_cves_today = sum(1 for item in kev_items if item.date_added == today)
    severity_scores_7d = [item.cvss_score for item in items_last_7d if item.cvss_score is not None]
    avg_severity_7d = (
        round(sum(severity_scores_7d) / len(severity_scores_7d), 2)
        if severity_scores_7d
        else None
    )

    for item in kev_items:
        epss = latest_epss_map.get(item.cve_id)
        if epss is None:
            continue

        value = epss.epss
        if value < 0.1:
            bucket_counts["0.0-0.1"] += 1
        elif value < 0.3:
            bucket_counts["0.1-0.3"] += 1
        elif value < 0.7:
            bucket_counts["0.3-0.7"] += 1
        else:
            bucket_counts["0.7-1.0"] += 1

        if value >= HIGH_EPSS_THRESHOLD:
            high_epss_vulnerabilities += 1

        if (
            value >= HIGH_RISK_EPSS_THRESHOLD
            and (item.cvss_score or 0.0) >= HIGH_RISK_CVSS_THRESHOLD
        ):
            high_risk_count += 1

    kev_trend = [
        TimeSeriesPoint(date=day, value=float(count))
        for day, count in sorted(trend_counts.items(), key=lambda item: item[0])
    ]
    epss_buckets = [
        NamedCount(name=bucket, count=bucket_counts[bucket]) for bucket in bucket_order
    ]

    last_sync_at = (
        await db.execute(
            select(func.max(KevItem.updated_at))
        )
    ).scalar_one_or_none()

    return ThreatPostureResponse(
        days=safe_days,
        kev_trend=kev_trend,
        top_vendors=top_vendors,
        epss_buckets=epss_buckets,
        high_risk_count=high_risk_count,
        kev_total=kev_total,
        critical_kev_last_7d=critical_kev_last_7d,
        high_epss_vulnerabilities=high_epss_vulnerabilities,
        top_affected_vendor=top_vendors[0].name if top_vendors else None,
        new_cves_today=new_cves_today,
        avg_severity_7d=avg_severity_7d,
        last_sync_at=last_sync_at,
    )


async def get_dashboard_alerts(
    db: AsyncSession,
    user: User | None,
    hours: int = 48,
    limit: int = 5,
) -> DashboardAlertsResponse:
    now = datetime.now(timezone.utc)
    cutoff = now - timedelta(hours=max(24, min(hours, 72)))
    fallback_cutoff = now - timedelta(hours=24)
    safe_limit = max(1, min(limit, 5))

    profile = None
    if user is not None:
        profile = (
            await db.execute(select(UserProfile).where(UserProfile.user_id == user.id))
        ).scalar_one_or_none()
    sector_tokens = _tokenize_profile_field(profile.sector if profile else "")
    stack_tokens = _tokenize_profile_field(profile.stack if profile else "")

    articles = (
        await db.execute(
            select(Article)
            .options(joinedload(Article.source), joinedload(Article.ai_analysis))
            .where(func.coalesce(Article.published_at, Article.fetched_at) >= cutoff)
            .order_by(func.coalesce(Article.published_at, Article.fetched_at).desc())
            .limit(350)
        )
    ).unique().scalars().all()

    cves_by_article: dict[str, list[str]] = {}
    all_cves: set[str] = set()
    for article in articles:
        entities = article.ai_analysis.entities if article.ai_analysis else None
        cves = _extract_cves_from_entities(entities)
        if not cves:
            fallback_blob = " ".join(
                [
                    article.title,
                    article.ai_analysis.summary if article.ai_analysis and article.ai_analysis.summary else "",
                ]
            )
            cves = sorted({match.upper() for match in CVE_PATTERN.findall(fallback_blob.upper())})

        cves_by_article[str(article.id)] = cves
        all_cves.update(cves)

    new_kev_cutoff = (now - timedelta(days=7)).date()
    new_kev_set: set[str] = set()
    high_epss_set: set[str] = set()

    if all_cves:
        new_kev_rows = (
            await db.execute(
                select(KevItem.cve_id)
                .where(KevItem.cve_id.in_(all_cves), KevItem.date_added >= new_kev_cutoff)
            )
        ).all()
        new_kev_set = {str(row[0]).upper() for row in new_kev_rows}

        latest_epss_subquery = (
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
                select(EpssScore.cve_id, EpssScore.epss)
                .join(
                    latest_epss_subquery,
                    and_(
                        EpssScore.cve_id == latest_epss_subquery.c.cve_id,
                        EpssScore.score_date == latest_epss_subquery.c.max_date,
                    ),
                )
            )
        ).all()
        high_epss_set = {
            str(cve_id).upper()
            for cve_id, epss in epss_rows
            if epss is not None and float(epss) >= HIGH_EPSS_THRESHOLD
        }

    scored_alerts: list[ThreatAlertItem] = []
    for article in articles:
        analysis = article.ai_analysis
        severity = int(analysis.severity_score if analysis else 0)
        category = analysis.category if analysis else "general"
        cves = cves_by_article.get(str(article.id), [])

        blob = " ".join(
            [
                article.title,
                analysis.summary if analysis and analysis.summary else "",
                category,
                article.source.name if article.source else "",
            ]
        ).lower()

        sector_match = _matches_any_token(blob, sector_tokens)
        stack_match = _matches_any_token(blob, stack_tokens)
        has_new_kev = any(cve in new_kev_set for cve in cves)
        has_high_epss = any(cve in high_epss_set for cve in cves)

        score = 0
        if severity >= 8:
            score += 3
        if cves:
            score += 2
        if sector_match:
            score += 2
        if stack_match:
            score += 2
        if has_new_kev:
            score += 1
        if has_high_epss:
            score += 1

        if score < 6:
            continue

        scored_alerts.append(
            ThreatAlertItem(
                id=str(article.id),
                title=article.title,
                severity=severity,
                category=category,
                sector=(profile.sector if profile and sector_match else ""),
                cves=cves,
                score=score,
                published_at=_article_event_time(article),
                source=article.source.name if article.source else "unknown",
            )
        )

    scored_alerts.sort(
        key=lambda item: (
            item.score,
            item.published_at or datetime.fromtimestamp(0, tz=timezone.utc),
        ),
        reverse=True,
    )

    if not scored_alerts:
        fallback_articles = [
            article
            for article in articles
            if _article_event_time(article) >= fallback_cutoff
        ]

        fallback_articles.sort(
            key=lambda article: (
                int(article.ai_analysis.severity_score if article.ai_analysis else 0),
                _article_event_time(article),
            ),
            reverse=True,
        )

        for article in fallback_articles[:safe_limit]:
            analysis = article.ai_analysis
            severity = int(analysis.severity_score if analysis else 0)
            category = analysis.category if analysis else "general"
            cves = cves_by_article.get(str(article.id), [])
            scored_alerts.append(
                ThreatAlertItem(
                    id=str(article.id),
                    title=article.title,
                    severity=severity,
                    category=category,
                    sector=(profile.sector if profile else ""),
                    cves=cves,
                    score=max(severity, 1),
                    published_at=_article_event_time(article),
                    source=article.source.name if article.source else "unknown",
                )
            )

    return DashboardAlertsResponse(alerts=scored_alerts[:safe_limit])


async def get_mitre_summary(
    db: AsyncSession,
    days: int = 30,
    limit: int = 6,
) -> MitreSummaryResponse:
    safe_days = max(7, min(days, 120))
    cutoff = datetime.now(timezone.utc) - timedelta(days=safe_days)

    analyses = (
        await db.execute(
            select(AIAnalysis)
            .join(Article, Article.id == AIAnalysis.article_id)
            .where(func.coalesce(Article.published_at, Article.fetched_at) >= cutoff)
        )
    ).scalars().all()

    tactic_counts: dict[str, int] = defaultdict(int)
    technique_counts: dict[str, int] = defaultdict(int)
    tactic_labels: dict[str, str] = {}
    technique_labels: dict[str, str] = {}

    for analysis in analyses:
        entities = analysis.entities if isinstance(analysis.entities, dict) else None
        for tactic in _extract_mitre_ids(entities, "mitre_tactics"):
            tactic_counts[tactic] += 1
        for technique in _extract_mitre_ids(entities, "mitre_techniques"):
            technique_counts[technique] += 1

    if not tactic_counts and not technique_counts:
        for analysis in analyses:
            raw_category = (analysis.category or "").strip().lower()
            normalized_category = re.sub(r"[\s\-]+", "_", raw_category)
            for category_key, fallback in CATEGORY_MITRE_FALLBACKS.items():
                if category_key in normalized_category:
                    tactic_id, tactic_name, technique_id, technique_name = fallback
                    tactic_counts[tactic_id] += 1
                    technique_counts[technique_id] += 1
                    tactic_labels[tactic_id] = tactic_name
                    technique_labels[technique_id] = technique_name
                    break

        default_items = list(CATEGORY_MITRE_FALLBACKS.values())
        for tactic_id, tactic_name, technique_id, technique_name in default_items:
            if len(tactic_counts) < MIN_MITRE_FALLBACK_ITEMS and tactic_id not in tactic_counts:
                tactic_counts[tactic_id] = 1
                tactic_labels[tactic_id] = tactic_name
            if len(technique_counts) < MIN_MITRE_FALLBACK_ITEMS and technique_id not in technique_counts:
                technique_counts[technique_id] = 1
                technique_labels[technique_id] = technique_name
            if (
                len(tactic_counts) >= MIN_MITRE_FALLBACK_ITEMS
                and len(technique_counts) >= MIN_MITRE_FALLBACK_ITEMS
            ):
                break

    top_tactics = sorted(tactic_counts.items(), key=lambda item: item[1], reverse=True)[:limit]
    top_techniques = sorted(technique_counts.items(), key=lambda item: item[1], reverse=True)[:limit]

    tactic_items = [
        MitreSummaryItem(
            id=tactic_id,
            name=tactic_labels.get(tactic_id, MITRE_TACTIC_NAMES.get(tactic_id, tactic_id)),
            count=count,
        )
        for tactic_id, count in top_tactics
    ]
    technique_items = [
        MitreSummaryItem(
            id=technique_id,
            name=technique_labels.get(
                technique_id,
                MITRE_TECHNIQUE_NAMES.get(technique_id, technique_id),
            ),
            count=count,
        )
        for technique_id, count in top_techniques
    ]

    return MitreSummaryResponse(top_tactics=tactic_items, top_techniques=technique_items)


async def get_ai_benchmarks_dashboard(db: AsyncSession) -> AIBenchmarksResponse:
    latest_day = (
        await db.execute(select(func.max(cast(AIBenchmark.updated_at, Date))))
    ).scalar_one_or_none()

    latest_rows: list[AIBenchmark] = []
    if latest_day is not None:
        latest_rows = (
            await db.execute(
                select(AIBenchmark)
                .where(cast(AIBenchmark.updated_at, Date) == latest_day)
                .order_by(AIBenchmark.elo.desc())
                .limit(20)
            )
        ).scalars().all()

    open_models = [
        AIBenchmarkPoint(
            model=row.model,
            elo=row.elo,
            type="open",
            updated_at=row.updated_at,
            category_tags=row.category_tags,
            size=_extract_size(row.model, row.category_tags),
            license=_extract_license(row.category_tags),
        )
        for row in latest_rows
    ]

    trend_models = [row.model for row in latest_rows[:3]]
    trend_rows = []
    if trend_models:
        trend_rows = (
            await db.execute(
                select(
                    cast(AIBenchmark.updated_at, Date).label("snapshot_date"),
                    AIBenchmark.model,
                    func.avg(AIBenchmark.elo).label("avg_elo"),
                )
                .where(AIBenchmark.model.in_(trend_models))
                .group_by(cast(AIBenchmark.updated_at, Date), AIBenchmark.model)
                .order_by(cast(AIBenchmark.updated_at, Date).asc())
            )
        ).all()

    elo_trend = [
        AIBenchmarkTrendPoint(date=snapshot_date, model=model, elo=float(avg_elo))
        for snapshot_date, model, avg_elo in trend_rows
    ]

    last_sync_at = (
        await db.execute(select(func.max(AIBenchmark.updated_at)))
    ).scalar_one_or_none()

    closed_sync_at = last_sync_at or datetime.now(timezone.utc)
    closed_models = []
    for item in _load_closed_models():
        model = str(item.get("model", "")).strip()
        elo = item.get("elo")
        model_type = str(item.get("type", "closed")).strip().lower()
        if not model or not isinstance(elo, (int, float)):
            continue
        if model_type != "closed":
            model_type = "closed"

        closed_models.append(
            AIBenchmarkPoint(
                model=model,
                elo=float(elo),
                type="closed",
                updated_at=closed_sync_at,
                category_tags=None,
                size=item.get("size") if isinstance(item.get("size"), str) else _extract_size(model, None),
                license=item.get("license") if isinstance(item.get("license"), str) else None,
            )
        )

    top_models = sorted(open_models + closed_models, key=lambda item: item.elo, reverse=True)

    return AIBenchmarksResponse(
        top_models=top_models,
        elo_trend=elo_trend,
        last_sync_at=last_sync_at,
    )


async def get_hardware_prices_dashboard(
    db: AsyncSession,
    range_value: str = "24m",
) -> HardwarePricesResponse:
    range_months = _coerce_month_range(range_value)
    cutoff_date = (
        datetime.now(timezone.utc).date()
        - timedelta(days=range_months * 31)
    )

    rows = (
        await db.execute(
            select(PriceSeriesPoint)
            .where(PriceSeriesPoint.point_date >= cutoff_date)
            .order_by(PriceSeriesPoint.series_key.asc(), PriceSeriesPoint.point_date.asc())
        )
    ).scalars().all()

    grouped: dict[tuple[str, str], list[TimeSeriesPoint]] = defaultdict(list)
    for row in rows:
        grouped[(row.series_key, row.source)].append(
            TimeSeriesPoint(date=row.point_date, value=float(row.value))
        )

    series = [
        PriceSeriesData(series_key=series_key, source=source, points=points)
        for (series_key, source), points in grouped.items()
    ]

    last_sync_at = (
        await db.execute(select(func.max(PriceSeriesPoint.created_at)))
    ).scalar_one_or_none()

    return HardwarePricesResponse(
        range_months=range_months,
        series=series,
        memory_prices_note=(
            "TrendForce memory price integration coming soon. "
            "Using FRED + World Bank proxy series for now."
        ),
        last_sync_at=last_sync_at,
    )

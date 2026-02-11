import asyncio
import csv
import io
import re
import uuid
from datetime import date, datetime, timezone
from typing import Any

import httpx
import structlog
from sqlalchemy import Column, Date, DateTime, Float, MetaData, String, Table, select
from sqlalchemy.dialects.postgresql import UUID, insert
from sqlalchemy.ext.asyncio import AsyncSession

logger = structlog.get_logger()

metadata = MetaData()

kev_items_table = Table(
    "kev_items",
    metadata,
    Column("id", UUID(as_uuid=True)),
    Column("cve_id", String(32)),
    Column("vendor_product", String(255)),
    Column("date_added", Date),
    Column("due_date", Date),
    Column("notes", String),
    Column("cvss_score", Float),
    Column("updated_at", DateTime(timezone=True)),
)

epss_scores_table = Table(
    "epss_scores",
    metadata,
    Column("id", UUID(as_uuid=True)),
    Column("cve_id", String(32)),
    Column("epss", Float),
    Column("percentile", Float),
    Column("score_date", Date),
)

CVE_PATTERN = re.compile(r"^CVE-\d{4}-\d{4,}$", re.IGNORECASE)
NVD_CVE_API_URL = "https://services.nvd.nist.gov/rest/json/cves/2.0"
FIRST_EPSS_API_URL = "https://api.first.org/data/v1/epss"
MAX_NVD_FETCH_PER_RUN = 5


def _parse_iso_date(value: str | None) -> date | None:
    if not value:
        return None
    try:
        return datetime.strptime(value[:10], "%Y-%m-%d").date()
    except ValueError:
        return None


def _extract_cvss_score(nvd_payload: dict[str, Any]) -> float | None:
    vulnerabilities = nvd_payload.get("vulnerabilities") or []
    if not vulnerabilities:
        return None

    cve = vulnerabilities[0].get("cve") or {}
    metrics = cve.get("metrics") or {}

    for key in ("cvssMetricV40", "cvssMetricV31", "cvssMetricV30", "cvssMetricV2"):
        values = metrics.get(key) or []
        if not values:
            continue
        metric_data = values[0].get("cvssData") or {}
        score = metric_data.get("baseScore")
        if isinstance(score, (int, float)):
            return float(score)

    return None


async def ingest_cisa_kev_json(
    source_name: str,
    payload: dict[str, Any] | list[Any],
    session: AsyncSession,
) -> int:
    data = payload if isinstance(payload, dict) else {}
    vulnerabilities = data.get("vulnerabilities") or []
    now = datetime.now(timezone.utc)

    rows = []
    for item in vulnerabilities:
        if not isinstance(item, dict):
            continue

        cve_id = str(item.get("cveID", "")).strip().upper()
        if not CVE_PATTERN.match(cve_id):
            continue

        date_added = _parse_iso_date(item.get("dateAdded"))
        if date_added is None:
            continue

        vendor = str(item.get("vendorProject", "")).strip()
        product = str(item.get("product", "")).strip()
        vendor_product = " / ".join(part for part in [vendor, product] if part) or "unknown"

        rows.append(
            {
                "id": uuid.uuid4(),
                "cve_id": cve_id,
                "vendor_product": vendor_product,
                "date_added": date_added,
                "due_date": _parse_iso_date(item.get("dueDate")),
                "notes": str(item.get("notes", "")).strip(),
                "updated_at": now,
            }
        )

    if not rows:
        logger.warning("kev_json_ingest_empty", source=source_name)
        return 0

    stmt = insert(kev_items_table).values(rows)
    stmt = stmt.on_conflict_do_update(
        constraint="uq_kev_items_cve_id",
        set_={
            "vendor_product": stmt.excluded.vendor_product,
            "date_added": stmt.excluded.date_added,
            "due_date": stmt.excluded.due_date,
            "notes": stmt.excluded.notes,
            "updated_at": stmt.excluded.updated_at,
        },
    )

    await session.execute(stmt)
    return len(rows)


async def ingest_nvd_cve_json(
    source_name: str,
    payload: dict[str, Any] | list[Any],
    session: AsyncSession,
) -> int:
    del payload  # NVD enrichment uses KEV CVE IDs already in DB.

    result = await session.execute(
        select(kev_items_table.c.cve_id)
        .where(kev_items_table.c.cvss_score.is_(None))
        .order_by(kev_items_table.c.updated_at.desc())
        .limit(MAX_NVD_FETCH_PER_RUN)
    )
    cve_ids = [value for value in result.scalars().all() if value]
    if not cve_ids:
        logger.warning("nvd_ingest_skipped_no_kev", source=source_name)
        return 0

    semaphore = asyncio.Semaphore(1)
    updates: dict[str, float] = {}

    async with httpx.AsyncClient(
        timeout=30,
        follow_redirects=True,
        headers={"User-Agent": "SOC-SIEM-AI/1.0 (+https://localhost)"},
    ) as client:

        async def fetch_one(cve_id: str) -> None:
            async with semaphore:
                for attempt in range(2):
                    try:
                        response = await client.get(NVD_CVE_API_URL, params={"cveId": cve_id})
                        if response.status_code == 429 and attempt == 0:
                            await asyncio.sleep(6)
                            continue
                        response.raise_for_status()
                    except Exception:
                        if attempt == 1:
                            logger.warning("nvd_fetch_failed", source=source_name, cve_id=cve_id)
                        continue
                    break
                else:
                    return

                score = _extract_cvss_score(response.json())
                if score is not None:
                    updates[cve_id] = score

        await asyncio.gather(*(fetch_one(cve_id) for cve_id in cve_ids))

    if not updates:
        logger.warning("nvd_ingest_empty", source=source_name)
        return 0

    now = datetime.now(timezone.utc)
    for cve_id, score in updates.items():
        await session.execute(
            kev_items_table.update()
            .where(kev_items_table.c.cve_id == cve_id)
            .values(cvss_score=score, updated_at=now)
        )

    return len(updates)


async def ingest_epss_csv(
    source_name: str,
    csv_payload: str,
    session: AsyncSession,
) -> int:
    kev_cves = await _fetch_kev_cves(session)
    if not kev_cves:
        logger.warning("epss_ingest_skipped_no_kev", source=source_name)
        return 0

    score_date = datetime.now(timezone.utc).date()
    rows = []

    reader = csv.DictReader(io.StringIO(csv_payload))
    for record in reader:
        cve_id = str(record.get("cve", "")).strip().upper()
        if cve_id not in kev_cves or not CVE_PATTERN.match(cve_id):
            continue

        try:
            epss_value = float(record.get("epss", 0))
            percentile = float(record.get("percentile", 0))
        except (TypeError, ValueError):
            continue

        rows.append(
            {
                "id": uuid.uuid4(),
                "cve_id": cve_id,
                "epss": epss_value,
                "percentile": percentile,
                "score_date": score_date,
            }
        )

    return await _upsert_epss_rows(session, rows, source_name)


async def ingest_epss_from_api(
    source_name: str,
    session: AsyncSession,
) -> int:
    kev_cves = await _fetch_kev_cves(session)
    if not kev_cves:
        logger.warning("epss_api_ingest_skipped_no_kev", source=source_name)
        return 0

    rows = []
    score_date = datetime.now(timezone.utc).date()

    async with httpx.AsyncClient(
        timeout=30,
        follow_redirects=True,
        headers={"User-Agent": "SOC-SIEM-AI/1.0 (+https://localhost)"},
    ) as client:
        for idx in range(0, len(kev_cves), 100):
            batch = sorted(kev_cves)[idx : idx + 100]
            try:
                response = await client.get(FIRST_EPSS_API_URL, params={"cve": ",".join(batch)})
                response.raise_for_status()
            except Exception:
                logger.warning("epss_api_batch_failed", source=source_name, batch_size=len(batch))
                continue

            data = (response.json() or {}).get("data") or []
            for record in data:
                cve_id = str(record.get("cve", "")).strip().upper()
                if cve_id not in kev_cves or not CVE_PATTERN.match(cve_id):
                    continue

                try:
                    epss_value = float(record.get("epss", 0))
                    percentile = float(record.get("percentile", 0))
                except (TypeError, ValueError):
                    continue

                rows.append(
                    {
                        "id": uuid.uuid4(),
                        "cve_id": cve_id,
                        "epss": epss_value,
                        "percentile": percentile,
                        "score_date": score_date,
                    }
                )

    return await _upsert_epss_rows(session, rows, source_name)


async def _fetch_kev_cves(session: AsyncSession) -> set[str]:
    result = await session.execute(select(kev_items_table.c.cve_id))
    return {value.upper() for value in result.scalars().all() if value}


async def _upsert_epss_rows(
    session: AsyncSession,
    rows: list[dict[str, Any]],
    source_name: str,
) -> int:
    if not rows:
        logger.warning("epss_ingest_empty", source=source_name)
        return 0

    stmt = insert(epss_scores_table).values(rows)
    stmt = stmt.on_conflict_do_update(
        constraint="uq_epss_scores_cve_date",
        set_={
            "epss": stmt.excluded.epss,
            "percentile": stmt.excluded.percentile,
        },
    )

    await session.execute(stmt)
    return len(rows)

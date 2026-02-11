import asyncio
import csv
import io
import re
from datetime import date, datetime, timezone

import httpx
import structlog
from sqlalchemy import Date, and_, cast, delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import async_session
from app.models import AIBenchmark, EpssScore, KevItem, PriceSeriesPoint

logger = structlog.get_logger()

KEV_FEED_URL = "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json"
EPSS_API_URL = "https://api.first.org/data/v1/epss"
NVD_CVE_API_URL = "https://services.nvd.nist.gov/rest/json/cves/2.0"
HF_SPACE_API_URL = "https://huggingface.co/api/spaces/lmarena-ai/chatbot-arena-leaderboard"
HF_SPACE_RESOLVE_URL = (
    "https://huggingface.co/spaces/lmarena-ai/chatbot-arena-leaderboard/resolve/main"
)
ARENA_HARD_AUTO_CSV = "arena_hard_auto_leaderboard_v0.1.csv"
FRED_SERIES_URL = "https://fred.stlouisfed.org/graph/fredgraph.csv"
WORLD_BANK_METALS_URL = (
    "https://api.worldbank.org/v2/country/USA/indicator/NW.NCA.MINR.PC.CD"
)

CVE_PATTERN = re.compile(r"^CVE-\d{4}-\d{4,}$", re.IGNORECASE)
MAX_NVD_FETCH_PER_RUN = 120


def _parse_iso_date(value: str | None) -> date | None:
    if not value:
        return None
    try:
        return datetime.strptime(value[:10], "%Y-%m-%d").date()
    except ValueError:
        return None


async def _request_with_retry(
    client: httpx.AsyncClient,
    method: str,
    url: str,
    *,
    retries: int = 3,
    backoff_seconds: float = 1.0,
    **kwargs,
) -> httpx.Response:
    last_error: Exception | None = None
    for attempt in range(1, retries + 1):
        try:
            response = await client.request(method, url, timeout=30.0, **kwargs)
            response.raise_for_status()
            return response
        except (httpx.HTTPError, httpx.TimeoutException) as exc:
            last_error = exc
            if attempt == retries:
                break
            await asyncio.sleep(backoff_seconds * attempt)
    assert last_error is not None
    raise last_error


def _extract_cvss_score(nvd_payload: dict) -> float | None:
    vulnerabilities = nvd_payload.get("vulnerabilities") or []
    if not vulnerabilities:
        return None
    cve = vulnerabilities[0].get("cve") or {}
    metrics = cve.get("metrics") or {}

    metric_keys = [
        "cvssMetricV40",
        "cvssMetricV31",
        "cvssMetricV30",
        "cvssMetricV2",
    ]
    for key in metric_keys:
        values = metrics.get(key) or []
        if not values:
            continue
        metric_data = values[0].get("cvssData") or {}
        score = metric_data.get("baseScore")
        if isinstance(score, (int, float)):
            return float(score)
    return None


async def _fetch_nvd_cvss_scores(client: httpx.AsyncClient, cve_ids: list[str]) -> dict[str, float]:
    semaphore = asyncio.Semaphore(4)
    scores: dict[str, float] = {}

    async def fetch_one(cve_id: str) -> None:
        async with semaphore:
            try:
                response = await _request_with_retry(
                    client,
                    "GET",
                    NVD_CVE_API_URL,
                    params={"cveId": cve_id},
                    retries=2,
                    backoff_seconds=0.6,
                )
            except Exception:
                logger.warning("nvd_cvss_fetch_failed", cve_id=cve_id)
                return

            score = _extract_cvss_score(response.json())
            if score is not None:
                scores[cve_id] = score

    await asyncio.gather(*(fetch_one(cve_id) for cve_id in cve_ids))
    return scores


async def _ingest_threat_posture(session: AsyncSession, client: httpx.AsyncClient) -> None:
    response = await _request_with_retry(client, "GET", KEV_FEED_URL)
    payload = response.json()
    vulnerabilities = payload.get("vulnerabilities") or []

    parsed_rows: list[dict] = []
    for item in vulnerabilities:
        cve_id = str(item.get("cveID", "")).strip().upper()
        if not CVE_PATTERN.match(cve_id):
            continue
        date_added = _parse_iso_date(item.get("dateAdded"))
        if date_added is None:
            continue
        vendor = str(item.get("vendorProject", "")).strip()
        product = str(item.get("product", "")).strip()
        vendor_product = " / ".join(part for part in [vendor, product] if part) or "unknown"
        notes = str(item.get("notes", "")).strip()
        parsed_rows.append(
            {
                "cve_id": cve_id,
                "vendor_product": vendor_product,
                "date_added": date_added,
                "due_date": _parse_iso_date(item.get("dueDate")),
                "notes": notes,
                "updated_at": datetime.now(timezone.utc),
            }
        )

    if not parsed_rows:
        logger.warning("dashboard_ingest_no_kev_rows")
        return

    upsert_stmt = insert(KevItem).values(parsed_rows)
    upsert_stmt = upsert_stmt.on_conflict_do_update(
        constraint="uq_kev_items_cve_id",
        set_={
            "vendor_product": upsert_stmt.excluded.vendor_product,
            "date_added": upsert_stmt.excluded.date_added,
            "due_date": upsert_stmt.excluded.due_date,
            "notes": upsert_stmt.excluded.notes,
            "updated_at": upsert_stmt.excluded.updated_at,
        },
    )
    await session.execute(upsert_stmt)

    cve_ids = [row["cve_id"] for row in parsed_rows]
    epss_rows: list[dict] = []
    for idx in range(0, len(cve_ids), 100):
        batch = cve_ids[idx : idx + 100]
        epss_response = await _request_with_retry(
            client,
            "GET",
            EPSS_API_URL,
            params={"cve": ",".join(batch)},
            retries=3,
            backoff_seconds=0.8,
        )
        epss_data = (epss_response.json() or {}).get("data") or []
        for score in epss_data:
            cve_id = str(score.get("cve", "")).strip().upper()
            if not CVE_PATTERN.match(cve_id):
                continue
            score_date = _parse_iso_date(score.get("date")) or datetime.now(timezone.utc).date()
            try:
                epss_value = float(score.get("epss", 0))
                percentile = float(score.get("percentile", 0))
            except (TypeError, ValueError):
                continue
            epss_rows.append(
                {
                    "cve_id": cve_id,
                    "epss": epss_value,
                    "percentile": percentile,
                    "score_date": score_date,
                }
            )

    if epss_rows:
        epss_upsert = insert(EpssScore).values(epss_rows)
        epss_upsert = epss_upsert.on_conflict_do_update(
            constraint="uq_epss_scores_cve_date",
            set_={
                "epss": epss_upsert.excluded.epss,
                "percentile": epss_upsert.excluded.percentile,
            },
        )
        await session.execute(epss_upsert)

    recent_cvss_candidates = cve_ids[:MAX_NVD_FETCH_PER_RUN]
    nvd_scores = await _fetch_nvd_cvss_scores(client, recent_cvss_candidates)
    for cve_id, score in nvd_scores.items():
        await session.execute(
            KevItem.__table__.update()
            .where(KevItem.cve_id == cve_id)
            .values(cvss_score=score, updated_at=datetime.now(timezone.utc))
        )

    logger.info(
        "dashboard_ingest_threat_posture_done",
        kev_items=len(parsed_rows),
        epss_scores=len(epss_rows),
        nvd_cvss=len(nvd_scores),
    )


def _parse_arena_elo_rows(csv_text: str) -> tuple[list[dict], datetime]:
    reader = csv.DictReader(io.StringIO(csv_text))
    rows: list[dict] = []
    snapshot_ts = datetime.now(timezone.utc)

    for record in reader:
        model = (record.get("model") or record.get("Model") or "").strip()
        if not model:
            continue

        raw_elo = (
            record.get("elo")
            or record.get("ELO")
            or record.get("score")
            or record.get("Arena Score")
            or record.get("rating")
        )
        if raw_elo is None:
            continue
        try:
            elo = float(raw_elo)
        except ValueError:
            continue

        raw_date = record.get("date") or record.get("updated_at")
        parsed_date = _parse_iso_date(raw_date) if raw_date else None
        if parsed_date is not None:
            snapshot_ts = datetime.combine(parsed_date, datetime.min.time(), tzinfo=timezone.utc)

        rows.append(
            {
                "model": model,
                "elo": elo,
                "category_tags": record.get("category") or record.get("License") or None,
                "updated_at": snapshot_ts,
            }
        )

    return rows, snapshot_ts


async def _resolve_latest_arena_csv(client: httpx.AsyncClient) -> str:
    metadata = await _request_with_retry(client, "GET", HF_SPACE_API_URL)
    siblings = (metadata.json() or {}).get("siblings") or []
    files = [str(item.get("rfilename", "")) for item in siblings]
    leaderboards = sorted(
        [name for name in files if re.fullmatch(r"leaderboard_table_\\d{8}\\.csv", name)],
        reverse=True,
    )
    if leaderboards:
        return leaderboards[0]
    return ARENA_HARD_AUTO_CSV


async def _ingest_ai_benchmarks(session: AsyncSession, client: httpx.AsyncClient) -> None:
    filename = await _resolve_latest_arena_csv(client)
    url = f"{HF_SPACE_RESOLVE_URL}/{filename}"
    response = await _request_with_retry(client, "GET", url, retries=3, backoff_seconds=1.0)
    rows, snapshot_ts = _parse_arena_elo_rows(response.text)

    if not rows:
        logger.warning("dashboard_ingest_ai_benchmarks_empty", file=filename)
        return

    snapshot_day = snapshot_ts.date()
    await session.execute(
        delete(AIBenchmark).where(cast(AIBenchmark.updated_at, Date) == snapshot_day)
    )
    await session.execute(insert(AIBenchmark).values(rows))

    logger.info(
        "dashboard_ingest_ai_benchmarks_done",
        rows=len(rows),
        source_file=filename,
        snapshot_day=str(snapshot_day),
    )


async def _ingest_hardware_prices(session: AsyncSession, client: httpx.AsyncClient) -> None:
    fred_response = await _request_with_retry(
        client,
        "GET",
        FRED_SERIES_URL,
        params={"id": "WPU117"},
        retries=3,
        backoff_seconds=1.0,
    )
    fred_reader = csv.DictReader(io.StringIO(fred_response.text))
    fred_rows = []
    for row in fred_reader:
        point_date = _parse_iso_date(row.get("observation_date"))
        raw_value = row.get("WPU117")
        if point_date is None or raw_value in (None, ".", ""):
            continue
        try:
            value = float(raw_value)
        except ValueError:
            continue
        fred_rows.append(
            {
                "series_key": "fred_semiconductor_ppi_wpu117",
                "point_date": point_date,
                "value": value,
                "source": "fred",
            }
        )

    wb_response = await _request_with_retry(
        client,
        "GET",
        WORLD_BANK_METALS_URL,
        params={"format": "json", "per_page": 70},
        retries=3,
        backoff_seconds=1.0,
    )
    wb_payload = wb_response.json()
    wb_data = wb_payload[1] if isinstance(wb_payload, list) and len(wb_payload) > 1 else []
    wb_rows = []
    for row in wb_data or []:
        raw_date = str(row.get("date", ""))
        raw_value = row.get("value")
        if raw_value in (None, ""):
            continue
        try:
            point_date = date(int(raw_date), 1, 1)
            value = float(raw_value)
        except (TypeError, ValueError):
            continue
        wb_rows.append(
            {
                "series_key": "world_bank_metals_minerals_index_proxy",
                "point_date": point_date,
                "value": value,
                "source": "world_bank",
            }
        )

    all_rows = fred_rows + wb_rows
    if not all_rows:
        logger.warning("dashboard_ingest_hardware_prices_empty")
        return

    upsert_stmt = insert(PriceSeriesPoint).values(all_rows)
    upsert_stmt = upsert_stmt.on_conflict_do_update(
        constraint="uq_price_series_key_date",
        set_={
            "value": upsert_stmt.excluded.value,
            "source": upsert_stmt.excluded.source,
        },
    )
    await session.execute(upsert_stmt)

    logger.info(
        "dashboard_ingest_hardware_prices_done",
        fred_points=len(fred_rows),
        world_bank_points=len(wb_rows),
    )


async def _run_ingest_job(
    job_name: str,
    handler,
) -> None:
    try:
        async with async_session() as session:
            async with httpx.AsyncClient(follow_redirects=True) as client:
                await handler(session, client)
            await session.commit()
        logger.info("dashboard_ingest_job_done", job=job_name)
    except Exception:
        logger.exception("dashboard_ingest_job_failed", job=job_name)


async def ingest_threat_posture_job() -> None:
    await _run_ingest_job("threat_posture", _ingest_threat_posture)


async def ingest_ai_benchmarks_job() -> None:
    await _run_ingest_job("ai_benchmarks", _ingest_ai_benchmarks)


async def ingest_hardware_prices_job() -> None:
    await _run_ingest_job("hardware_prices", _ingest_hardware_prices)


async def run_all_dashboard_ingest_jobs() -> None:
    await ingest_threat_posture_job()
    await ingest_ai_benchmarks_job()
    await ingest_hardware_prices_job()

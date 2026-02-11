import asyncio
import time

import structlog

from app.database import async_session
from app.normalizer import normalize_item
from app.publisher import publish_items
from app.source_registry import ALL_SOURCES, CSV_SOURCES, JSON_SOURCES, RSS_SOURCES
from app.sources.base import BaseScraper
from app.sources.configurable_rss import ConfigurableRSSScraper
from app.workers.csv_ingest_worker import CSVIngestWorker
from app.workers.json_ingest_worker import JSONIngestWorker
from app.workers.security_data_ingest import (
    ingest_cisa_kev_json,
    ingest_epss_csv,
    ingest_epss_from_api,
    ingest_nvd_cve_json,
)
from app.workers.source_sync import sync_sources
from soc_shared.metrics import (
    SCRAPER_DURATION,
    SCRAPER_ERRORS,
    SCRAPER_ITEMS_FETCHED,
)

logger = structlog.get_logger()

RSS_SCRAPERS: list[BaseScraper] = [
    ConfigurableRSSScraper(name=source.name, url=source.url) for source in RSS_SOURCES
]

_json_source_map = {source.name: source for source in JSON_SOURCES}
_csv_source_map = {source.name: source for source in CSV_SOURCES}

JSON_WORKERS: list[JSONIngestWorker] = [
    JSONIngestWorker(
        name="cisa_kev_json",
        url=_json_source_map["cisa_kev_json"].url,
        ingest_fn=ingest_cisa_kev_json,
    ),
    JSONIngestWorker(
        name="nvd_cve_json",
        url=_json_source_map["nvd_cve_json"].url,
        ingest_fn=ingest_nvd_cve_json,
        params={"resultsPerPage": 1},
    ),
]

CSV_WORKERS: list[CSVIngestWorker] = [
    CSVIngestWorker(
        name="first_epss_csv",
        url=_csv_source_map["first_epss_csv"].url,
        ingest_fn=ingest_epss_csv,
        fallback_fn=ingest_epss_from_api,
    ),
]


async def run_scraper(scraper: BaseScraper) -> None:
    """Run a single scraper: fetch → normalize → publish."""
    start = time.monotonic()
    try:
        logger.info("scraper_starting", source=scraper.name, stage="fetch")
        items = await scraper.fetch()
        elapsed = time.monotonic() - start

        SCRAPER_ITEMS_FETCHED.labels(source=scraper.name).inc(len(items))
        SCRAPER_DURATION.labels(source=scraper.name).observe(elapsed)

        normalized = [normalize_item(item) for item in items]
        count = await publish_items(normalized)

        logger.info(
            "scraper_completed",
            source=scraper.name,
            stage="done",
            fetched=len(items),
            published=count,
            latency_ms=round(elapsed * 1000),
        )
    except Exception as exc:
        SCRAPER_ERRORS.labels(source=scraper.name, error_type=type(exc).__name__).inc()
        logger.exception("scraper_failed", source=scraper.name, stage="fetch")


async def run_json_worker(worker: JSONIngestWorker) -> None:
    start = time.monotonic()
    try:
        async with async_session() as session:
            count = await worker.run(session)
            await session.commit()
        elapsed = time.monotonic() - start
        SCRAPER_ITEMS_FETCHED.labels(source=worker.name).inc(count)
        SCRAPER_DURATION.labels(source=worker.name).observe(elapsed)
    except Exception as exc:
        SCRAPER_ERRORS.labels(source=worker.name, error_type=type(exc).__name__).inc()
        logger.exception("json_worker_failed", source=worker.name, stage="ingest")


async def run_csv_worker(worker: CSVIngestWorker) -> None:
    start = time.monotonic()
    try:
        async with async_session() as session:
            count = await worker.run(session)
            await session.commit()
        elapsed = time.monotonic() - start
        SCRAPER_ITEMS_FETCHED.labels(source=worker.name).inc(count)
        SCRAPER_DURATION.labels(source=worker.name).observe(elapsed)
    except Exception as exc:
        SCRAPER_ERRORS.labels(source=worker.name, error_type=type(exc).__name__).inc()
        logger.exception("csv_worker_failed", source=worker.name, stage="ingest")


async def sync_registered_sources() -> None:
    try:
        async with async_session() as session:
            await sync_sources(session, ALL_SOURCES)
            await session.commit()
    except Exception:
        logger.exception("source_registry_sync_failed")


async def run_all_scrapers() -> None:
    """Run all registered scrapers concurrently."""
    logger.info(
        "scrape_cycle_starting",
        rss_scrapers=len(RSS_SCRAPERS),
        json_workers=len(JSON_WORKERS),
        csv_workers=len(CSV_WORKERS),
        stage="cycle",
    )
    await sync_registered_sources()

    tasks = [run_scraper(scraper) for scraper in RSS_SCRAPERS]
    tasks.extend(run_json_worker(worker) for worker in JSON_WORKERS)
    tasks.extend(run_csv_worker(worker) for worker in CSV_WORKERS)
    await asyncio.gather(*tasks, return_exceptions=True)
    logger.info("scrape_cycle_completed", stage="cycle")

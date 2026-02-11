import asyncio
import os

import structlog
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from prometheus_client import start_http_server

from app.config import settings
from app.scheduler import run_all_scrapers
from soc_shared.logging import setup_logging

# Configure structured logging before anything else
setup_logging(
    service_name="scraper",
    log_level=os.getenv("LOG_LEVEL", "INFO"),
    json_output=os.getenv("LOG_FORMAT", "json") == "json",
)

logger = structlog.get_logger()


async def main():
    # Start Prometheus metrics server on port 9101
    metrics_port = int(os.getenv("METRICS_PORT", "9101"))
    start_http_server(metrics_port)
    logger.info("metrics_server_started", port=metrics_port)

    logger.info(
        "scraper_service_starting",
        interval_minutes=settings.scrape_interval_minutes,
    )

    # Run once immediately on startup
    await run_all_scrapers()

    # Then schedule periodic runs
    scheduler = AsyncIOScheduler()
    scheduler.add_job(
        run_all_scrapers,
        "interval",
        minutes=settings.scrape_interval_minutes,
        id="scrape_all",
    )
    scheduler.start()

    logger.info("scheduler_started")

    # Keep the process alive
    try:
        while True:
            await asyncio.sleep(3600)
    except (KeyboardInterrupt, SystemExit):
        scheduler.shutdown()
        logger.info("scraper_service_stopped")


if __name__ == "__main__":
    asyncio.run(main())

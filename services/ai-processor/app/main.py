import asyncio
import os

import structlog
from prometheus_client import start_http_server

from app.config import settings
from app.worker import process_queue
from soc_shared.logging import setup_logging

# Configure structured logging before anything else
setup_logging(
    service_name="ai-processor",
    log_level=os.getenv("LOG_LEVEL", "INFO"),
    json_output=os.getenv("LOG_FORMAT", "json") == "json",
)

logger = structlog.get_logger()


async def main():
    # Start Prometheus metrics server on port 9102
    metrics_port = int(os.getenv("METRICS_PORT", "9102"))
    start_http_server(metrics_port)
    logger.info("metrics_server_started", port=metrics_port)

    logger.info(
        "ai_processor_starting",
        model=settings.llm_model,
        provider=settings.llm_provider,
        poll_interval=settings.poll_interval_seconds,
        max_retries=settings.max_retry_attempts,
    )

    while True:
        try:
            count = await process_queue()
            if count > 0:
                logger.info("batch_processed", count=count)
        except Exception:
            logger.exception("worker_loop_error")

        await asyncio.sleep(settings.poll_interval_seconds)


if __name__ == "__main__":
    asyncio.run(main())

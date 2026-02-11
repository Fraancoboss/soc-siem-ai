"""Structured JSON logging configuration shared across all services.

Every log line includes: service, correlation_id, source, stage, level, msg, timestamp.
Usage:
    from soc_shared.logging import setup_logging
    setup_logging(service_name="api")
"""

import logging
import sys

import structlog


def setup_logging(service_name: str, log_level: str = "INFO", json_output: bool = True):
    """Configure structured logging for a service.

    Args:
        service_name: Name injected into every log line (api, scraper, ai-processor).
        log_level: Python log level string.
        json_output: If True emit JSON lines; if False emit colored console output.
    """
    shared_processors: list[structlog.types.Processor] = [
        structlog.contextvars.merge_contextvars,
        structlog.stdlib.add_log_level,
        structlog.stdlib.add_logger_name,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.StackInfoRenderer(),
        structlog.processors.UnicodeDecoder(),
    ]

    if json_output:
        renderer: structlog.types.Processor = structlog.processors.JSONRenderer()
    else:
        renderer = structlog.dev.ConsoleRenderer(colors=True)

    structlog.configure(
        processors=[
            *shared_processors,
            structlog.processors.format_exc_info,
            renderer,
        ],
        wrapper_class=structlog.stdlib.BoundLogger,
        context_class=dict,
        logger_factory=structlog.stdlib.LoggerFactory(),
        cache_logger_on_first_use=True,
    )

    # Configure stdlib root logger to also use structlog
    logging.basicConfig(
        format="%(message)s",
        stream=sys.stdout,
        level=getattr(logging, log_level.upper(), logging.INFO),
    )

    # Bind service name globally so every log line has it
    structlog.contextvars.clear_contextvars()
    structlog.contextvars.bind_contextvars(service=service_name)


def bind_correlation(correlation_id: str, **extra):
    """Bind correlation_id (and optional extra fields) to the current context.

    Call this at the start of processing an item so all downstream logs include it.
    """
    structlog.contextvars.bind_contextvars(correlation_id=correlation_id, **extra)


def unbind_correlation():
    """Clear correlation_id from context after processing an item."""
    structlog.contextvars.unbind_contextvars("correlation_id", "source", "stage")

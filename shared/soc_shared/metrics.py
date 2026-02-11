"""Shared Prometheus metrics definitions.

Each service imports and uses the counters/histograms relevant to it.
Metrics are exposed via /metrics endpoint in each service.
"""

from prometheus_client import Counter, Gauge, Histogram

# ── Scraper metrics ──
SCRAPER_ITEMS_FETCHED = Counter(
    "soc_scraper_items_fetched_total",
    "Total items fetched from sources",
    ["source"],
)
SCRAPER_ITEMS_PUBLISHED = Counter(
    "soc_scraper_items_published_total",
    "Total items published to ingest queue",
    ["source"],
)
SCRAPER_ERRORS = Counter(
    "soc_scraper_errors_total",
    "Total scraper errors",
    ["source", "error_type"],
)
SCRAPER_DURATION = Histogram(
    "soc_scraper_fetch_duration_seconds",
    "Time to fetch from a source",
    ["source"],
)

# ── Queue metrics ──
QUEUE_DEPTH_INGEST = Gauge(
    "soc_queue_depth_ingest",
    "Number of items in ingest queue",
)
QUEUE_DEPTH_DEAD_LETTER = Gauge(
    "soc_queue_depth_dead_letter",
    "Number of items in dead letter queue",
)

# ── AI Processor metrics ──
PROCESSOR_ITEMS_PROCESSED = Counter(
    "soc_processor_items_processed_total",
    "Total items processed by AI pipeline",
    ["category"],
)
PROCESSOR_ITEMS_FAILED = Counter(
    "soc_processor_items_failed_total",
    "Total items that failed AI processing",
    ["error_type"],
)
PROCESSOR_ITEMS_DLQ = Counter(
    "soc_processor_items_dead_lettered_total",
    "Total items moved to dead letter queue",
)
PROCESSOR_DURATION = Histogram(
    "soc_processor_pipeline_duration_seconds",
    "Time to process a single item through AI pipeline",
    buckets=[0.5, 1, 2, 5, 10, 30, 60, 120],
)
PROCESSOR_RETRIES = Counter(
    "soc_processor_retries_total",
    "Total retry attempts",
)

# ── API metrics ──
API_REQUESTS = Counter(
    "soc_api_requests_total",
    "Total API requests",
    ["method", "endpoint", "status"],
)
API_LATENCY = Histogram(
    "soc_api_request_duration_seconds",
    "API request latency",
    ["method", "endpoint"],
    buckets=[0.01, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
)

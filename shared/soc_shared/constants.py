from enum import StrEnum


class Category(StrEnum):
    RANSOMWARE = "ransomware"
    VULNERABILITY = "vulnerability"
    PHISHING = "phishing"
    BREACH = "breach"
    MALWARE = "malware"
    APT = "apt"
    DDOS = "ddos"
    SUPPLY_CHAIN = "supply_chain"
    ZERO_DAY = "zero_day"
    POLICY = "policy"
    GENERAL = "general"


class Severity(StrEnum):
    CRITICAL = "critical"
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    INFO = "info"


class SourceType(StrEnum):
    RSS = "rss"
    API = "api"
    SCRAPER = "scraper"


# Severity score ranges (1-10)
SEVERITY_SCORE_MAP: dict[Severity, tuple[int, int]] = {
    Severity.CRITICAL: (9, 10),
    Severity.HIGH: (7, 8),
    Severity.MEDIUM: (4, 6),
    Severity.LOW: (2, 3),
    Severity.INFO: (1, 1),
}

# ── Redis queue names ──
REDIS_QUEUE_INGEST = "soc:queue:ingest"
REDIS_QUEUE_PROCESSING = "soc:queue:processing"
REDIS_QUEUE_DEAD_LETTER = "soc:queue:dead_letter"
REDIS_PROCESSED_SET = "soc:intel:processed"

# Legacy alias (referenced by old code)
REDIS_QUEUE_NAME = REDIS_QUEUE_INGEST

# ── Pipeline retry config ──
MAX_RETRY_ATTEMPTS = 3
RETRY_BACKOFF_BASE_SECONDS = 5  # exponential: 5, 10, 20

# SOC-SIEM-AI Architecture

> Cybersecurity Intelligence Platform -- automated collection, AI-powered analysis, and structured delivery of threat intelligence.

---

## Table of Contents

1. [System Overview](#system-overview)
2. [Component Diagram](#component-diagram)
3. [Service Descriptions](#service-descriptions)
4. [Data Flow and Lifecycle](#data-flow-and-lifecycle)
5. [Shared Package (`soc_shared`)](#shared-package-soc_shared)
6. [Redis Queue Design](#redis-queue-design)
7. [AI Processing Pipeline](#ai-processing-pipeline)
8. [Database Schema](#database-schema)
9. [API Layer](#api-layer)
10. [Observability Architecture](#observability-architecture)
11. [Deployment Profiles](#deployment-profiles)
12. [Security Model](#security-model)

---

## System Overview

SOC-SIEM-AI is a containerized, event-driven platform that continuously scrapes cybersecurity intelligence sources, enriches articles through an LLM-powered analysis pipeline, and exposes the results through a REST API. Every item is tracked end-to-end via a deterministic `correlation_id`, enabling full traceability from ingestion through storage and retrieval.

**Core Principles:**

- **Idempotency** -- every write operation uses `ON CONFLICT` upserts; reprocessing an item produces the same result without duplicates.
- **Resilience** -- failed items are retried with exponential backoff and eventually routed to a dead letter queue.
- **Observability** -- structured JSON logs with correlation IDs, Prometheus metrics on every service, and optional centralized log aggregation via ELK.
- **Modularity** -- services communicate exclusively through Redis queues and PostgreSQL; adding a new scraper source or swapping the LLM provider requires no changes to other services.

---

## Component Diagram

```mermaid
graph TB
    subgraph External Sources
        THN["The Hacker News<br/>(RSS)"]
        BC["Bleeping Computer<br/>(RSS)"]
        CISA["CISA Alerts<br/>(RSS)"]
    end

    subgraph Core Services
        SCRAPER["Scraper Service<br/><i>Python / asyncio</i><br/>:9101 metrics"]
        AI["AI Processor<br/><i>Python / LiteLLM</i><br/>:9102 metrics"]
        API["API Service<br/><i>FastAPI / Uvicorn</i><br/>:8000"]
        FRONTEND["Frontend<br/><i>React (planned)</i><br/>:5173"]
    end

    subgraph Infrastructure
        REDIS[("Redis 7<br/>Queues + Dedup Set")]
        PG[("PostgreSQL 16<br/>articles, ai_analyses,<br/>sources, tags")]
    end

    subgraph Monitoring [Optional: monitoring profile]
        PROM["Prometheus<br/>:9090"]
        GRAF["Grafana<br/>:3001"]
    end

    subgraph ELK [Optional: elk profile]
        ES["Elasticsearch 8.15<br/>:9200"]
        LS["Logstash 8.15"]
        KIB["Kibana 8.15<br/>:5601"]
    end

    subgraph LLM Providers
        OPENAI["OpenAI API"]
        ANTHROPIC["Anthropic API"]
        OLLAMA["Ollama<br/>(local)"]
    end

    THN -->|RSS feed| SCRAPER
    BC -->|RSS feed| SCRAPER
    CISA -->|RSS feed| SCRAPER

    SCRAPER -->|"LPUSH soc:queue:ingest"| REDIS
    SCRAPER -->|"SADD soc:intel:processed<br/>(dedup check)"| REDIS

    REDIS -->|"RPOP soc:queue:ingest"| AI
    AI -->|"LiteLLM acompletion()"| OPENAI
    AI -->|"LiteLLM acompletion()"| ANTHROPIC
    AI -->|"LiteLLM acompletion()"| OLLAMA
    AI -->|"INSERT ... ON CONFLICT"| PG
    AI -->|"LPUSH soc:queue:dead_letter<br/>(on permanent failure)"| REDIS

    PG -->|"async SQLAlchemy queries"| API
    REDIS -->|"queue depth gauges"| API
    API -->|"REST JSON"| FRONTEND

    SCRAPER -.->|"/metrics"| PROM
    AI -.->|"/metrics"| PROM
    API -.->|"/metrics"| PROM
    PROM -.->|"data source"| GRAF

    SCRAPER -.->|"JSON stdout"| LS
    AI -.->|"JSON stdout"| LS
    API -.->|"JSON stdout"| LS
    LS -.->|"index"| ES
    ES -.->|"query"| KIB
```

---

## Service Descriptions

### Scraper Service

| Property | Value |
|---|---|
| **Location** | `services/scraper/` |
| **Entrypoint** | `app/main.py` |
| **Metrics port** | 9101 |
| **Dependencies** | Redis |

The scraper runs on a configurable schedule, fetching articles from registered intelligence sources concurrently via `asyncio.gather`. Each source implements the `BaseScraper` abstract class, providing a `name`, `url`, and `fetch()` method.

**Current sources:**

| Source | Class | Feed Type |
|---|---|---|
| The Hacker News | `TheHackerNewsScraper` | RSS |
| Bleeping Computer | `BleepingComputerScraper` | RSS |
| CISA Alerts | `CISAAlertsScraper` | RSS |

**Pipeline per cycle:** `fetch()` --> `normalize_item()` (HTML stripping via BeautifulSoup) --> `publish_items()` (dedup check + queue push).

### AI Processor Service

| Property | Value |
|---|---|
| **Location** | `services/ai-processor/` |
| **Entrypoint** | `app/main.py` |
| **Metrics port** | 9102 |
| **Dependencies** | Redis, PostgreSQL, LLM provider |

A polling worker that consumes items from the Redis ingest queue in configurable batches (default: 10). Each item passes through the three-stage AI pipeline, and results are written to PostgreSQL with idempotent upserts. Failed items are retried or dead-lettered.

**Configuration:**

| Variable | Default | Description |
|---|---|---|
| `LLM_PROVIDER` | `openai` | LLM backend: `openai`, `anthropic`, `ollama` |
| `LLM_MODEL` | `gpt-4o-mini` | Model identifier passed to LiteLLM |
| `POLL_INTERVAL_SECONDS` | `5` | Seconds between queue polls |
| `BATCH_SIZE` | `10` | Max items per poll cycle |

### API Service

| Property | Value |
|---|---|
| **Location** | `services/api/` |
| **Entrypoint** | `app/main.py` |
| **Framework** | FastAPI 0.1.0 |
| **Port** | 8000 |
| **Dependencies** | PostgreSQL, Redis |

Exposes processed intelligence data over REST. Uses async SQLAlchemy with `asyncpg` for non-blocking database access. Includes Alembic for schema migrations.

**Endpoints:**

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | No | Health check |
| `GET` | `/api/articles` | No | Paginated article list (filters: `category`, `source`, `min_severity`) |
| `GET` | `/api/articles/{id}` | No | Single article with AI analysis |
| `GET` | `/api/search?q=` | No | Full-text search across titles and summaries |
| `GET` | `/api/sources` | No | List registered intelligence sources |
| `GET` | `/api/stats/overview` | API Key | Aggregated platform statistics |
| `GET` | `/api/stats/trends?days=` | API Key | Trend data over configurable time window |
| `GET` | `/metrics` | No | Prometheus scrape endpoint |

### Frontend (Planned)

| Property | Value |
|---|---|
| **Location** | `services/frontend/` (not yet created) |
| **Stack** | React |
| **Dev port** | 5173 |

The frontend will consume the FastAPI REST API and provide a dashboard for SOC analysts to browse, search, and triage intelligence articles.

---

## Data Flow and Lifecycle

The following sequence diagram traces the complete lifecycle of a single intelligence article, from source scraping through to an analyst querying the API.

```mermaid
sequenceDiagram
    autonumber
    participant SRC as RSS Source
    participant SCR as Scraper Service
    participant NRM as Normalizer
    participant PUB as Publisher
    participant RED as Redis
    participant WRK as AI Processor Worker
    participant LLM as LLM Provider<br/>(via LiteLLM)
    participant PG as PostgreSQL
    participant API as FastAPI
    participant CLI as Client / Frontend

    Note over SCR: Scheduled cycle triggers

    SCR->>SRC: HTTP GET (RSS feed)
    SRC-->>SCR: XML response with articles

    SCR->>NRM: normalize_item(IntelItem)
    NRM-->>SCR: Cleaned IntelItem<br/>(HTML stripped, whitespace normalized)

    SCR->>PUB: publish_items([IntelItem, ...])

    PUB->>RED: SISMEMBER soc:intel:processed {url_hash}
    RED-->>PUB: 0 (not seen) / 1 (duplicate)

    alt New item (not duplicate)
        PUB->>RED: LPUSH soc:queue:ingest {json}
        PUB->>RED: SADD soc:intel:processed {url_hash}
        Note over PUB: correlation_id = sha256(source_name:url)[:16]
    else Duplicate
        Note over PUB: Skip silently
    end

    Note over WRK: Poll cycle (every 5s)

    WRK->>RED: RPOP soc:queue:ingest
    RED-->>WRK: IntelItem JSON

    Note over WRK: bind_correlation(correlation_id)

    rect rgb(240, 248, 255)
        Note over WRK,LLM: AI Pipeline (3 stages)

        WRK->>LLM: Step 1: summarize(raw_content)
        LLM-->>WRK: Summary text

        WRK->>LLM: Step 2: classify(title, summary)
        LLM-->>WRK: Category + severity_score (1-10)

        WRK->>LLM: Step 3: extract_entities(title, summary, raw_content)
        LLM-->>WRK: {companies, cves, sectors, threat_actors, countries}
    end

    WRK->>PG: INSERT source ON CONFLICT (name) DO NOTHING
    WRK->>PG: INSERT article ON CONFLICT (url_hash) DO UPDATE
    WRK->>PG: INSERT ai_analysis ON CONFLICT (article_id) DO UPDATE
    PG-->>WRK: Committed

    Note over WRK: unbind_correlation()

    CLI->>API: GET /api/articles?category=ransomware&min_severity=7
    API->>PG: SELECT articles JOIN ai_analyses JOIN sources
    PG-->>API: Result set
    API-->>CLI: JSON response (paginated)
```

### Error Path

```mermaid
sequenceDiagram
    autonumber
    participant WRK as AI Processor Worker
    participant LLM as LLM Provider
    participant RED as Redis

    WRK->>LLM: summarize(raw_content)
    LLM--xWRK: Error (timeout / rate limit / 500)

    Note over WRK: attempt < 3

    WRK->>WRK: item.attempt += 1
    WRK->>WRK: sleep(5s * 2^(attempt-1))<br/>Backoff: 5s, 10s, 20s
    WRK->>RED: LPUSH soc:queue:ingest {json with attempt++}

    Note over WRK: ... later, attempt = 3 ...

    WRK->>LLM: summarize(raw_content)
    LLM--xWRK: Error (permanent failure)

    Note over WRK: attempt >= MAX_RETRY_ATTEMPTS (3)

    WRK->>RED: LPUSH soc:queue:dead_letter {json with last_error}
    Note over RED: Item preserved for manual inspection<br/>`make dlq-inspect`
```

---

## Shared Package (`soc_shared`)

All services depend on the `soc_shared` Python package, mounted at `/app/shared` in each container. This ensures consistency in data contracts, logging format, metric names, and Redis key conventions.

| Module | Purpose |
|---|---|
| `schemas.py` | Pydantic models: `IntelItem`, `AIAnalysisResult`, `ExtractedEntities` |
| `constants.py` | Enums (`Category`, `Severity`, `SourceType`), Redis key names, retry config |
| `logging.py` | Structured JSON logging via `structlog` with `correlation_id` binding |
| `metrics.py` | Prometheus counter/histogram/gauge definitions shared across services |
| `redis_client.py` | Async Redis singleton (`redis.asyncio`) |

### Correlation ID

The `correlation_id` is the primary traceability key across the entire platform:

```
correlation_id = sha256(source_name + ":" + url).hexdigest()[:16]
```

- **Generated** by `IntelItem.model_post_init()` at scraper time.
- **Propagated** through Redis queue messages as a JSON field.
- **Bound** to structlog context via `bind_correlation()` in every service.
- **Stored** in the `articles.correlation_id` database column (indexed).
- **Queryable** in logs via `correlation_id` field in any JSON log line.

This allows an operator to trace a single article's full journey by filtering on one 16-character hex string across all services and log aggregation systems.

---

## Redis Queue Design

Redis serves two roles: message queue (lists) and deduplication registry (set).

| Key | Type | Purpose |
|---|---|---|
| `soc:queue:ingest` | List | Primary work queue. Scraper pushes (`LPUSH`), AI Processor pops (`RPOP`). |
| `soc:queue:processing` | List | Reserved for reliable queue pattern (move-on-pop). |
| `soc:queue:dead_letter` | List | Permanently failed items after exhausting retries. |
| `soc:intel:processed` | Set | URL hashes of all previously seen articles for deduplication. |

**Queue semantics:** LPUSH/RPOP gives FIFO ordering. Items are serialized as JSON (Pydantic `model_dump_json()`). The `attempt` and `last_error` fields are updated on each retry cycle before re-enqueuing.

---

## AI Processing Pipeline

Each article passes through three sequential LLM stages via `LiteLLM`, which abstracts the underlying provider.

```
summarize --> classify --> extract_entities
```

| Stage | Input | Output | Description |
|---|---|---|---|
| **Summarize** | `raw_content` | `summary: str` | Concise threat intelligence summary |
| **Classify** | `title`, `summary` | `category: Category`, `severity_score: int(1-10)` | Threat category and severity assessment |
| **Extract Entities** | `title`, `summary`, `raw_content` | `ExtractedEntities` | Structured extraction of companies, CVEs, sectors, threat actors, countries |

**Severity mapping:**

| Score Range | Severity Level |
|---|---|
| 9 -- 10 | `critical` |
| 7 -- 8 | `high` |
| 4 -- 6 | `medium` |
| 2 -- 3 | `low` |
| 1 | `info` |

**LLM provider configuration:**

| Provider | `LLM_PROVIDER` | `LLM_MODEL` example | Model prefix |
|---|---|---|---|
| OpenAI | `openai` | `gpt-4o-mini` | (none) |
| Anthropic | `anthropic` | `claude-sonnet-4-20250514` | `anthropic/` |
| Ollama | `ollama` | `llama3` | `ollama/` |

All LLM calls use `temperature=0.3` and `max_tokens=1024` for deterministic, focused outputs.

**Retry policy:**

| Attempt | Backoff Delay | Action on Failure |
|---|---|---|
| 1 | 5 seconds | Re-enqueue to `soc:queue:ingest` |
| 2 | 10 seconds | Re-enqueue to `soc:queue:ingest` |
| 3 | 20 seconds | Move to `soc:queue:dead_letter` |

---

## Database Schema

PostgreSQL 16 with async access via SQLAlchemy 2.0 + `asyncpg`. Migrations managed by Alembic.

### Entity-Relationship Overview

| Table | Primary Key | Unique Constraints | Description |
|---|---|---|---|
| `sources` | `id` (UUID) | `name` | Intelligence source registry |
| `articles` | `id` (UUID) | `url`, `url_hash` | Raw scraped articles |
| `ai_analyses` | `id` (UUID) | `article_id` | AI processing results (1:1 with articles) |
| `tags` | `id` (UUID) | `name` | Tag taxonomy |
| `article_tags` | composite | -- | Many-to-many join table |

### Key Columns

**articles:**

| Column | Type | Notes |
|---|---|---|
| `correlation_id` | `VARCHAR(16)` | Indexed. Traceability key across all services. |
| `url_hash` | `VARCHAR(64)` | `sha256(url)`. Unique constraint for idempotent upserts. |
| `published_at` | `TIMESTAMPTZ` | Descending index for chronological queries. |

**ai_analyses:**

| Column | Type | Notes |
|---|---|---|
| `article_id` | `UUID` | Unique FK to articles. `ON DELETE CASCADE`. |
| `category` | `VARCHAR(100)` | One of the `Category` enum values. |
| `severity_score` | `INTEGER` | 1--10 scale. |
| `entities` | `JSONB` | Structured: `{companies, cves, sectors, threat_actors, countries}` |
| `model_used` | `VARCHAR(100)` | LLM model identifier for audit trail. |

---

## API Layer

### Middleware Stack

Middleware executes in the order listed (outermost first):

1. **SecurityHeadersMiddleware** -- injects `X-Content-Type-Options`, `X-Frame-Options`, `X-XSS-Protection`, `Referrer-Policy`, `Permissions-Policy`, and `Strict-Transport-Security` (non-debug only).
2. **PrometheusMiddleware** -- records `soc_api_requests_total` and `soc_api_request_duration_seconds` per method/endpoint/status.
3. **CORSMiddleware** -- configurable origins via `CORS_ORIGINS` env var (default: `localhost:5173,localhost:3000`).

### Rate Limiting

Implemented via `slowapi` (token bucket per remote IP address):

| Scope | Limit |
|---|---|
| Default (all endpoints) | `60/minute` |
| Auth-related | `10/minute` |

Rate limit exceeded returns HTTP 429 with a `Retry-After` header.

### Authentication

Simple API key authentication via `X-API-Key` header, applied as a FastAPI dependency on protected router groups (currently: `/api/stats/*`).

- If `API_KEY` environment variable is set, the header must match exactly.
- If `API_KEY` is empty, authentication is disabled (development mode).

---

## Observability Architecture

```mermaid
graph LR
    subgraph Application Services
        SCR["Scraper<br/>:9101/metrics"]
        AI["AI Processor<br/>:9102/metrics"]
        API["API<br/>:8000/metrics"]
    end

    subgraph Structured Logs [JSON Structured Logs - stdout]
        LOG_SCR["Scraper logs"]
        LOG_AI["AI Processor logs"]
        LOG_API["API logs"]
    end

    subgraph Metrics Pipeline [Profile: monitoring]
        PROM["Prometheus<br/>:9090"]
        GRAF["Grafana<br/>:3001"]
    end

    subgraph Log Aggregation [Profile: elk]
        LS["Logstash"]
        ES["Elasticsearch"]
        KIB["Kibana<br/>:5601"]
    end

    SCR -->|"/metrics (Prometheus format)"| PROM
    AI -->|"/metrics (Prometheus format)"| PROM
    API -->|"/metrics (Prometheus format)"| PROM
    PROM -->|"PromQL data source"| GRAF

    SCR -->|"JSON to stdout"| LOG_SCR
    AI -->|"JSON to stdout"| LOG_AI
    API -->|"JSON to stdout"| LOG_API

    LOG_SCR -->|"Docker log driver"| LS
    LOG_AI -->|"Docker log driver"| LS
    LOG_API -->|"Docker log driver"| LS

    LS -->|"Parse + index"| ES
    ES -->|"Query + visualize"| KIB

    style PROM fill:#e8f5e9,stroke:#388e3c
    style GRAF fill:#e8f5e9,stroke:#388e3c
    style LS fill:#fff3e0,stroke:#f57c00
    style ES fill:#fff3e0,stroke:#f57c00
    style KIB fill:#fff3e0,stroke:#f57c00
```

### Logs

All services emit structured JSON logs to stdout via `structlog`. Every log line contains:

```json
{
  "service": "ai-processor",
  "correlation_id": "a1b2c3d4e5f67890",
  "source": "the_hacker_news",
  "stage": "classify",
  "level": "info",
  "event": "pipeline_step_done",
  "category": "ransomware",
  "severity_score": 8,
  "latency_ms": 1243,
  "timestamp": "2025-06-15T14:32:01.123456Z"
}
```

**Key fields:**

| Field | Description |
|---|---|
| `service` | Bound globally at startup: `api`, `scraper`, `ai-processor` |
| `correlation_id` | Bound per-item via `bind_correlation()`, cleared via `unbind_correlation()` |
| `source` | Intelligence source name (e.g., `the_hacker_news`) |
| `stage` | Processing stage: `fetch`, `publish`, `process`, `classify`, `store`, `done`, `error`, `dlq` |

In `dev` profile, `LOG_FORMAT=console` switches to colored human-readable output.

### Metrics

Prometheus counters, histograms, and gauges are defined in `soc_shared/metrics.py` and exposed on each service's `/metrics` endpoint.

**Scraper metrics:**

| Metric | Type | Labels |
|---|---|---|
| `soc_scraper_items_fetched_total` | Counter | `source` |
| `soc_scraper_items_published_total` | Counter | `source` |
| `soc_scraper_errors_total` | Counter | `source`, `error_type` |
| `soc_scraper_fetch_duration_seconds` | Histogram | `source` |

**AI Processor metrics:**

| Metric | Type | Labels |
|---|---|---|
| `soc_processor_items_processed_total` | Counter | `category` |
| `soc_processor_items_failed_total` | Counter | `error_type` |
| `soc_processor_items_dead_lettered_total` | Counter | -- |
| `soc_processor_pipeline_duration_seconds` | Histogram | -- |
| `soc_processor_retries_total` | Counter | -- |
| `soc_queue_depth_ingest` | Gauge | -- |
| `soc_queue_depth_dead_letter` | Gauge | -- |

**API metrics:**

| Metric | Type | Labels |
|---|---|---|
| `soc_api_requests_total` | Counter | `method`, `endpoint`, `status` |
| `soc_api_request_duration_seconds` | Histogram | `method`, `endpoint` |

Prometheus scrapes all three services; Grafana dashboards are provisioned from `infra/grafana/`.

---

## Deployment Profiles

The `docker-compose.yml` uses Docker Compose profiles to control which optional stacks are started. The `Makefile` provides convenience targets.

| Profile | Make Target | Services | Use Case |
|---|---|---|---|
| **dev** | `make up-dev` | postgres, redis, api, scraper, ai-processor | Local development. Console logs, no monitoring overhead. |
| **lab** | `make up-lab` | Core + Prometheus + Grafana + ELK | Full observability for testing and experimentation. |
| **prod-min** | `make up-prod-min` | Core + Prometheus + Grafana | Production with metrics. No ELK (saves memory). |
| **prod-full** | `make up-prod-full` | Core + Prometheus + Grafana + ELK | Production with full observability. |

### Port Map

| Service | Port | Profile |
|---|---|---|
| PostgreSQL | 5432 | always |
| Redis | 6379 | always |
| API (FastAPI) | 8000 | always |
| Scraper metrics | 9101 | always |
| AI Processor metrics | 9102 | always |
| Prometheus | 9090 | monitoring |
| Grafana | 3001 | monitoring |
| Elasticsearch | 9200 | elk |
| Kibana | 5601 | elk |

---

## Security Model

| Layer | Mechanism | Configuration |
|---|---|---|
| **Authentication** | API key via `X-API-Key` header | `API_KEY` env var. Empty = disabled (dev mode). |
| **Authorization** | Route-level dependency injection | `require_api_key` applied to `/api/stats/*` router group. |
| **Rate limiting** | Token bucket per IP via `slowapi` | `RATE_LIMIT` (default `60/minute`), `RATE_LIMIT_AUTH` (default `10/minute`). |
| **CORS** | Configurable origin allowlist | `CORS_ORIGINS` env var (default: `localhost:5173,localhost:3000`). |
| **Security headers** | Custom middleware on all responses | `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `X-XSS-Protection`, `Referrer-Policy`, `Permissions-Policy`, `Strict-Transport-Security` (non-debug). |
| **Database credentials** | Environment variables | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` via `.env`. |
| **Secrets management** | `.env` file (not committed) | API keys, database passwords, LLM provider keys. |
| **API documentation** | Conditionally disabled | Swagger UI and ReDoc only available when `API_DEBUG=true`. |

# SOC-SIEM-AI — Project Conventions

## Overview
Cybersecurity intelligence platform: scraping → AI analysis → REST API → React dashboard.
Monorepo with 4 services: api, scraper, ai-processor, frontend.

## Architecture
- **services/api/**: FastAPI backend (async SQLAlchemy, Alembic migrations, Prometheus metrics)
- **services/scraper/**: Scheduled scraping service (APScheduler, httpx, feedparser)
- **services/ai-processor/**: AI analysis worker (Redis queue consumer, LiteLLM, retry/DLQ)
- **services/frontend/**: React + TypeScript + Vite + TailwindCSS + shadcn/ui (scaffold only)
- **shared/soc_shared/**: Shared Python package (schemas, constants, logging, metrics, redis)
- **infra/**: Prometheus, Grafana, ELK configs

## Tech Stack
- Python 3.12, FastAPI, SQLAlchemy 2.0 (async), Alembic
- PostgreSQL 16, Redis 7
- LiteLLM (AI provider abstraction: OpenAI/Anthropic/Ollama)
- prometheus-client, structlog (JSON), slowapi (rate limiting)
- Docker Compose with profiles (dev/monitoring/elk)

## Code Style
- Python: PEP 8, type hints everywhere, async/await preferred
- TypeScript: strict mode, functional components, named exports
- All services use pydantic-settings for configuration
- Structured JSON logging via `soc_shared.logging.setup_logging()`

## Correlation ID
Every intelligence item gets a stable `correlation_id = sha256(source_name + url)[:16]`.
This ID propagates through: scraper logs → Redis message → AI processor logs → DB row → API response.
Use `bind_correlation(id)` / `unbind_correlation()` from `soc_shared.logging`.

## Data Flow
```
Scrapers → Normalizer → Redis (soc:queue:ingest) → AI Processor → PostgreSQL → FastAPI → React
                                                          ↓ (on failure after 3 retries)
                                                   Redis (soc:queue:dead_letter)
```

## Redis Queues
- `soc:queue:ingest` — items waiting for AI processing
- `soc:queue:dead_letter` — permanently failed items (inspect with `make dlq-inspect`)
- `soc:intel:processed` — SET of url_hash values for deduplication

## Pipeline Robustness
- Retry: 3 attempts with exponential backoff (5s, 10s, 20s)
- Dead letter: after max retries, item + error reason goes to DLQ
- Idempotency: all DB writes use `ON CONFLICT ... DO UPDATE`
- Metrics: Prometheus counters/histograms on every stage

## Security
- API key auth: set `API_KEY` env var to protect `/api/stats` endpoints
- Rate limiting: `RATE_LIMIT=60/minute` per IP (configurable)
- Security headers: nosniff, DENY frame, HSTS (prod), referrer-policy
- CORS: configurable via `CORS_ORIGINS` env var
- Swagger docs disabled when `API_DEBUG=false`

## Profiles (docker compose)
```bash
make up-dev        # Core services only, console logs
make up-lab        # Core + Prometheus + Grafana + ELK
make up-prod-min   # Core + Prometheus + Grafana (no ELK, saves RAM)
make up-prod-full  # Everything
```

## Key Commands
```bash
make up-build      # Build and start (dev)
make migrate       # Run Alembic migrations
make logs          # Tail all logs
make status        # Service status + queue depths
make queue-status  # Redis queue health
make dlq-inspect   # View dead letter queue
make test          # Run all tests
make clean         # Stop everything + remove volumes
```

## Database
- Migrations managed by Alembic in `services/api/alembic/`
- Always create a new migration for schema changes: `make migration msg="description"`
- Never edit existing migration files
- All writes are idempotent (ON CONFLICT)

## Adding a New Scraper
1. Create a new file in `services/scraper/app/sources/`
2. Inherit from `BaseScraper` (or `RSSGenericScraper` for RSS feeds)
3. For RSS: just set `_name` and `_url` class attributes
4. Register in `services/scraper/app/scheduler.py` SCRAPERS list

## Log Format
All services emit structured JSON logs with these fields:
```json
{"service": "api", "correlation_id": "a1b2c3d4e5f6g7h8", "source": "the_hacker_news", "stage": "process", "level": "info", "msg": "item_processed", "latency_ms": 1234, "timestamp": "2025-01-01T00:00:00Z"}
```

## Metrics Endpoints
- API: `http://localhost:8000/metrics`
- Scraper: `http://scraper:9101/metrics` (internal)
- AI Processor: `http://ai-processor:9102/metrics` (internal)
- Prometheus scrapes all three at 15s intervals

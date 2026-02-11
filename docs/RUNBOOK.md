# SOC-SIEM-AI Operational Runbook

Troubleshooting and operations guide for the SOC-SIEM-AI cybersecurity intelligence platform.

**Architecture recap:** Scrapers fetch from RSS feeds on a schedule (default 30 min) and push
normalized items into a Redis ingest queue. The AI processor polls that queue (every 5 s),
runs each item through a three-step LLM pipeline (summarize, classify, extract entities),
and writes results to PostgreSQL. The FastAPI service exposes the data via REST.

```
Scrapers --> Normalizer --> Redis (soc:queue:ingest) --> AI Processor --> PostgreSQL --> FastAPI --> React
```

---

## Startup

### Prerequisites

| Requirement | Minimum version |
|---|---|
| Docker | 24+ |
| Docker Compose (v2 plugin) | 2.20+ |
| `.env` file | Copy from `.env.example` |

### Profile options

| Command | What it starts | When to use |
|---|---|---|
| `make up-dev` | Core services only (api, scraper, ai-processor, postgres, redis). Logs in **console** format. | Day-to-day development |
| `make up-lab` | Core + monitoring (Prometheus, Grafana) + ELK (Elasticsearch, Logstash, Kibana) | Full-stack testing with observability |
| `make up-prod-min` | Core + monitoring (no ELK) | Production on limited RAM |
| `make up-prod-full` | Core + monitoring + ELK | Production with full log aggregation |

### First-time setup

```bash
cp .env.example .env          # Edit .env: set API keys, passwords, etc.
make up-build                  # Build images and start all core services
make migrate                   # Run Alembic migrations to create the DB schema
```

### Verifying everything is running

```bash
# 1. Check all containers are healthy
make status

# 2. Hit the health endpoint (checks Postgres + Redis connectivity)
curl localhost:8000/api/health
# Expected: {"status":"ok","database":"connected","redis":"connected"}

# 3. Watch logs for the first scrape cycle (runs immediately on startup)
make logs-scraper
# Look for: "scrape_cycle_completed"

# 4. Check that items reached the queue
make queue-status
```

---

## Database Management

### Run pending migrations

```bash
make migrate
# Executes: docker compose exec api alembic upgrade head
```

### Create a new migration

```bash
make migration msg="add foo column"
# Executes: docker compose exec api alembic revision --autogenerate -m "add foo column"
```

After creating a migration, always review the generated file in `services/api/alembic/versions/`
before running `make migrate`. Alembic autogenerate is not perfect -- verify it detected the
change correctly.

### Connect to the database directly

```bash
docker compose exec postgres psql -U soc soc_siem
```

Useful queries once connected:

```sql
-- Count articles by source
SELECT s.name, COUNT(*) FROM articles a JOIN sources s ON a.source_id = s.id GROUP BY s.name;

-- Recent articles with AI analysis
SELECT a.title, ai.category, ai.severity_score, ai.processed_at
FROM articles a JOIN ai_analyses ai ON ai.article_id = a.id
ORDER BY ai.processed_at DESC LIMIT 10;

-- Find an article by correlation_id
SELECT * FROM articles WHERE correlation_id = 'abc123def456';
```

---

## "No data ingested" Checklist

Symptoms: the API returns zero articles, the queue is empty, the database is empty.

- [ ] **Check scraper logs** -- look for errors or "scraper_failed" entries:
  ```bash
  make logs-scraper
  ```
- [ ] **Verify RSS feeds are accessible** -- the scraper containers need outbound internet.
  Check for DNS resolution failures, proxy/firewall rules, or SSL errors in the logs.
  You can test from inside the container:
  ```bash
  docker compose exec scraper python -c "import httpx; print(httpx.get('https://feeds.feedburner.com/TheHackersNews').status_code)"
  ```
- [ ] **Check the Redis queue** -- if items were fetched but not yet processed:
  ```bash
  make queue-status
  ```
  This shows the ingest queue length, dead letter queue length, and processed set size.
- [ ] **Check if the dedup set is blocking everything** -- the scraper skips any URL whose
  hash is already in the `soc:intel:processed` set. If a previous run already ingested
  everything, the set is working as intended. But if you need to re-ingest:
  ```bash
  # Check how many URLs are in the dedup set
  docker compose exec redis redis-cli scard soc:intel:processed

  # To reset dedup and allow re-ingestion of all items
  docker compose exec redis redis-cli del soc:intel:processed
  ```
- [ ] **Check the scrape interval** -- by default the scraper runs every 30 minutes
  (`SCRAPE_INTERVAL_MINUTES` in `.env`). It also runs once immediately on startup.
  If you just started the services, give it a few seconds for the first cycle to complete.

---

## "Queue stuck" Checklist

Symptoms: `make queue-status` shows a growing ingest queue but articles are not appearing
in the database.

- [ ] **Check queue depth** -- confirm items are accumulating:
  ```bash
  make queue-status
  ```
- [ ] **Check ai-processor logs** -- the processor polls every 5 seconds. Look for errors:
  ```bash
  make logs-ai
  ```
- [ ] **Verify LLM API key is set and valid** -- the AI processor needs a working LLM
  provider. Check your `.env`:
  ```
  LLM_PROVIDER=openai
  LLM_MODEL=gpt-4o-mini
  OPENAI_API_KEY=sk-...
  ```
  If the key is missing or invalid, every item will fail and eventually land in the DLQ.
- [ ] **Check the dead letter queue** -- items that fail 3 times are moved here:
  ```bash
  make dlq-inspect
  ```
  This shows the last 5 dead-lettered items including their `last_error` field.
- [ ] **Manually drain the DLQ** -- if items are stuck and you want to clear them:
  ```bash
  docker compose exec redis redis-cli del soc:queue:dead_letter
  ```
- [ ] **Check if the processor container is running at all**:
  ```bash
  docker compose ps ai-processor
  ```
  If it keeps restarting, check logs for import errors or missing dependencies.

---

## "AI failing" Checklist

Symptoms: items reach the AI processor but fail with LLM-related errors. Look for
`process_item_failed`, `AuthenticationError`, `RateLimitError`, or `APIConnectionError`
in the logs.

- [ ] **Check provider config in `.env`**:
  ```
  LLM_PROVIDER=openai        # Supported: openai, anthropic, ollama
  LLM_MODEL=gpt-4o-mini
  ```
- [ ] **Check the API key is set and valid**:
  ```
  OPENAI_API_KEY=sk-...      # For openai provider
  ANTHROPIC_API_KEY=sk-ant-... # For anthropic provider
  ```
  A common mistake is leaving the placeholder value `sk-your-key-here` from `.env.example`.
- [ ] **Check ai-processor logs for specific errors**:
  ```bash
  make logs-ai
  ```
  Common errors:
  - `AuthenticationError` -- invalid or expired API key
  - `RateLimitError` -- you have hit the provider's rate limit; back off or upgrade your plan
  - `APIConnectionError` -- network issue reaching the LLM provider
  - `InvalidRequestError` -- model name is wrong or content exceeds token limit
- [ ] **Try with Ollama locally** -- if you cannot use a cloud provider, run a local model:
  ```bash
  # In .env:
  LLM_PROVIDER=ollama
  LLM_MODEL=llama3.2
  OLLAMA_BASE_URL=http://ollama:11434
  ```
  You will need an Ollama service running (add it to `docker-compose.yml` or run it on the host).
- [ ] **Inspect DLQ for error messages** -- the `last_error` field on dead-lettered items
  contains the exception that caused the final failure:
  ```bash
  make dlq-inspect
  ```

---

## "DB issues" Checklist

Symptoms: API returns 500 errors, health endpoint shows `"database": "error: ..."`,
or the ai-processor cannot store results.

- [ ] **Check Postgres is running**:
  ```bash
  docker compose ps postgres
  ```
  The status should show `(healthy)`. If it is restarting, check logs:
  ```bash
  docker compose logs postgres
  ```
- [ ] **Check connection from inside the network**:
  ```bash
  docker compose exec postgres pg_isready -U soc
  # Expected: "accepting connections"
  ```
- [ ] **Check migrations are up to date** -- if tables are missing, the API and processor
  will fail:
  ```bash
  make migrate
  ```
- [ ] **Check disk space on the pgdata volume** -- Postgres will refuse writes if the
  volume is full:
  ```bash
  docker system df -v | grep pgdata
  ```
  If the volume is large, check inside the container:
  ```bash
  docker compose exec postgres df -h /var/lib/postgresql/data
  ```
- [ ] **Check for connection pool exhaustion** -- the ai-processor uses a pool of 5
  connections (max 10 overflow). If you see "too many connections" errors, check whether
  multiple processor instances are running or if connections are leaking.

---

## Useful Commands

Quick reference for the most common operations.

| What | Command |
|---|---|
| Start (dev) | `make up-dev` |
| Start (rebuild) | `make up-build` |
| Stop everything | `make down` |
| Full status | `make status` |
| All logs (follow) | `make logs` |
| API logs | `make logs-api` |
| Scraper logs | `make logs-scraper` |
| AI processor logs | `make logs-ai` |
| Queue health | `make queue-status` |
| Inspect DLQ | `make dlq-inspect` |
| Run migrations | `make migrate` |
| Run tests | `make test` |
| API health | `curl localhost:8000/api/health` |
| Prometheus metrics (API) | `curl localhost:8000/metrics` |
| Scraper metrics | `curl localhost:9101/metrics` |
| AI processor metrics | `curl localhost:9102/metrics` |
| Connect to Postgres | `docker compose exec postgres psql -U soc soc_siem` |
| Connect to Redis CLI | `docker compose exec redis redis-cli` |
| Nuke everything (volumes too) | `make clean` |

---

## Debugging with correlation_id

Every intelligence item gets a deterministic `correlation_id` computed as the first 16
characters of `sha256(source_name + ":" + url)`. This ID is generated when the scraper
creates the `IntelItem` and is carried through every stage of the pipeline:

```
scraper (publish) --> Redis queue --> ai-processor (process) --> PostgreSQL (articles.correlation_id)
```

Every structured log line from the scraper and ai-processor includes the `correlation_id`
field when processing that item. This makes it possible to trace a single item through
the entire system.

### Step-by-step trace

**1. Find the correlation_id.** If you know the article URL, compute it yourself:

```python
import hashlib
url = "https://thehackernews.com/2025/01/some-article.html"
source = "the_hacker_news"
cid = hashlib.sha256(f"{source}:{url}".encode()).hexdigest()[:16]
print(cid)
```

Or look it up in the database:

```sql
SELECT correlation_id, title FROM articles WHERE url LIKE '%some-article%';
```

**2. Trace through scraper logs.** Search for the correlation_id in the scraper output.
You should see `item_published` (or `item_duplicate_skipped` if it was a dedup hit):

```bash
docker compose logs scraper 2>&1 | grep "abc123def456"
```

Expected log events at this stage:
- `item_published` -- the item was pushed to the ingest queue
- `item_duplicate_skipped` -- the item was already in the processed set and was skipped

**3. Trace through ai-processor logs.** Search for the same correlation_id:

```bash
docker compose logs ai-processor 2>&1 | grep "abc123def456"
```

Expected log events at this stage (in order):
- `pipeline_starting` -- the AI pipeline picked up the item
- `pipeline_step_done` (step=summarize) -- summarization completed
- `pipeline_step_done` (step=classify) -- classification completed
- `pipeline_step_done` (step=extract_entities) -- entity extraction completed
- `pipeline_completed` -- full pipeline finished
- `result_stored` -- article + AI analysis written to PostgreSQL
- `item_processed` -- confirms success with category, severity_score, and latency

If processing failed, you will see instead:
- `process_item_failed` -- with the error type
- `item_requeued` -- if retrying (attempt < 3, with backoff delay)
- `item_dead_lettered` -- if all 3 attempts exhausted

**4. Verify in the database.**

```sql
SELECT a.title, a.correlation_id, ai.summary, ai.category, ai.severity_score
FROM articles a
JOIN ai_analyses ai ON ai.article_id = a.id
WHERE a.correlation_id = 'abc123def456';
```

**5. Check the API response.** If the API exposes search or article detail endpoints, the
`correlation_id` can be used to locate the item in the frontend as well.

### Quick one-liner

To get a full trace of a single item across all services:

```bash
CID="abc123def456" && docker compose logs 2>&1 | grep "$CID"
```

This searches across all service logs at once and gives you a chronological view of
every stage the item passed through.

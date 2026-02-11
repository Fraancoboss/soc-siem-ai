.PHONY: up down build logs test migrate migration seed clean \
       up-dev up-lab up-prod-min up-prod-full \
       status queue-status dlq-inspect

# ═══════════════════════════════════════════
#  PROFILES
#  dev       = core services only (no monitoring)
#  lab       = core + monitoring + ELK (full)
#  prod-min  = core + monitoring (no ELK, saves RAM)
#  prod-full = core + monitoring + ELK
# ═══════════════════════════════════════════
up-dev:
	LOG_FORMAT=console docker compose up -d

up-lab:
	docker compose --profile monitoring --profile elk up -d

up-prod-min:
	docker compose --profile monitoring up -d

up-prod-full:
	docker compose --profile monitoring --profile elk up -d

# Aliases
up: up-dev
up-build:
	LOG_FORMAT=console docker compose up -d --build

down:
	docker compose --profile monitoring --profile elk down

build:
	docker compose build

# ═══════════════════════════════════════════
#  LOGS
# ═══════════════════════════════════════════
logs:
	docker compose logs -f

logs-api:
	docker compose logs -f api

logs-scraper:
	docker compose logs -f scraper

logs-ai:
	docker compose logs -f ai-processor

# ═══════════════════════════════════════════
#  DATABASE
# ═══════════════════════════════════════════
migrate:
	docker compose exec api alembic upgrade head

migration:
	docker compose exec api alembic revision --autogenerate -m "$(msg)"

seed:
	docker compose exec api python -m app.seed

# ═══════════════════════════════════════════
#  TESTING
# ═══════════════════════════════════════════
test:
	docker compose exec api pytest -v
	docker compose exec scraper pytest -v
	docker compose exec ai-processor pytest -v

test-api:
	docker compose exec api pytest -v

test-scraper:
	docker compose exec scraper pytest -v

# ═══════════════════════════════════════════
#  OBSERVABILITY
# ═══════════════════════════════════════════
status:
	@echo "── Services ──"
	@docker compose ps --format "table {{.Name}}\t{{.Status}}\t{{.Ports}}"
	@echo ""
	@echo "── Queue depths ──"
	@docker compose exec redis redis-cli llen soc:queue:ingest 2>/dev/null || echo "  ingest: (redis not running)"
	@docker compose exec redis redis-cli llen soc:queue:dead_letter 2>/dev/null || echo "  dlq: (redis not running)"

queue-status:
	@echo "Ingest queue:"
	@docker compose exec redis redis-cli llen soc:queue:ingest
	@echo "Dead letter queue:"
	@docker compose exec redis redis-cli llen soc:queue:dead_letter
	@echo "Processed set size:"
	@docker compose exec redis redis-cli scard soc:intel:processed

dlq-inspect:
	@echo "Last 5 dead-lettered items:"
	@docker compose exec redis redis-cli lrange soc:queue:dead_letter 0 4

# ═══════════════════════════════════════════
#  CLEANUP
# ═══════════════════════════════════════════
clean:
	docker compose --profile monitoring --profile elk down -v
	find . -type d -name __pycache__ -exec rm -rf {} + 2>/dev/null || true
	find . -type d -name .pytest_cache -exec rm -rf {} + 2>/dev/null || true

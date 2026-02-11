# SOC-SIEM-AI

SOC-SIEM-AI is a cybersecurity intelligence platform that ingests external threat data, enriches it with AI analysis, and presents actionable dashboards and analyst workflows for blue-team decision making.

## Key Features

- Personalized threat feed and filtering by profile context.
- SOC dashboards for threat posture, MITRE activity, AI benchmarks, and supply-chain trends.
- AI-assisted article and note chat workflows.
- Analyst Notes workspace with markdown-based investigation tracking.
- Plan-based access controls (free, premium, pro).

## Architecture Overview

The repository is organized as a multi-service system:

- `services/api`: FastAPI backend (auth, articles, dashboard, alerts, notes, billing).
- `services/scraper`: threat-data ingestion workers.
- `services/ai-processor`: AI enrichment and model-driven processing.
- `services/frontend`: React + TypeScript UI.
- `infra`: observability and platform configuration (Prometheus, Grafana, ELK, etc.).
- `shared`: shared utilities and common runtime helpers.

## Tech Stack

- Backend: Python 3.12, FastAPI, SQLAlchemy 2.0 async, Alembic, PostgreSQL 16, Redis.
- Frontend: React 18, TypeScript (strict), Vite 5, TailwindCSS 3, Recharts 2.
- Containers: Docker Compose.

## Quick Start (Docker)

1. Create local environment variables:
   - `cp .env.example .env`
   - Update values for your local environment.
2. Start core services:
   - `docker compose up -d --build`
3. Apply database migrations:
   - `docker compose exec -T api alembic upgrade head`
4. Access services:
   - API: `http://localhost:8000/api`
   - Frontend (if running separately): `services/frontend`

## Security Note

- Do not commit `.env` or any real credentials.
- Keep API keys, tokens, passwords, and secrets in local environment variables or your secret manager.
- This repository is configured to ignore environment and build artifacts by default.

## License

This project is licensed under the GNU Affero General Public License v3.0 (AGPL-3.0). See `LICENSE` for full text.

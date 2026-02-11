# Security Guide

This document covers the security model of the SOC-SIEM-AI platform. It is
intended for anyone deploying or contributing to the project.

---

## Secrets Management

| Secret | Location | Notes |
|---|---|---|
| `POSTGRES_PASSWORD` | `.env` | **Must** be changed from the default `changeme` |
| `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` | `.env` | Provider API key for AI analysis |
| `API_KEY` | `.env` | Protects `/api/stats` endpoints |
| `GRAFANA_PASSWORD` | `.env` | Grafana admin password |

### Rules

1. **`.env` is gitignored -- never commit it.** The repository ships an
   `.env.example` template with placeholder values. Copy it and fill in real
   credentials:

   ```bash
   cp .env.example .env
   # Edit .env with a text editor -- set real passwords and keys
   ```

2. **Production secrets delivery.** Plain `.env` files on disk are acceptable
   for single-server setups, but stronger options exist:
   - **Docker secrets** (Swarm mode) -- mount secrets as files inside containers.
   - **systemd `EnvironmentFile`** -- restrict file permissions to `0600`.
   - **Vault / cloud KMS** -- HashiCorp Vault, AWS Secrets Manager, etc.

3. **Rotate API keys regularly.** If an AI provider key is compromised, revoke
   it at the provider dashboard and issue a new one.

4. **Never reuse the default `POSTGRES_PASSWORD=changeme`.** Generate a random
   password:

   ```bash
   openssl rand -base64 24
   ```

---

## API Security

### Rate Limiting

The API uses [slowapi](https://github.com/laurentS/slowapi) to enforce
per-IP rate limits.

| Variable | Default | Description |
|---|---|---|
| `RATE_LIMIT` | `60/minute` | Global per-IP limit |
| `RATE_LIMIT_AUTH` | `10/minute` | Stricter limit for auth-related endpoints |

Exceeding the limit returns `429 Too Many Requests` with a `Retry-After`
header.

### API Key Authentication

Protected endpoints (currently everything under `/api/stats`) require a valid
`X-API-Key` header when `API_KEY` is set in the environment.

- **Development (default):** `API_KEY` is empty, so authentication is
  disabled.
- **Production:** Set `API_KEY` to a strong random value. Requests without a
  matching header receive `403 Forbidden`.

```bash
# Example
API_KEY=$(openssl rand -hex 32)
```

### Security Headers

The `SecurityHeadersMiddleware` in `services/api/app/main.py` adds the
following headers to every response:

| Header | Value |
|---|---|
| `X-Content-Type-Options` | `nosniff` |
| `X-Frame-Options` | `DENY` |
| `X-XSS-Protection` | `1; mode=block` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` (production only, when `API_DEBUG=false`) |

### CORS

Cross-Origin Resource Sharing is configured via the `CORS_ORIGINS` environment
variable (comma-separated list of allowed origins).

```env
# Default -- allows local development frontends only
CORS_ORIGINS=http://localhost:5173,http://localhost:3000
```

In production, restrict this to your actual domain(s):

```env
CORS_ORIGINS=https://siem.example.com
```

### Swagger / OpenAPI Docs

The interactive docs (`/api/docs`, `/api/redoc`) are **only served when
`API_DEBUG=true`**. In production (`API_DEBUG=false`) both endpoints return
404, preventing information disclosure.

---

## Network Security

### Do Not Expose Infrastructure Ports in Production

The default `docker-compose.yml` maps database and cache ports to the host for
developer convenience. In production, **remove or comment out** these port
mappings so that only the API port (`8000`) is reachable from outside the
Docker network:

```yaml
# REMOVE these in production:
ports:
  - "5432:5432"   # PostgreSQL
  - "6379:6379"   # Redis
  - "9090:9090"   # Prometheus
  - "9200:9200"   # Elasticsearch
  - "5601:5601"   # Kibana
```

Services communicate over the internal Docker network and do not need host port
bindings.

### Reverse Proxy with TLS

Never expose the FastAPI application directly to the internet. Place a reverse
proxy (nginx, Caddy, Traefik) in front of it:

- Terminates TLS (HTTPS).
- Forwards requests to `http://api:8000` over the internal Docker network.
- An example nginx configuration placeholder exists at `infra/nginx/`.
- Use **Let's Encrypt / Certbot** for free, automated TLS certificates.

### Firewall

On a Linux server, restrict inbound traffic to only the ports you need:

```bash
ufw default deny incoming
ufw default allow outgoing
ufw allow ssh
ufw allow 80/tcp     # HTTP  (redirect to HTTPS)
ufw allow 443/tcp    # HTTPS
ufw enable
```

---

## OWASP API Security Top 10 Considerations

The following is a summary of how this platform addresses (or should address)
each item from the [OWASP API Security Top 10 (2023)](https://owasp.org/API-Security/).

### API1:2023 -- Broken Object Level Authorization

- Article and source endpoints use database-level IDs. Public read endpoints
  do not expose sensitive data. The `/api/stats` route group is gated behind
  `require_api_key`.
- **Recommendation:** If user-scoped data is added in the future, implement
  ownership checks on every query.

### API2:2023 -- Broken Authentication

- API key authentication (`X-API-Key` header) protects sensitive endpoints.
- In development mode the key is intentionally disabled for ease of use.
- **Recommendation:** Never deploy to production with `API_KEY` empty. Consider
  token-based auth (JWT/OAuth2) if multi-user support is added.

### API3:2023 -- Broken Object Property Level Authorization

- Pydantic response schemas (`schemas/`) strictly define which fields are
  returned, preventing accidental exposure of internal columns.
- **Recommendation:** Review response models when adding new fields to database
  models.

### API4:2023 -- Unrestricted Resource Consumption

- Rate limiting is enforced globally (`60/minute` per IP by default) and can be
  tuned via `RATE_LIMIT`.
- Pagination is available on list endpoints via `limit`/`offset` query params.
- **Recommendation:** Set resource limits (`mem_limit`, `cpus`) on Docker
  containers in production.

### API5:2023 -- Broken Function Level Authorization

- Admin-level functionality (stats, metrics) is separated into its own router
  with `require_api_key` applied as a router-level dependency.
- **Recommendation:** Audit new routers to ensure they include appropriate
  authorization dependencies.

### API6:2023 -- Unrestricted Access to Sensitive Business Flows

- The scraper and AI processor are internal services with no public HTTP
  endpoints. They communicate through Redis queues only.
- **Recommendation:** If webhooks or write APIs are added, protect them with
  authentication and rate limiting.

### API7:2023 -- Server-Side Request Forgery (SSRF)

- The scraper fetches URLs from a curated list of known threat-intelligence
  sources stored in the database, not from arbitrary user input.
- **Recommendation:** If user-supplied URLs are ever accepted, validate them
  against an allowlist and block private/internal IP ranges.

### API8:2023 -- Security Misconfiguration

- Swagger docs are disabled in production (`API_DEBUG=false`).
- Security headers are applied via middleware.
- CORS is restricted to explicitly configured origins.
- **Recommendation:** Regularly audit environment variables and Docker Compose
  port mappings before each deployment.

### API9:2023 -- Improper Inventory Management

- The project uses a monorepo with a single `docker-compose.yml`, making it
  easy to track all services and exposed ports.
- **Recommendation:** Maintain a list of all external endpoints and review it
  when services are added or removed.

### API10:2023 -- Unsafe Consumption of APIs

- The AI processor sends data to third-party LLM providers (OpenAI, Anthropic,
  Ollama). Responses are parsed through Pydantic models before being stored.
- **Recommendation:** Validate and sanitize all LLM output before rendering it
  in the frontend. Set timeouts on all outbound HTTP calls.

---

## Reporting a Vulnerability

If you discover a security issue, please do **not** open a public GitHub issue.
Instead, contact the maintainer directly so the issue can be addressed before
disclosure.

# Deployment Guide

This document walks through deploying SOC-SIEM-AI on a Linux server using
Docker Compose. No specific cloud provider is assumed -- any VPS or bare-metal
server will work.

---

## Prerequisites

| Requirement | Minimum | Recommended |
|---|---|---|
| RAM | 2 GB (core + monitoring) | 4 GB (full stack with ELK) |
| CPU | 1 vCPU | 2 vCPUs |
| Disk | 20 GB | 40 GB+ (Elasticsearch indices grow over time) |
| Docker | 24.0+ | Latest stable |
| Docker Compose | v2 (bundled with Docker) | Latest stable |
| Domain name | Optional | Recommended (required for TLS via Let's Encrypt) |

Install Docker if not already present:

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
# Log out and back in for the group change to take effect
```

---

## Step-by-Step Deployment

### 1. Clone the Repository

```bash
git clone <repo-url> soc-siem-ai
cd soc-siem-ai
```

### 2. Create the Environment File

```bash
cp .env.example .env
```

Open `.env` in an editor and set **at minimum** the following values:

```env
# Generate a strong database password
POSTGRES_PASSWORD=<random-password>

# AI provider key (at least one is required)
OPENAI_API_KEY=sk-...
# or
# ANTHROPIC_API_KEY=sk-ant-...

# Protect stats endpoints
API_KEY=<random-hex-string>

# Disable debug mode
API_DEBUG=false

# Grafana password
GRAFANA_PASSWORD=<random-password>

# Restrict CORS to your domain
CORS_ORIGINS=https://siem.example.com
```

Generate random values with:

```bash
openssl rand -base64 24   # passwords
openssl rand -hex 32      # API keys
```

### 3. Choose a Deployment Profile

The project offers four Docker Compose profiles with different resource
footprints:

| Make target | Services | Approx. RAM |
|---|---|---|
| `make up-dev` | Core only (API, scraper, AI processor, Postgres, Redis) | ~500 MB |
| `make up-prod-min` | Core + Prometheus + Grafana | ~1 GB |
| `make up-prod-full` | Core + Prometheus + Grafana + ELK stack | ~3--4 GB |
| `make up-lab` | Same as prod-full (intended for local experimentation) | ~3--4 GB |

For most production deployments, start with `prod-min` and add ELK later if
needed:

```bash
make up-prod-min
```

### 4. Run Database Migrations

```bash
make migrate
```

This executes `alembic upgrade head` inside the API container, creating all
required tables.

### 5. Verify the Deployment

```bash
curl http://localhost:8000/api/health
```

A healthy response looks like:

```json
{
  "status": "ok",
  "database": "connected",
  "redis": "connected"
}
```

If either dependency shows `"error"`, check the logs:

```bash
make logs-api
```

---

## Reverse Proxy and TLS

**Never expose the API directly to the internet without TLS.** Place a reverse
proxy in front of the application.

### nginx Example

An `infra/nginx/` directory is provided for configuration files. A minimal
configuration:

```nginx
server {
    listen 80;
    server_name siem.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name siem.example.com;

    ssl_certificate     /etc/letsencrypt/live/siem.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/siem.example.com/privkey.pem;

    # Security headers (supplement the ones FastAPI already sets)
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-Frame-Options "DENY" always;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

### TLS with Let's Encrypt

```bash
# Install certbot
sudo apt install certbot python3-certbot-nginx   # Debian/Ubuntu

# Obtain a certificate
sudo certbot --nginx -d siem.example.com

# Auto-renewal is configured automatically; verify with:
sudo certbot renew --dry-run
```

---

## Resource Planning

### Memory Breakdown (approximate)

| Service | RAM |
|---|---|
| PostgreSQL 16 | ~100 MB |
| Redis 7 | ~30 MB |
| API (FastAPI / Uvicorn) | ~80 MB |
| Scraper | ~60 MB |
| AI Processor | ~60 MB |
| Prometheus | ~150 MB |
| Grafana | ~100 MB |
| Elasticsearch | ~512 MB -- 1 GB (set via `ES_JAVA_OPTS`) |
| Logstash | ~300 MB |
| Kibana | ~250 MB |

### Profile Totals

| Profile | Estimated Total |
|---|---|
| `dev` | ~500 MB |
| `prod-min` (core + Prometheus + Grafana) | ~1 GB |
| `prod-full` (core + Prometheus + Grafana + ELK) | ~3--4 GB |

If running on a 2 GB VPS, use `prod-min` and add swap space as a safety net:

```bash
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

---

## Backups

### PostgreSQL

Use `pg_dump` through Docker Compose to create a SQL dump:

```bash
# Create a backup
docker compose exec postgres pg_dump -U soc soc_siem > backup_$(date +%F).sql

# Restore from a backup
docker compose exec -T postgres psql -U soc soc_siem < backup_2026-02-11.sql
```

Automate daily backups with a cron job:

```bash
# /etc/cron.d/soc-siem-backup
0 3 * * * root cd /path/to/soc-siem-ai && docker compose exec -T postgres pg_dump -U soc soc_siem | gzip > /backups/soc_siem_$(date +\%F).sql.gz
```

### Redis

Redis data is persisted to a Docker volume (`redisdata`). Redis 7 uses
RDB snapshots by default. For stronger durability, enable AOF in a custom
`redis.conf`:

```conf
appendonly yes
appendfsync everysec
```

In practice, Redis is used as a queue and deduplication cache in this project.
Losing Redis data is non-critical -- the scraper will re-fetch on its next
cycle.

### Docker Volumes

To back up raw Docker volumes:

```bash
docker run --rm \
  -v soc-siem-ai_pgdata:/data \
  -v /backups:/backup \
  alpine tar czf /backup/pgdata_$(date +%F).tar.gz -C /data .
```

---

## Updating

Pull the latest code, rebuild containers, and run any new migrations:

```bash
cd /path/to/soc-siem-ai
git pull
make up-build
make migrate
```

Check the health endpoint after updating:

```bash
curl http://localhost:8000/api/health
```

Review the logs for any startup errors:

```bash
make logs
```

### Rolling Back

If an update causes problems, check out the previous commit and rebuild:

```bash
git log --oneline -5          # find the previous good commit
git checkout <commit-hash>
make up-build
make migrate
```

---

## Monitoring Access

When running with the `monitoring` profile:

| Service | URL | Default Credentials |
|---|---|---|
| Prometheus | `http://<host>:9090` | None (consider restricting access) |
| Grafana | `http://<host>:3001` | `admin` / value of `GRAFANA_PASSWORD` |

When running with the `elk` profile:

| Service | URL | Notes |
|---|---|---|
| Kibana | `http://<host>:5601` | Elasticsearch security is disabled by default |
| Elasticsearch | `http://<host>:9200` | Direct API access |

In production, these ports should **not** be exposed publicly. Access them
through an SSH tunnel or restrict access via firewall rules:

```bash
# SSH tunnel example
ssh -L 3001:localhost:3001 -L 9090:localhost:9090 user@server
```

---

## Checklist

Use this checklist before going live:

- [ ] `POSTGRES_PASSWORD` changed from default
- [ ] `API_KEY` set to a strong random value
- [ ] `API_DEBUG` set to `false`
- [ ] `CORS_ORIGINS` restricted to your domain(s)
- [ ] `GRAFANA_PASSWORD` changed from default
- [ ] PostgreSQL and Redis ports **not** exposed to the host
- [ ] Reverse proxy with TLS configured
- [ ] Firewall rules in place (SSH, HTTP, HTTPS only)
- [ ] Automated database backups configured
- [ ] Health endpoint responding: `curl https://siem.example.com/api/health`

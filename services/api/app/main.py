import asyncio
import os
from contextlib import asynccontextmanager

import structlog
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint

from app.config import settings
from app.middleware.jwt_auth import JWTAuthMiddleware
from app.database import engine
from app.middleware.metrics import PrometheusMiddleware, metrics_endpoint
from app.routers import (
    alerts,
    articles,
    auth,
    billing,
    chat,
    dashboard,
    health,
    notes,
    profile,
    search,
    sources,
    stats,
)
from app.services.dashboard_ingest import (
    ingest_ai_benchmarks_job,
    ingest_hardware_prices_job,
    ingest_threat_posture_job,
    run_all_dashboard_ingest_jobs,
)
from soc_shared.logging import setup_logging
from soc_shared.redis_client import close_redis

# Configure structured logging before anything else
setup_logging(
    service_name="api",
    log_level=os.getenv("LOG_LEVEL", "INFO"),
    json_output=os.getenv("LOG_FORMAT", "json") == "json",
)

logger = structlog.get_logger()


async def _run_periodic_job(job_name: str, interval_minutes: int, handler) -> None:
    safe_interval = max(5, interval_minutes)
    while True:
        try:
            await handler()
        except Exception:
            logger.exception("periodic_job_failed", job=job_name)
        await asyncio.sleep(safe_interval * 60)


@asynccontextmanager
async def lifespan(app: FastAPI):
    periodic_tasks: list[asyncio.Task] = []
    logger.info("soc_api_starting")
    if settings.dashboard_ingest_enabled:
        logger.info("dashboard_ingest_starting")
        periodic_tasks.append(asyncio.create_task(run_all_dashboard_ingest_jobs()))
        periodic_tasks.append(
            asyncio.create_task(
                _run_periodic_job(
                    "threat_posture_ingest",
                    settings.dashboard_threat_interval_minutes,
                    ingest_threat_posture_job,
                )
            )
        )
        periodic_tasks.append(
            asyncio.create_task(
                _run_periodic_job(
                    "ai_benchmarks_ingest",
                    settings.dashboard_ai_interval_minutes,
                    ingest_ai_benchmarks_job,
                )
            )
        )
        periodic_tasks.append(
            asyncio.create_task(
                _run_periodic_job(
                    "hardware_prices_ingest",
                    settings.dashboard_prices_interval_minutes,
                    ingest_hardware_prices_job,
                )
            )
        )
    yield

    for task in periodic_tasks:
        task.cancel()
    if periodic_tasks:
        await asyncio.gather(*periodic_tasks, return_exceptions=True)

    await engine.dispose()
    await close_redis()
    logger.info("soc_api_stopped")


# ── Rate limiter ──
limiter = Limiter(key_func=get_remote_address, default_limits=[settings.rate_limit])

app = FastAPI(
    title="SOC-SIEM-AI",
    description="Cybersecurity Intelligence Platform API",
    version="0.1.0",
    lifespan=lifespan,
    docs_url="/api/docs" if settings.api_debug else None,
    redoc_url="/api/redoc" if settings.api_debug else None,
)
app.state.limiter = limiter


@app.exception_handler(RateLimitExceeded)
async def rate_limit_handler(request: Request, exc: RateLimitExceeded):
    return JSONResponse(
        status_code=429,
        content={"detail": "Rate limit exceeded. Slow down."},
        headers={"Retry-After": str(exc.detail)},
    )


# ── Security headers middleware ──
class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["X-XSS-Protection"] = "1; mode=block"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        if not settings.api_debug:
            response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
        return response


# Middleware order matters: outermost first
app.add_middleware(JWTAuthMiddleware)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(PrometheusMiddleware)

# CORS — configurable origins
cors_origins = os.getenv(
    "CORS_ORIGINS",
    "http://localhost:5173,http://localhost:3000",
).split(",")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in cors_origins],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["*"],
)

# ── Prometheus metrics endpoint ──
app.add_route("/metrics", metrics_endpoint, methods=["GET"])

# ── API routers ──
app.include_router(health.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(billing.router, prefix="/api")
app.include_router(chat.router, prefix="/api")
app.include_router(articles.router, prefix="/api")
app.include_router(dashboard.router, prefix="/api")
app.include_router(alerts.router, prefix="/api")
app.include_router(notes.router, prefix="/api")
app.include_router(profile.router, prefix="/api")
app.include_router(stats.router, prefix="/api")
app.include_router(sources.router, prefix="/api")
app.include_router(search.router, prefix="/api")

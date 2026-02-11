"""Prometheus metrics middleware for FastAPI.

Tracks request count, latency, and active requests.
Exposes /metrics endpoint for Prometheus scraping.
"""

import time

from fastapi import Request, Response
from prometheus_client import (
    CONTENT_TYPE_LATEST,
    generate_latest,
)
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.routing import Match

from soc_shared.metrics import API_LATENCY, API_REQUESTS


class PrometheusMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next: RequestResponseEndpoint) -> Response:
        # Skip metrics endpoint itself
        if request.url.path == "/metrics":
            return await call_next(request)

        method = request.method
        # Resolve path template (e.g. /api/articles/{id} instead of /api/articles/uuid)
        path = self._get_path_template(request)

        start = time.monotonic()
        response = await call_next(request)
        elapsed = time.monotonic() - start

        status = str(response.status_code)
        API_REQUESTS.labels(method=method, endpoint=path, status=status).inc()
        API_LATENCY.labels(method=method, endpoint=path).observe(elapsed)

        return response

    @staticmethod
    def _get_path_template(request: Request) -> str:
        """Extract the route path template from the request."""
        for route in request.app.routes:
            match, _ = route.matches(request.scope)
            if match == Match.FULL:
                return getattr(route, "path", request.url.path)
        return request.url.path


async def metrics_endpoint(request: Request) -> Response:
    """Prometheus metrics scrape endpoint."""
    return Response(
        content=generate_latest(),
        media_type=CONTENT_TYPE_LATEST,
    )

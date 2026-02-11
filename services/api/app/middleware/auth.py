"""Simple API key authentication for sensitive endpoints.

If API_KEY is set in env, the X-API-Key header must match.
If API_KEY is empty, auth is disabled (dev mode).
"""

from fastapi import Depends, HTTPException, Security
from fastapi.security import APIKeyHeader

from app.config import settings

_api_key_header = APIKeyHeader(name="X-API-Key", auto_error=False)


async def require_api_key(api_key: str | None = Security(_api_key_header)):
    """Dependency: require valid API key for protected endpoints.

    If API_KEY is not configured, all requests pass (dev mode).
    """
    if not settings.api_key:
        return  # Auth disabled — no key configured

    if not api_key or api_key != settings.api_key:
        raise HTTPException(status_code=403, detail="Invalid or missing API key")

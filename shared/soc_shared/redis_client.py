import os

import redis.asyncio as redis

_client: redis.Redis | None = None


async def get_redis() -> redis.Redis:
    """Get or create a shared async Redis client."""
    global _client
    if _client is None:
        url = os.getenv("REDIS_URL", "redis://localhost:6379/0")
        _client = redis.from_url(url, decode_responses=True)
    return _client


async def close_redis() -> None:
    """Close the Redis connection."""
    global _client
    if _client is not None:
        await _client.close()
        _client = None

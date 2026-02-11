from pydantic_settings import BaseSettings

from soc_shared.constants import MAX_RETRY_ATTEMPTS


class Settings(BaseSettings):
    # Database (for writing results)
    database_url: str = "postgresql+asyncpg://soc:changeme@localhost:5432/soc_siem"

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # LLM
    llm_provider: str = "openai"
    llm_model: str = "gpt-4o-mini"
    openai_api_key: str = ""
    anthropic_api_key: str = ""
    ollama_base_url: str = "http://ollama:11434"

    # Worker
    poll_interval_seconds: int = 5
    batch_size: int = 10
    max_retry_attempts: int = MAX_RETRY_ATTEMPTS

    model_config = {"env_file": ".env", "extra": "ignore"}


settings = Settings()

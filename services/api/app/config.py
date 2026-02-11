from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # Database
    database_url: str = "postgresql+asyncpg://soc:changeme@localhost:5432/soc_siem"

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # API
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    api_debug: bool = False

    # Security
    api_key: str = ""  # If set, required in X-API-Key header for sensitive endpoints
    rate_limit: str = "60/minute"  # Default rate limit per IP
    rate_limit_auth: str = "10/minute"  # Stricter limit for auth-related endpoints
    jwt_secret: str = "change-this-in-production"
    jwt_algorithm: str = "HS256"
    jwt_expire_minutes: int = 60

    # LLM (reuse ai-processor provider config)
    llm_provider: str = "openai"
    llm_model: str = "gpt-4o-mini"
    openai_api_key: str = ""
    anthropic_api_key: str = ""
    ollama_base_url: str = "http://ollama:11434"

    # Billing (Stripe)
    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    stripe_price_id: str = ""

    # Dashboard ingest jobs
    dashboard_ingest_enabled: bool = True
    dashboard_threat_interval_minutes: int = 720
    dashboard_ai_interval_minutes: int = 1440
    dashboard_prices_interval_minutes: int = 1440

    model_config = {"env_file": ".env", "extra": "ignore"}


settings = Settings()

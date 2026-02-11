from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    redis_url: str = "redis://localhost:6379/0"
    database_url: str = "postgresql+asyncpg://soc:changeme@localhost:5432/soc_siem"
    scrape_interval_minutes: int = 30

    model_config = {"env_file": ".env", "extra": "ignore"}


settings = Settings()

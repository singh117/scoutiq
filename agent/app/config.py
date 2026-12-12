"""Centralized configuration for ScoutIQ AI Agent Service."""

from functools import lru_cache
from typing import Literal
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # AI Provider
    llm_provider: Literal["gemini", "openai"] = "gemini"
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    openai_api_key: str = ""
    openai_model: str = "gpt-4o-mini"

    # Adzuna API
    adzuna_app_id: str = ""
    adzuna_app_key: str = ""
    adzuna_base_url: str = "https://api.adzuna.com/v1/api/jobs"
    adzuna_timeout_seconds: float = 15.0
    adzuna_max_transport_retries: int = 3

    # Agent & Graph behavior
    agent_host: str = "0.0.0.0"
    agent_port: int = 8000
    agent_log_level: str = "INFO"
    internal_service_secret: str = ""
    checkpointer_backend: Literal["memory", "sqlite"] = "memory"
    checkpointer_sqlite_path: str = "./data/checkpoints.sqlite"
    store_backend: Literal["sqlite", "memory"] = "sqlite"
    store_sqlite_path: str = "./data/store.sqlite"
    store_retention_days: int = 90
    store_max_items_per_namespace: int = 100
    require_plan_approval: bool = False

    # Search & Analysis thresholds
    default_target_postings: int = 50
    min_relevant_postings: int = 10
    max_search_retries: int = 2
    max_clarification_rounds: int = 2
    batch_size: int = 40
    max_concurrent_batches: int = 4
    hourly_to_annual_hours: int = 2080

    # Confidence scoring thresholds
    confidence_high_min_postings: int = 25
    confidence_medium_min_postings: int = 10
    confidence_high_min_salary_disclosure: float = 0.40
    confidence_medium_min_salary_disclosure: float = 0.20


@lru_cache
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()

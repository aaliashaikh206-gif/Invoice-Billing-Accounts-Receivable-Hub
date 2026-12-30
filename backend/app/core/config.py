from functools import lru_cache
from zoneinfo import ZoneInfo
from datetime import datetime
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file='.env', extra='ignore')
    database_url: str
    cors_origins: list[str] = ['http://localhost:5173']
    session_hours: int = Field(default=8, ge=1, le=24)
    business_timezone: str = 'Asia/Kolkata'
    llm_api_key: str | None = None
    llm_model: str | None = None
    llm_timeout_seconds: float = Field(default=20.0, gt=0, le=120)

    @field_validator('database_url')
    @classmethod
    def postgres_only(cls, value: str) -> str:
        if not value.startswith('postgresql+psycopg://'):
            raise ValueError('Use postgresql+psycopg://')
        return value

    @field_validator('business_timezone')
    @classmethod
    def valid_zone(cls, value: str) -> str:
        ZoneInfo(value)
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()


def today():
    return datetime.now(ZoneInfo(get_settings().business_timezone)).date()

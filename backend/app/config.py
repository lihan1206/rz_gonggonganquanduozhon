from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "公共安全多终端报警云协同系统"
    database_url: str = "postgresql+psycopg2://alarm:alarm123@db:5432/alarm_system"
    secret_key: str = "please-change-me"
    access_token_expire_minutes: int = 720
    upload_dir: str = "/app/uploads"
    token_algorithm: str = "HS256"

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()


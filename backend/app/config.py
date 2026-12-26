from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=ROOT / ".env", extra="ignore")
    database_url: str = f"sqlite:///{(ROOT / 'backend' / 'labtrace.db').as_posix()}"
    secret_key: SecretStr = SecretStr("")
    frontend_origin: str = "http://localhost:5173"
    geniffy_api_key: SecretStr = SecretStr("")
    gemini_api_key: SecretStr = SecretStr("")
    gemini_model: str = DEFAULT_GEMINI_MODEL
    gemini_enabled: bool = True
    d1_worker_url: str = ""
    d1_secret: SecretStr = SecretStr("")
    access_team: str = ""
    access_aud: str = ""
    access_users: dict[str, str] = {}
    self_signup: Literal["off", "approval", "open"] = "approval"


@lru_cache
def settings() -> Settings:
    return Settings()

from __future__ import annotations

import os
import secrets
import ssl
from pathlib import Path

from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[1]
load_dotenv(ROOT / ".env")


def _database_url() -> str:
    url = os.getenv("DATABASE_URL", "").strip()
    if not url:
        if os.getenv("FLASK_ENV", "development").lower() == "production":
            raise RuntimeError("DATABASE_URL must be configured in production.")
        return f"sqlite:///{ROOT / 'foodguard_local.db'}"
    if url.startswith("mysql://"):
        return "mysql+pymysql://" + url[len("mysql://"):]
    return url


def _database_engine_options(database_url: str, production: bool) -> dict:
    options = {"pool_pre_ping": True, "pool_recycle": 280}
    ssl_ca = os.getenv("FOODGUARD_DB_SSL_CA", "").strip()
    tls_requested = production or os.getenv("FOODGUARD_DB_SSL", "false").lower() == "true" or bool(ssl_ca)
    if database_url.startswith("mysql+pymysql://") and tls_requested:
        # A verified SSLContext enables hostname and certificate checks in PyMySQL.
        # Private/self-signed database authorities can be supplied with FOODGUARD_DB_SSL_CA.
        options["connect_args"] = {"ssl": ssl.create_default_context(cafile=ssl_ca or None)}
    return options


class Config:
    SQLALCHEMY_DATABASE_URI = _database_url()
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    SQLALCHEMY_ENGINE_OPTIONS = _database_engine_options(
        SQLALCHEMY_DATABASE_URI,
        os.getenv("FLASK_ENV", "development").lower() == "production",
    )
    JWT_SECRET = os.getenv("FOODGUARD_JWT_SECRET")
    if not JWT_SECRET:
        if os.getenv("FLASK_ENV", "development").lower() == "production":
            raise RuntimeError("FOODGUARD_JWT_SECRET must be configured in production.")
        JWT_SECRET = secrets.token_urlsafe(48)
    SECRET_KEY = JWT_SECRET
    JWT_TTL_HOURS = int(os.getenv("FOODGUARD_JWT_TTL_HOURS", "12"))
    MAX_CONTENT_LENGTH = int(os.getenv("FOODGUARD_MAX_UPLOAD_MB", "8")) * 1024 * 1024
    UPLOAD_DIR = Path(os.getenv("FOODGUARD_UPLOAD_DIR", str(ROOT / "backend" / "uploads")))
    _is_development = os.getenv("FLASK_ENV", "development").lower() != "production"
    LOCAL_UPLOADS = os.getenv("FOODGUARD_LOCAL_UPLOADS", str(_is_development)).lower() == "true"
    CORS_ORIGINS = [v.strip() for v in os.getenv("CORS_ORIGINS", "http://localhost:3000,http://localhost:5173").split(",") if v.strip()]
    RATELIMIT_STORAGE_URI = os.getenv("RATELIMIT_STORAGE_URI", "memory://")
    SQLALCHEMY_ECHO = False

import os
import secrets
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

_EPHEMERAL_SECRET = secrets.token_urlsafe(32)


def get_app_env() -> str:
    return os.getenv("APP_ENV", "development").strip().lower()


def get_database_url() -> str:
    url = os.getenv("DATABASE_URL", "").strip()
    if url:
        # SQLAlchemy psycopg v3 driver prefix
        if url.startswith("postgresql://"):
            return "postgresql+psycopg://" + url[len("postgresql://"):]
        return url
    sqlite_path = os.getenv("SQLITE_PATH", str(BASE_DIR / "neurotrace.db"))
    return f"sqlite:///{Path(sqlite_path).resolve().as_posix()}"


def get_jwt_secret() -> str:
    secret = os.getenv("JWT_SECRET", "").strip()
    if secret:
        return secret
    if get_app_env() == "production":
        raise RuntimeError("JWT_SECRET must be set in production (.env).")
    return _EPHEMERAL_SECRET


def get_jwt_expire_minutes() -> int:
    return int(os.getenv("JWT_EXPIRE_MINUTES", "60"))


def get_researcher_invite_code() -> str:
    return os.getenv("RESEARCHER_INVITE_CODE", "").strip()


def get_media_storage_dir() -> Path:
    raw = os.getenv("MEDIA_STORAGE_DIR", str(BASE_DIR / "storage"))
    return Path(raw).resolve()


def should_store_media() -> bool:
    return os.getenv("STORE_MEDIA", "false").strip().lower() in ("1", "true", "yes")


def get_cors_origins() -> list[str]:
    raw = os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")
    return [o.strip() for o in raw.split(",") if o.strip()]


INDEX_HTML_PATH = BASE_DIR / "static" / "index.html"
EYE_MODULE_DIR = BASE_DIR / "eye_module"
MAX_UPLOAD_BYTES = 60_000_000

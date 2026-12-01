"""Konfigurasi aplikasi Autoclip Desk (lokal dan deploy website)."""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
WORKSPACE_ROOT = BASE_DIR.parent


def _load_dotenv_file(env_path: Path) -> None:
    """Muat file .env lokal jika ada tanpa menimpa variabel lingkungan yang sudah diset."""
    if not env_path.is_file():
        return
    try:
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in ("'", '"'):
                value = value[1:-1]
            if key and key not in os.environ:
                os.environ[key] = value
    except OSError:
        pass


_load_dotenv_file(BASE_DIR / ".env")

DATA_DIR = Path(os.environ.get("AUTOCLIP_DATA_DIR", str(BASE_DIR / "data"))).resolve()
UPLOAD_DIR = DATA_DIR / "uploads"
DB_PATH = DATA_DIR / "publisher.db"

DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
IS_POSTGRES = DATABASE_URL.startswith(("postgres://", "postgresql://"))
VPS_SERVER_URL = os.environ.get("VPS_SERVER_URL", "").strip().rstrip("/")

DEFAULT_PROJECTS_DIR = WORKSPACE_ROOT / "projects"
PROJECTS_DIR = Path(
    os.environ.get("AUTOCLIP_PROJECTS_DIR", str(DEFAULT_PROJECTS_DIR))
).resolve()

FRONTEND_DIST = BASE_DIR / "frontend" / "dist"

DASHBOARD_PASSWORD = os.environ.get("DASHBOARD_PASSWORD", "").strip()
WORKER_TOKEN = os.environ.get("WORKER_TOKEN", "").strip()
DISCORD_BOT_TOKEN = os.environ.get("DISCORD_BOT_TOKEN", "").strip()
DISCORD_CAMPAIGN_CHANNEL_ID = os.environ.get("DISCORD_CAMPAIGN_CHANNEL_ID", "").strip()
CORS_ORIGINS = [
    origin.strip().rstrip("/")
    for origin in os.environ.get("CORS_ORIGINS", "").split(",")
    if origin.strip()
]
COOKIE_SECURE = os.environ.get("COOKIE_SECURE", "").strip().lower() in ("1", "true", "yes")
SESSION_SECRET = os.environ.get("SESSION_SECRET", "").strip() or (
    hashlib.sha256(f"autoclip-desk:{DASHBOARD_PASSWORD}".encode("utf-8")).hexdigest()
    if DASHBOARD_PASSWORD
    else secrets.token_hex(32)
)
SESSION_COOKIE_NAME = "autoclip_desk_session"

HOST = os.environ.get("HOST", "0.0.0.0")
PORT = int(os.environ.get("PORT", "8787"))

MAX_UPLOAD_MB = int(os.environ.get("MAX_UPLOAD_MB", "250"))


def ensure_dirs() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def make_session_token() -> str:
    payload = "authenticated"
    sig = hmac.new(
        SESSION_SECRET.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256
    ).hexdigest()
    return f"{payload}.{sig}"


def verify_session_token(token: str | None) -> bool:
    if not DASHBOARD_PASSWORD:
        return True
    if not token:
        return False
    expected = make_session_token()
    return hmac.compare_digest(token, expected)


def verify_password(candidate: str) -> bool:
    if not DASHBOARD_PASSWORD:
        return True
    return hmac.compare_digest(candidate.strip(), DASHBOARD_PASSWORD)


def verify_worker_token(candidate: str | None) -> bool:
    if not WORKER_TOKEN:
        return True
    if not candidate:
        return False
    return hmac.compare_digest(candidate.strip(), WORKER_TOKEN)


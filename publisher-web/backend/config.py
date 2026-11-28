"""Konfigurasi aplikasi Autoclip Desk (lokal dan deploy website)."""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
WORKSPACE_ROOT = BASE_DIR.parent

DATA_DIR = Path(os.environ.get("AUTOCLIP_DATA_DIR", str(BASE_DIR / "data"))).resolve()
UPLOAD_DIR = DATA_DIR / "uploads"
DB_PATH = DATA_DIR / "publisher.db"

DEFAULT_PROJECTS_DIR = WORKSPACE_ROOT / "projects"
PROJECTS_DIR = Path(
    os.environ.get("AUTOCLIP_PROJECTS_DIR", str(DEFAULT_PROJECTS_DIR))
).resolve()

FRONTEND_DIST = BASE_DIR / "frontend" / "dist"

DASHBOARD_PASSWORD = os.environ.get("DASHBOARD_PASSWORD", "").strip()
WORKER_TOKEN = os.environ.get("WORKER_TOKEN", "").strip()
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


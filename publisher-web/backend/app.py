"""FastAPI backend untuk Autoclip Desk (lokal + siap deploy website)."""

from __future__ import annotations

import asyncio
import json
import re
import urllib.parse
import urllib.request
import uuid
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from . import db
from .config import (
    COOKIE_SECURE,
    CORS_ORIGINS,
    DASHBOARD_PASSWORD,
    FRONTEND_DIST,
    MAX_UPLOAD_MB,
    PROJECTS_DIR,
    SESSION_COOKIE_NAME,
    UPLOAD_DIR,
    WORKER_TOKEN,
    ensure_dirs,
    make_session_token,
    verify_password,
    verify_session_token,
    verify_worker_token,
)
from .library import (
    list_local_clips,
    list_uploaded_clips,
    resolve_local_media,
    resolve_uploaded_media,
)
from .live_monitor import (
    MonitorError,
    check_channel_status,
    resolve_youtube_channel,
    send_live_webhook,
)
from .media_prep import prepare_video_with_cover
from .providers import ProviderError, UploadPostService, WoopSocialService

app = FastAPI(title="Autoclip Desk API", version="1.0.0")

if CORS_ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )


_monitor_task: asyncio.Task[Any] | None = None


def _scan_one_channel_sync(ch: dict[str, Any], webhook_url: str) -> dict[str, Any] | None:
    try:
        info = check_channel_status(ch["channel_id"])
        notified_id: str | None = None
        if (
            info.get("is_live")
            and info.get("live_video_id")
            and info["live_video_id"] != ch.get("last_notified_video_id")
        ):
            if webhook_url:
                send_live_webhook(
                    webhook_url,
                    channel_name=ch["name"],
                    live_title=info.get("live_title") or "Sedang Live",
                    live_url=info.get("live_url") or ch["channel_url"],
                )
            notified_id = str(info["live_video_id"])
        return db.update_monitored_channel_scan(
            ch["id"], status_info=info, last_error="", notified_video_id=notified_id
        )
    except Exception as exc:
        return db.update_monitored_channel_scan(
            ch["id"], last_error=str(exc)[:250]
        )


async def _background_live_monitor_loop() -> None:
    while True:
        settings = db.get_settings()
        try:
            interval_min = int(settings.get("monitor_interval_minutes") or "5")
        except ValueError:
            interval_min = 5

        if interval_min <= 0:
            await asyncio.sleep(60)
            continue

        await asyncio.sleep(max(1, interval_min) * 60)
        webhook_url = settings.get("live_webhook_url", "")
        channels = db.list_monitored_channels()
        for ch in channels:
            await asyncio.to_thread(_scan_one_channel_sync, ch, webhook_url)


@app.on_event("startup")
async def _startup() -> None:
    global _monitor_task
    ensure_dirs()
    db.init_db()
    if _monitor_task is None or _monitor_task.done():
        _monitor_task = asyncio.create_task(_background_live_monitor_loop())


@app.on_event("shutdown")
async def _shutdown() -> None:
    if _monitor_task is not None and not _monitor_task.done():
        _monitor_task.cancel()


def require_auth(request: Request) -> None:
    if not DASHBOARD_PASSWORD:
        return
    token = request.cookies.get(SESSION_COOKIE_NAME)
    if not verify_session_token(token):
        raise HTTPException(status_code=401, detail="Sesi belum masuk. Silakan masukkan kata sandi dashboard.")


def require_worker_auth(request: Request) -> None:
    token = request.headers.get("X-Worker-Token") or request.headers.get("Authorization", "").removeprefix("Bearer ").strip()
    if not verify_worker_token(token):
        raise HTTPException(
            status_code=401,
            detail="Token worker tidak cocok. Pastikan WORKER_TOKEN di laptop sama dengan di server.",
        )


# ---- Auth ------------------------------------------------------------------


class LoginPayload(BaseModel):
    password: str = ""


@app.get("/api/auth/status")
def auth_status(request: Request) -> dict[str, Any]:
    token = request.cookies.get(SESSION_COOKIE_NAME)
    return {
        "auth_required": bool(DASHBOARD_PASSWORD),
        "authenticated": verify_session_token(token),
        "local_projects_available": PROJECTS_DIR.is_dir(),
        "max_upload_mb": MAX_UPLOAD_MB,
    }


@app.post("/api/auth/login")
def auth_login(payload: LoginPayload, response: Response) -> dict[str, Any]:
    if not verify_password(payload.password):
        raise HTTPException(
            status_code=401,
            detail="Kata sandi tidak cocok. Periksa kembali nilai DASHBOARD_PASSWORD lalu coba lagi.",
        )
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=make_session_token(),
        httponly=True,
        secure=COOKIE_SECURE,
        samesite="none" if COOKIE_SECURE else "lax",
        max_age=60 * 60 * 24 * 14,
    )
    return {"authenticated": True}


@app.post("/api/auth/logout")
def auth_logout(response: Response) -> dict[str, Any]:
    response.delete_cookie(
        SESSION_COOKIE_NAME,
        secure=COOKIE_SECURE,
        samesite="none" if COOKIE_SECURE else "lax",
    )
    return {"authenticated": False}


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


# ---- Accounts (Single & Multi-Account) -------------------------------------


class AccountCreatePayload(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    provider: str = Field(..., pattern="^(woopsocial|uploadpost)$")
    api_key: str = Field(..., min_length=6)
    external_id: str = ""
    is_default: bool = False


class AccountUpdatePayload(BaseModel):
    name: str | None = None
    api_key: str | None = None
    external_id: str | None = None
    is_default: bool | None = None


class ConnectUrlPayload(BaseModel):
    platform: str = "tiktok"


@app.get("/api/accounts", dependencies=[Depends(require_auth)])
def get_accounts() -> dict[str, Any]:
    return {"accounts": db.list_accounts()}


@app.post("/api/accounts", dependencies=[Depends(require_auth)])
def create_account(payload: AccountCreatePayload) -> dict[str, Any]:
    try:
        if payload.provider == "woopsocial":
            svc = WoopSocialService(payload.api_key)
            info = svc.inspect_connection(
                project_id=payload.external_id,
                default_project_name=payload.name,
            )
        else:
            svc = UploadPostService(payload.api_key)
            info = svc.inspect_connection(profile_name=payload.external_id or payload.name.lower().replace(" ", "-"))
    except ProviderError as err:
        raise HTTPException(status_code=err.status_code, detail=err.message) from err

    account = db.create_account(
        name=payload.name,
        provider=payload.provider,
        api_key=payload.api_key,
        external_id=info["external_id"],
        connected_platforms=info["connected_platforms"],
        social_accounts=info["social_accounts"],
        is_default=payload.is_default,
        status="connected",
        status_message=(
            f"Terhubung ke {len(info['connected_platforms'])} platform."
            if info["connected_platforms"]
            else "API Key valid. Hubungkan akun TikTok atau Instagram Anda."
        ),
    )
    return {"account": account}


@app.patch("/api/accounts/{account_id}", dependencies=[Depends(require_auth)])
def patch_account(account_id: str, payload: AccountUpdatePayload) -> dict[str, Any]:
    existing = db.get_account(account_id, include_secret=True)
    if not existing:
        raise HTTPException(status_code=404, detail="Profil akun tidak ditemukan.")
    updates: dict[str, Any] = {}
    if payload.name is not None and payload.name.strip():
        updates["name"] = payload.name.strip()
    if payload.api_key is not None and payload.api_key.strip():
        updates["api_key"] = payload.api_key.strip()
    if payload.external_id is not None:
        updates["external_id"] = payload.external_id.strip()
    if payload.is_default is not None:
        updates["is_default"] = payload.is_default

    updated = db.update_account(account_id, updates)
    return {"account": updated}


@app.post("/api/accounts/{account_id}/sync", dependencies=[Depends(require_auth)])
def sync_account(account_id: str) -> dict[str, Any]:
    acc = db.get_account(account_id, include_secret=True)
    if not acc:
        raise HTTPException(status_code=404, detail="Profil akun tidak ditemukan.")
    try:
        if acc["provider"] == "woopsocial":
            info = WoopSocialService(acc["api_key"]).inspect_connection(
                project_id=acc["external_id"], default_project_name=acc["name"]
            )
        else:
            info = UploadPostService(acc["api_key"]).inspect_connection(
                profile_name=acc["external_id"]
            )
    except ProviderError as err:
        db.update_account(
            account_id,
            {
                "status": "error",
                "status_message": err.message,
                "last_checked_at": db.utc_now_iso(),
            },
        )
        raise HTTPException(status_code=err.status_code, detail=err.message) from err

    updated = db.update_account(
        account_id,
        {
            "external_id": info["external_id"],
            "connected_platforms": info["connected_platforms"],
            "social_accounts_json": info["social_accounts"],
            "status": "connected",
            "status_message": (
                f"Sinkron berhasil: {len(info['connected_platforms'])} platform aktif."
                if info["connected_platforms"]
                else "API Key valid, tetapi belum ada akun TikTok/Instagram yang dihubungkan."
            ),
            "last_checked_at": db.utc_now_iso(),
        },
    )
    return {"account": updated}


@app.post("/api/accounts/{account_id}/connect-url", dependencies=[Depends(require_auth)])
def create_connect_url(account_id: str, payload: ConnectUrlPayload) -> dict[str, str]:
    acc = db.get_account(account_id, include_secret=True)
    if not acc:
        raise HTTPException(status_code=404, detail="Profil akun tidak ditemukan.")
    try:
        if acc["provider"] == "woopsocial":
            url = WoopSocialService(acc["api_key"]).get_connect_url(
                acc["external_id"], payload.platform
            )
        else:
            url = UploadPostService(acc["api_key"]).get_connect_url(acc["external_id"])
    except ProviderError as err:
        raise HTTPException(status_code=err.status_code, detail=err.message) from err
    if not url:
        raise HTTPException(
            status_code=502,
            detail="Layanan aggregator tidak mengembalikan tautan penghubung akun.",
        )
    return {"url": url}


@app.delete("/api/accounts/{account_id}", dependencies=[Depends(require_auth)])
def remove_account(account_id: str) -> dict[str, bool]:
    deleted = db.delete_account(account_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Profil akun tidak ditemukan.")
    return {"deleted": True}


# ---- Clips Library & Manual Video Upload -----------------------------------


def _enrich_clips(clips: list[dict[str, Any]], index: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    enriched: list[dict[str, Any]] = []
    for clip in clips:
        info = index.get(clip["id"], {})
        channel = info.get("channel_override") or clip.get("channel") or clip.get("project_id") or "Lainnya"
        enriched.append(
            {
                **clip,
                "channel": channel,
                "is_uploaded": bool(info.get("is_uploaded", False)),
                "manual_uploaded": bool(info.get("manual_uploaded", False)),
                "uploaded_platforms": list(info.get("uploaded_platforms") or []),
                "scheduled_platforms": list(info.get("scheduled_platforms") or []),
                "last_uploaded_at": str(info.get("last_uploaded_at") or ""),
            }
        )
    return enriched


class ClipMarkerPayload(BaseModel):
    clip_key: str = Field(..., min_length=3)
    manual_uploaded: bool | None = None
    channel_override: str | None = None


@app.get("/api/clips", dependencies=[Depends(require_auth)])
def get_clips() -> dict[str, Any]:
    index = db.get_clip_upload_index()
    local_clips = _enrich_clips(list_local_clips(), index)
    uploaded_clips = _enrich_clips(list_uploaded_clips(), index)
    channels = sorted(
        {str(c["channel"]).strip() for c in (local_clips + uploaded_clips) if str(c.get("channel") or "").strip()}
    )
    return {
        "local_available": PROJECTS_DIR.is_dir(),
        "local_clips": local_clips,
        "uploaded_clips": uploaded_clips,
        "channels": channels,
    }


@app.patch("/api/clips/marker", dependencies=[Depends(require_auth)])
def update_clip_marker(payload: ClipMarkerPayload) -> dict[str, Any]:
    marker = db.upsert_clip_marker(
        payload.clip_key,
        manual_uploaded=payload.manual_uploaded,
        channel_override=payload.channel_override,
    )
    return {"marker": marker}


def _safe_filename(original: str, default_ext: str) -> str:
    stem = Path(original or "video").stem
    ext = Path(original or "").suffix.lower() or default_ext
    clean_stem = re.sub(r"[^a-zA-Z0-9_-]+", "-", stem).strip("-")[:50] or "clip"
    return f"{clean_stem}_{uuid.uuid4().hex[:6]}{ext}"


@app.post("/api/clips/upload", dependencies=[Depends(require_auth)])
async def upload_clip_file(
    video: UploadFile = File(...),
    cover: UploadFile | None = File(None),
    channel: str = Form(""),
) -> dict[str, Any]:
    ensure_dirs()
    filename = _safe_filename(video.filename or "clip.mp4", ".mp4")
    if not filename.endswith(".mp4"):
        raise HTTPException(
            status_code=400,
            detail="Format video harus .mp4 agar kompatibel dengan TikTok dan Instagram Reels.",
        )
    target = UPLOAD_DIR / filename
    max_bytes = MAX_UPLOAD_MB * 1024 * 1024
    written = 0
    try:
        with target.open("wb") as out:
            while True:
                chunk = await video.read(1024 * 1024)
                if not chunk:
                    break
                written += len(chunk)
                if written > max_bytes:
                    out.close()
                    target.unlink(missing_ok=True)
                    raise HTTPException(
                        status_code=413,
                        detail=f"Ukuran file melewati batas {MAX_UPLOAD_MB} MB. Kompres video lalu unggah ulang.",
                    )
                out.write(chunk)
    finally:
        await video.close()

    cover_name = ""
    if cover and cover.filename:
        ext = Path(cover.filename).suffix.lower()
        if ext in (".png", ".jpg", ".jpeg"):
            cover_name = f"{target.stem}.cover{ext}"
            cover_path = UPLOAD_DIR / cover_name
            cover_path.write_bytes(await cover.read())
        await cover.close()

    if channel.strip():
        meta_path = UPLOAD_DIR / f"{target.stem}.meta.json"
        meta_path.write_text(
            json.dumps({"channel": channel.strip(), "project_label": channel.strip()}, ensure_ascii=False, indent=2),
            encoding="utf-8",
        )

    index = db.get_clip_upload_index()
    clips = [c for c in _enrich_clips(list_uploaded_clips(), index) if c["filename"] == filename]
    return {"clip": clips[0] if clips else {"filename": filename, "cover": cover_name}}


@app.delete("/api/clips/upload/{filename}", dependencies=[Depends(require_auth)])
def delete_uploaded_clip(filename: str) -> dict[str, bool]:
    target = resolve_uploaded_media(filename)
    if not target:
        raise HTTPException(status_code=404, detail="File video unggahan tidak ditemukan.")
    target.unlink(missing_ok=True)
    for ext in (".cover.png", ".cover.jpg", ".cover.jpeg"):
        cand = target.parent / f"{target.stem}{ext}"
        cand.unlink(missing_ok=True)
    return {"deleted": True}


@app.get("/api/media/local", dependencies=[Depends(require_auth)])
def stream_local_media(path: str) -> FileResponse:
    target = resolve_local_media(path)
    if not target:
        raise HTTPException(status_code=404, detail="Media lokal tidak ditemukan.")
    return FileResponse(target)


@app.get("/api/media/upload/{filename}", dependencies=[Depends(require_auth)])
def stream_uploaded_media(filename: str) -> FileResponse:
    target = resolve_uploaded_media(filename)
    if not target:
        raise HTTPException(status_code=404, detail="Media unggahan tidak ditemukan.")
    return FileResponse(target)


# ---- Publishing, Status Refresh & Retry ------------------------------------


class PublishPayload(BaseModel):
    account_ids: list[str] = Field(..., min_length=1)
    source_type: str = Field(..., pattern="^(local|upload)$")
    rel_path: str = Field(..., min_length=1)
    cover_rel_path: str = ""
    embed_cover_intro: bool = True
    platforms: list[str] = Field(..., min_length=1)
    title: str = ""
    caption: str = ""
    tiktok_caption: str = ""
    instagram_caption: str = ""
    scheduled_for: str = ""
    tiktok_privacy: str = "PUBLIC_TO_EVERYONE"
    tiktok_allow_comment: bool = True
    tiktok_allow_duet: bool = True
    tiktok_allow_stitch: bool = True
    instagram_share_to_feed: bool = True
    first_comment: str = ""


def _resolve_video_and_cover(
    source_type: str, rel_path: str, cover_rel_path: str
) -> tuple[Path, Path | None]:
    if source_type == "local":
        video = resolve_local_media(rel_path)
        cover = resolve_local_media(cover_rel_path) if cover_rel_path else None
    else:
        video = resolve_uploaded_media(rel_path)
        cover = resolve_uploaded_media(cover_rel_path) if cover_rel_path else None
    if not video:
        raise HTTPException(
            status_code=404,
            detail="File video tidak ditemukan di penyimpanan. Pilih ulang klip sebelum mengirim.",
        )
    return video, cover


@app.post("/api/publish", dependencies=[Depends(require_auth)])
def publish_clip(payload: PublishPayload) -> dict[str, Any]:
    video_path, cover_path = _resolve_video_and_cover(
        payload.source_type, payload.rel_path, payload.cover_rel_path
    )
    clean_platforms = [p.lower() for p in payload.platforms if p.lower() in ("tiktok", "instagram", "youtube")]
    if not clean_platforms:
        raise HTTPException(
            status_code=400,
            detail="Pilih minimal satu platform tujuan (TikTok, Instagram, atau YouTube).",
        )

    options = {
        "tiktok_privacy": payload.tiktok_privacy,
        "tiktok_allow_comment": payload.tiktok_allow_comment,
        "tiktok_allow_duet": payload.tiktok_allow_duet,
        "tiktok_allow_stitch": payload.tiktok_allow_stitch,
        "instagram_share_to_feed": payload.instagram_share_to_feed,
        "first_comment": payload.first_comment.strip(),
        "embed_cover_intro": payload.embed_cover_intro,
    }

    temp_cover_video: Path | None = None
    effective_video_path = video_path
    needs_embedded_cover = (
        payload.embed_cover_intro
        and cover_path is not None
        and cover_path.is_file()
        and any(p in ("tiktok", "instagram") for p in clean_platforms)
    )
    if needs_embedded_cover and cover_path is not None:
        try:
            temp_cover_video = prepare_video_with_cover(video_path, cover_path)
            effective_video_path = temp_cover_video
        except Exception as err:
            raise HTTPException(
                status_code=500,
                detail=f"Gagal menyematkan gambar cover ke frame pembuka video: {err}",
            ) from err

    created_jobs: list[dict[str, Any]] = []
    errors: list[dict[str, str]] = []

    try:
        for acc_id in payload.account_ids:
            acc = db.get_account(acc_id, include_secret=True)
            if not acc:
                errors.append({"account_id": acc_id, "error": "Profil akun tidak ditemukan."})
                continue
            try:
                if acc["provider"] == "woopsocial":
                    fanout = WoopSocialService(acc["api_key"]).publish(
                        video_path=effective_video_path,
                        project_id=acc["external_id"],
                        platforms=clean_platforms,
                        title=payload.title,
                        caption=payload.caption,
                        tiktok_caption=payload.tiktok_caption,
                        instagram_caption=payload.instagram_caption,
                        scheduled_for=payload.scheduled_for.strip(),
                        options=options,
                    )
                else:
                    fanout = UploadPostService(acc["api_key"]).publish(
                        video_path=effective_video_path,
                        cover_path=cover_path,
                        profile_name=acc["external_id"],
                        platforms=clean_platforms,
                        title=payload.title,
                        caption=payload.caption,
                        tiktok_caption=payload.tiktok_caption,
                        instagram_caption=payload.instagram_caption,
                        scheduled_for=payload.scheduled_for.strip(),
                        options=options,
                        idempotency_key=f"autoclip-{uuid.uuid4().hex}",
                    )
                job = db.create_job(
                    account_id=acc["id"],
                    account_name=acc["name"],
                    provider=acc["provider"],
                    source_type=payload.source_type,
                    video_path=payload.rel_path,
                    video_name=video_path.name,
                    cover_path=payload.cover_rel_path,
                    title=payload.title,
                    caption=payload.caption,
                    tiktok_caption=payload.tiktok_caption,
                    instagram_caption=payload.instagram_caption,
                    platforms=clean_platforms,
                    options=options,
                    scheduled_for=payload.scheduled_for.strip(),
                    request_id=fanout.request_id,
                    media_id=fanout.media_id,
                    outcomes=[o.to_dict() for o in fanout.outcomes],
                )
                created_jobs.append(job)
            except ProviderError as err:
                job = db.create_job(
                    account_id=acc["id"],
                    account_name=acc["name"],
                    provider=acc["provider"],
                    source_type=payload.source_type,
                    video_path=payload.rel_path,
                    video_name=video_path.name,
                    cover_path=payload.cover_rel_path,
                    title=payload.title,
                    caption=payload.caption,
                    tiktok_caption=payload.tiktok_caption,
                    instagram_caption=payload.instagram_caption,
                    platforms=clean_platforms,
                    options=options,
                    scheduled_for=payload.scheduled_for.strip(),
                    request_id="",
                    media_id="",
                    outcomes=[
                        {"platform": p, "state": "failed", "error": err.message}
                        for p in clean_platforms
                    ],
                    error_message=err.message,
                )
                created_jobs.append(job)
                errors.append({"account_id": acc["id"], "account_name": acc["name"], "error": err.message})
    finally:
        if temp_cover_video is not None:
            temp_cover_video.unlink(missing_ok=True)

    if not created_jobs and errors:
        raise HTTPException(status_code=400, detail=errors[0]["error"])

    return {"jobs": created_jobs, "errors": errors}


@app.get("/api/jobs", dependencies=[Depends(require_auth)])
def get_jobs(account_id: str = "", state: str = "") -> dict[str, Any]:
    return {"jobs": db.list_jobs(account_id=account_id, state=state)}


@app.post("/api/jobs/{job_id}/refresh", dependencies=[Depends(require_auth)])
def refresh_job(job_id: str) -> dict[str, Any]:
    job = db.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Riwayat kiriman tidak ditemukan.")
    if not job["request_id"]:
        return {"job": job}
    acc = db.get_account(job["account_id"], include_secret=True)
    if not acc:
        raise HTTPException(status_code=404, detail="Akun pemilik kiriman sudah dihapus.")
    try:
        if job["provider"] == "woopsocial":
            fanout = WoopSocialService(acc["api_key"]).check_status(job["request_id"])
        else:
            fanout = UploadPostService(acc["api_key"]).check_status(job["request_id"])
    except ProviderError as err:
        raise HTTPException(status_code=err.status_code, detail=err.message) from err
    updated = db.update_job_outcomes(
        job_id,
        outcomes=[o.to_dict() for o in fanout.outcomes],
        request_id=fanout.request_id,
    )
    return {"job": updated}


@app.post("/api/jobs/{job_id}/retry", dependencies=[Depends(require_auth)])
def retry_job(job_id: str) -> dict[str, Any]:
    job = db.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Riwayat kiriman tidak ditemukan.")
    acc = db.get_account(job["account_id"], include_secret=True)
    if not acc:
        raise HTTPException(status_code=404, detail="Akun pemilik kiriman tidak ditemukan.")

    failed_platforms = [
        o["platform"] for o in job["outcomes"] if o["state"] in ("failed", "skipped")
    ] or job["platforms"]

    temp_cover_video: Path | None = None
    try:
        if job["provider"] == "uploadpost" and job["request_id"]:
            fanout = UploadPostService(acc["api_key"]).retry(job["request_id"])
        else:
            video_path, cover_path = _resolve_video_and_cover(
                job["source_type"], job["video_path"], job["cover_path"]
            )
            effective_video_path = video_path
            if (
                bool((job.get("options") or {}).get("embed_cover_intro", True))
                and cover_path is not None
                and cover_path.is_file()
                and any(p in ("tiktok", "instagram") for p in failed_platforms)
            ):
                temp_cover_video = prepare_video_with_cover(video_path, cover_path)
                effective_video_path = temp_cover_video

            if job["provider"] == "woopsocial":
                fanout = WoopSocialService(acc["api_key"]).publish(
                    video_path=effective_video_path,
                    project_id=acc["external_id"],
                    platforms=failed_platforms,
                    title=job["title"],
                    caption=job["caption"],
                    tiktok_caption=job["tiktok_caption"],
                    instagram_caption=job["instagram_caption"],
                    scheduled_for=job["scheduled_for"],
                    options=job["options"],
                )
            else:
                fanout = UploadPostService(acc["api_key"]).publish(
                    video_path=effective_video_path,
                    cover_path=cover_path,
                    profile_name=acc["external_id"],
                    platforms=failed_platforms,
                    title=job["title"],
                    caption=job["caption"],
                    tiktok_caption=job["tiktok_caption"],
                    instagram_caption=job["instagram_caption"],
                    scheduled_for=job["scheduled_for"],
                    options=job["options"],
                    idempotency_key=f"autoclip-retry-{uuid.uuid4().hex}",
                )
    except ProviderError as err:
        raise HTTPException(status_code=err.status_code, detail=err.message) from err
    finally:
        if temp_cover_video is not None:
            temp_cover_video.unlink(missing_ok=True)

    merged: dict[str, dict[str, Any]] = {o["platform"]: o for o in job["outcomes"]}
    for o in fanout.outcomes:
        merged[o.platform] = o.to_dict()
    updated = db.update_job_outcomes(
        job_id,
        outcomes=list(merged.values()),
        request_id=fanout.request_id,
        media_id=fanout.media_id,
        error_message="",
    )
    return {"job": updated}


@app.delete("/api/jobs/{job_id}", dependencies=[Depends(require_auth)])
def remove_job(job_id: str) -> dict[str, bool]:
    if not db.delete_job(job_id):
        raise HTTPException(status_code=404, detail="Riwayat kiriman tidak ditemukan.")
    return {"deleted": True}


# ---- YouTube Live Channel Monitor ------------------------------------------


class MonitorChannelCreatePayload(BaseModel):
    channel: str = Field(..., min_length=2, max_length=240)


@app.get("/api/monitor/channels", dependencies=[Depends(require_auth)])
def get_monitored_channels() -> dict[str, Any]:
    settings = db.get_settings()
    try:
        interval = int(settings.get("monitor_interval_minutes") or "5")
    except ValueError:
        interval = 5
    return {
        "channels": db.list_monitored_channels(),
        "interval_minutes": interval,
    }


@app.post("/api/monitor/channels", dependencies=[Depends(require_auth)])
async def add_monitored_channel(payload: MonitorChannelCreatePayload) -> dict[str, Any]:
    try:
        resolved = await asyncio.to_thread(resolve_youtube_channel, payload.channel)
        status_info = await asyncio.to_thread(check_channel_status, resolved["channel_id"])
    except MonitorError as err:
        raise HTTPException(status_code=400, detail=str(err)) from err

    saved = db.upsert_monitored_channel(
        channel_id=resolved["channel_id"],
        name=resolved["name"],
        handle=resolved["handle"],
        channel_url=resolved["channel_url"],
        status_info=status_info,
    )
    return {"channel": saved}


@app.post("/api/monitor/scan", dependencies=[Depends(require_auth)])
async def scan_all_monitored_channels() -> dict[str, Any]:
    settings = db.get_settings()
    webhook_url = settings.get("live_webhook_url", "")
    channels = db.list_monitored_channels()
    for ch in channels:
        await asyncio.to_thread(_scan_one_channel_sync, ch, webhook_url)
    return {"channels": db.list_monitored_channels()}


@app.post("/api/monitor/channels/{row_id}/scan", dependencies=[Depends(require_auth)])
async def scan_single_monitored_channel(row_id: str) -> dict[str, Any]:
    ch = db.get_monitored_channel(row_id)
    if not ch:
        raise HTTPException(status_code=404, detail="Channel pantauan tidak ditemukan.")
    settings = db.get_settings()
    updated = await asyncio.to_thread(
        _scan_one_channel_sync, ch, settings.get("live_webhook_url", "")
    )
    return {"channel": updated}


@app.delete("/api/monitor/channels/{row_id}", dependencies=[Depends(require_auth)])
def remove_monitored_channel(row_id: str) -> dict[str, bool]:
    if not db.delete_monitored_channel(row_id):
        raise HTTPException(status_code=404, detail="Channel pantauan tidak ditemukan.")
    return {"deleted": True}


# ---- Clip Jobs Queue & Local GPU Worker API --------------------------------


_YT_ID_PATTERNS = (
    re.compile(r"(?:v=|/v/|/embed/|/shorts/|/live/)([A-Za-z0-9_-]{11})"),
    re.compile(r"youtu\.be/([A-Za-z0-9_-]{11})"),
)


def _extract_youtube_id(url: str) -> str:
    clean = (url or "").strip()
    for pat in _YT_ID_PATTERNS:
        m = pat.search(clean)
        if m:
            return m.group(1)
    return ""


def _fetch_youtube_title(url: str) -> str:
    oembed = "https://www.youtube.com/oembed?" + urllib.parse.urlencode(
        {"url": url, "format": "json"}
    )
    req = urllib.request.Request(oembed, headers={"User-Agent": "AutoclipDesk/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=4) as resp:
            data = json.loads(resp.read().decode("utf-8", "replace"))
            if isinstance(data, dict) and data.get("title"):
                return str(data["title"]).strip()
    except Exception:
        pass
    return ""


class ClipJobCreatePayload(BaseModel):
    youtube_url: str = Field(..., min_length=10, max_length=500)
    title: str = ""
    source_mode: str = Field("video", pattern="^(video|live)$")
    start_time: str = ""
    end_time: str = ""
    live_duration: int = 0
    target_clips: int = Field(4, ge=1, le=12)
    aspect_ratio: str = Field("9:16", pattern="^(9:16|16:9)$")
    clip_style: str = Field("clean", pattern="^(clean|meme)$")
    notes: str = ""


class WorkerHeartbeatPayload(BaseModel):
    worker_name: str = "laptop-gpu"
    hostname: str = ""
    gpu_info: str = ""
    current_job_id: str = ""


class WorkerClaimPayload(BaseModel):
    worker_name: str = "laptop-gpu"


class WorkerJobUpdatePayload(BaseModel):
    title: str | None = None
    state: str | None = None
    progress_pct: int | None = None
    status_message: str | None = None
    error_message: str | None = None


@app.get("/api/clip-jobs", dependencies=[Depends(require_auth)])
def get_clip_jobs(state: str = "") -> dict[str, Any]:
    return {
        "jobs": db.list_clip_jobs(state=state),
        "workers": db.list_workers(),
    }


@app.post("/api/clip-jobs", dependencies=[Depends(require_auth)])
def create_clip_job(payload: ClipJobCreatePayload) -> dict[str, Any]:
    url = payload.youtube_url.strip()
    if not re.match(r"^https?://(www\.|m\.)?(youtube\.com|youtu\.be)/", url, re.IGNORECASE):
        raise HTTPException(
            status_code=400,
            detail="Masukkan tautan YouTube yang valid (youtube.com atau youtu.be).",
        )
    video_id = _extract_youtube_id(url)
    title = payload.title.strip() or _fetch_youtube_title(url) or (
        f"Video YouTube {video_id}" if video_id else "Video YouTube Baru"
    )
    thumb = f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg" if video_id else ""
    job = db.create_clip_job(
        youtube_url=url,
        video_id=video_id,
        title=title,
        thumbnail_url=thumb,
        source_mode=payload.source_mode,
        start_time=payload.start_time,
        end_time=payload.end_time,
        live_duration=payload.live_duration,
        target_clips=payload.target_clips,
        aspect_ratio=payload.aspect_ratio,
        clip_style=payload.clip_style,
        notes=payload.notes,
    )
    return {"job": job}


@app.post("/api/clip-jobs/{job_id}/retry", dependencies=[Depends(require_auth)])
def retry_clip_job(job_id: str) -> dict[str, Any]:
    job = db.retry_clip_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Antrean klip tidak ditemukan.")
    return {"job": job}


@app.delete("/api/clip-jobs/{job_id}", dependencies=[Depends(require_auth)])
def remove_clip_job(job_id: str) -> dict[str, bool]:
    if not db.delete_clip_job(job_id):
        raise HTTPException(status_code=404, detail="Antrean klip tidak ditemukan.")
    return {"deleted": True}


@app.post("/api/worker/heartbeat", dependencies=[Depends(require_worker_auth)])
def worker_heartbeat(payload: WorkerHeartbeatPayload) -> dict[str, Any]:
    worker = db.upsert_worker_heartbeat(
        worker_name=payload.worker_name,
        hostname=payload.hostname,
        gpu_info=payload.gpu_info,
        current_job_id=payload.current_job_id,
    )
    return {"worker": worker}


@app.post("/api/worker/claim", dependencies=[Depends(require_worker_auth)])
def worker_claim(payload: WorkerClaimPayload) -> dict[str, Any]:
    job = db.claim_next_clip_job(payload.worker_name)
    return {"job": job}


@app.patch("/api/worker/jobs/{job_id}", dependencies=[Depends(require_worker_auth)])
def worker_update_job(job_id: str, payload: WorkerJobUpdatePayload) -> dict[str, Any]:
    updates = {k: v for k, v in payload.model_dump().items() if v is not None}
    job = db.update_clip_job(job_id, updates)
    if not job:
        raise HTTPException(status_code=404, detail="Antrean klip tidak ditemukan.")
    return {"job": job}


async def _store_uploaded_clip_with_meta(
    video: UploadFile,
    cover: UploadFile | None,
    *,
    title: str,
    caption: str,
    project_label: str,
    channel: str = "",
    source_job_id: str = "",
) -> dict[str, Any]:
    ensure_dirs()
    filename = _safe_filename(video.filename or "clip.mp4", ".mp4")
    if not filename.endswith(".mp4"):
        raise HTTPException(status_code=400, detail="File video worker harus berformat .mp4.")
    target = UPLOAD_DIR / filename
    max_bytes = MAX_UPLOAD_MB * 1024 * 1024
    written = 0
    try:
        with target.open("wb") as out:
            while True:
                chunk = await video.read(1024 * 1024)
                if not chunk:
                    break
                written += len(chunk)
                if written > max_bytes:
                    out.close()
                    target.unlink(missing_ok=True)
                    raise HTTPException(status_code=413, detail=f"Ukuran file melewati {MAX_UPLOAD_MB} MB.")
                out.write(chunk)
    finally:
        await video.close()

    if cover and cover.filename:
        ext = Path(cover.filename).suffix.lower()
        if ext in (".png", ".jpg", ".jpeg"):
            cover_path = UPLOAD_DIR / f"{target.stem}.cover{ext}"
            cover_path.write_bytes(await cover.read())
        await cover.close()

    meta_path = UPLOAD_DIR / f"{target.stem}.meta.json"
    meta_path.write_text(
        json.dumps(
            {
                "title": title.strip(),
                "caption": caption.strip(),
                "channel": channel.strip() or project_label.strip() or "Worker Laptop",
                "project_label": project_label.strip() or "Worker Laptop",
                "source_job_id": source_job_id,
            },
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )
    index = db.get_clip_upload_index()
    clips = [c for c in _enrich_clips(list_uploaded_clips(), index) if c["filename"] == filename]
    return clips[0] if clips else {"filename": filename, "title": title}


@app.post("/api/worker/jobs/{job_id}/upload-clip", dependencies=[Depends(require_worker_auth)])
async def worker_upload_job_clip(
    job_id: str,
    video: UploadFile = File(...),
    cover: UploadFile | None = File(None),
    title: str = Form(""),
    caption: str = Form(""),
    channel: str = Form(""),
    project_label: str = Form("Worker Laptop"),
) -> dict[str, Any]:
    job = db.get_clip_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Antrean klip tidak ditemukan.")
    clip = await _store_uploaded_clip_with_meta(
        video,
        cover,
        title=title,
        caption=caption,
        project_label=project_label,
        channel=channel,
        source_job_id=job_id,
    )
    updated = db.append_clip_job_result(
        job_id,
        {
            "filename": clip.get("filename", ""),
            "title": clip.get("title", ""),
            "video_url": clip.get("video_url", ""),
            "cover_url": clip.get("cover_url", ""),
        },
    )
    return {"clip": clip, "job": updated}


@app.post("/api/worker/sync-clip", dependencies=[Depends(require_worker_auth)])
async def worker_sync_clip(
    video: UploadFile = File(...),
    cover: UploadFile | None = File(None),
    title: str = Form(""),
    caption: str = Form(""),
    channel: str = Form(""),
    project_label: str = Form("Sync Laptop"),
) -> dict[str, Any]:
    clip = await _store_uploaded_clip_with_meta(
        video,
        cover,
        title=title,
        caption=caption,
        project_label=project_label,
        channel=channel,
    )
    return {"clip": clip}


# ---- Settings --------------------------------------------------------------


@app.get("/api/settings", dependencies=[Depends(require_auth)])
def read_settings() -> dict[str, Any]:
    return {
        "settings": db.get_settings(),
        "password_protected": bool(DASHBOARD_PASSWORD),
        "worker_token_configured": bool(WORKER_TOKEN),
        "workers": db.list_workers(),
        "projects_dir": str(PROJECTS_DIR),
        "local_projects_available": PROJECTS_DIR.is_dir(),
    }


@app.put("/api/settings", dependencies=[Depends(require_auth)])
def save_settings(payload: dict[str, Any]) -> dict[str, Any]:
    return {"settings": db.update_settings(payload)}


# ---- SPA Frontend Serving --------------------------------------------------


if FRONTEND_DIST.is_dir():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")


@app.get("/{full_path:path}")
def serve_spa(full_path: str) -> Response:
    if full_path.startswith("api/"):
        return JSONResponse({"detail": "Endpoint tidak ditemukan."}, status_code=404)
    if FRONTEND_DIST.is_dir():
        candidate = (FRONTEND_DIST / full_path).resolve()
        if full_path and candidate.is_file() and candidate.is_relative_to(FRONTEND_DIST):
            return FileResponse(candidate)
        index_html = FRONTEND_DIST / "index.html"
        if index_html.is_file():
            return FileResponse(index_html)
    return JSONResponse(
        {
            "message": "Frontend belum di-build. Jalankan npm run build di folder publisher-web/frontend."
        },
        status_code=503,
    )

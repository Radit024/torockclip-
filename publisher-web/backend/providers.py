"""Klien aggregator nyata untuk WoopSocial dan Upload-Post."""

from __future__ import annotations

import json
import re
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .antislop_copy import adapt_caption_handles_for_platform
from .multipart import encode_multipart

WOOPSOCIAL_BASE = "https://api.woopsocial.com/v1"
UPLOADPOST_BASE = "https://api.upload-post.com"

TIMEOUT = 30
UPLOAD_TIMEOUT = 900
WOOP_MAX_BYTES = 100 * 1024 * 1024

WOOP_PLATFORMS = {
    "tiktok": "TIKTOK",
    "instagram": "INSTAGRAM",
    "youtube": "YOUTUBE",
    "facebook": "FACEBOOK",
    "x": "X",
    "threads": "THREADS",
    "linkedin": "LINKEDIN",
}
WOOP_FROM_PLATFORM = {v: k for k, v in WOOP_PLATFORMS.items()}

_SAFE_ID_RE = re.compile(r"[A-Za-z0-9_-]{1,128}")


class ProviderError(RuntimeError):
    def __init__(self, message: str, *, status_code: int = 400, detail: str = ""):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.detail = detail


@dataclass
class Outcome:
    platform: str
    state: str = "queued"
    post_id: str = ""
    post_url: str = ""
    error: str = ""

    def to_dict(self) -> dict[str, str]:
        return {
            "platform": self.platform,
            "state": self.state,
            "post_id": self.post_id,
            "post_url": self.post_url,
            "error": self.error,
        }


@dataclass
class PublishFanOut:
    request_id: str = ""
    media_id: str = ""
    outcomes: list[Outcome] = field(default_factory=list)


def _safe_id(value: str) -> str:
    clean = (value or "").strip()
    if not _SAFE_ID_RE.fullmatch(clean):
        raise ProviderError("ID tidak valid untuk permintaan API.", status_code=400)
    return urllib.parse.quote(clean, safe="")


def _http_json(
    method: str,
    url: str,
    *,
    headers: dict[str, str],
    json_body: dict[str, Any] | None = None,
    fields: list[tuple[str, str]] | None = None,
    files: list[tuple[str, Path]] | None = None,
    timeout: int = TIMEOUT,
    provider_label: str = "Aggregator",
) -> dict[str, Any] | list[Any]:
    req_headers = {"Accept": "application/json", **headers}
    body: bytes | None = None
    if fields is not None or files is not None:
        body, content_type = encode_multipart(fields or [], files or [])
        req_headers["Content-Type"] = content_type
    elif json_body is not None:
        body = json.dumps(json_body).encode("utf-8")
        req_headers["Content-Type"] = "application/json"

    req = urllib.request.Request(url, data=body, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            raw = resp.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        try:
            err_body = e.read().decode("utf-8", "replace")
        except OSError:
            err_body = ""
        try:
            parsed = json.loads(err_body) if err_body else {}
        except ValueError:
            parsed = {}
        detail = ""
        if isinstance(parsed, dict):
            detail = str(
                parsed.get("message")
                or parsed.get("error_message")
                or parsed.get("error")
                or parsed.get("detail")
                or err_body
            )[:400]
        else:
            detail = err_body[:400]
        code = int(e.code)
        if code in (401, 403):
            msg = f"API Key {provider_label} ditolak atau tidak memiliki izin. Periksa kunci Anda di halaman Akun Terhubung."
        elif code == 404:
            msg = f"Profil atau proyek {provider_label} tidak ditemukan. Sinkronkan ulang akun Anda."
        elif code == 429:
            msg = f"Batas pengiriman {provider_label} sedang penuh. Tunggu sebentar lalu coba lagi."
        elif code >= 500:
            msg = f"Server {provider_label} sedang gangguan sementara. Coba kirim ulang beberapa saat lagi."
        else:
            msg = f"Permintaan ditolak oleh {provider_label}. {detail}".strip()
        raise ProviderError(msg, status_code=code, detail=detail) from e
    except urllib.error.URLError as e:
        raise ProviderError(
            f"Tidak bisa menghubungi {provider_label}. Periksa koneksi internet Anda.",
            status_code=503,
            detail=str(getattr(e, "reason", e))[:200],
        ) from e
    except TimeoutError as e:
        raise ProviderError(
            f"Koneksi ke {provider_label} melewati batas waktu. Coba lagi.",
            status_code=504,
            detail="timeout",
        ) from e

    if not raw.strip():
        return {}
    try:
        return json.loads(raw)
    except ValueError as e:
        raise ProviderError(
            f"Respons dari {provider_label} tidak dapat dibaca.",
            status_code=502,
            detail=raw[:200],
        ) from e


class WoopSocialService:
    def __init__(self, api_key: str, base_url: str = WOOPSOCIAL_BASE):
        self.api_key = (api_key or "").strip()
        self.base_url = base_url.rstrip("/")

    def _call(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, Any] | None = None,
        json_body: dict[str, Any] | None = None,
        files: list[tuple[str, Path]] | None = None,
        timeout: int = TIMEOUT,
    ) -> Any:
        if not self.api_key:
            raise ProviderError("API Key WoopSocial belum diisi.", status_code=400)
        url = self.base_url + path
        if params:
            clean = {k: v for k, v in params.items() if v not in (None, "")}
            if clean:
                url += "?" + urllib.parse.urlencode(clean)
        return _http_json(
            method,
            url,
            headers={"Authorization": f"Bearer {self.api_key}"},
            json_body=json_body,
            files=files,
            timeout=timeout,
            provider_label="WoopSocial",
        )

    def inspect_connection(self, project_id: str = "", default_project_name: str = "Autoclip Desk") -> dict[str, Any]:
        got = self._call("GET", "/projects")
        projects = got if isinstance(got, list) else (got.get("data") or [])
        chosen_id = project_id.strip()
        if not chosen_id:
            if projects:
                chosen_id = str(projects[0].get("id") or "")
            else:
                created = self._call("POST", "/projects", json_body={"name": default_project_name})
                chosen_id = str(
                    (created.get("id") if isinstance(created, dict) else "")
                    or (created.get("data", {}).get("id") if isinstance(created, dict) else "")
                )

        raw_accounts = self._call(
            "GET", "/social-accounts", params={"projectId": chosen_id} if chosen_id else None
        )
        acc_list = raw_accounts if isinstance(raw_accounts, list) else (raw_accounts.get("data") or [])
        normalized_accounts: list[dict[str, str]] = []
        platforms: set[str] = set()
        for acc in acc_list:
            if not isinstance(acc, dict):
                continue
            p = WOOP_FROM_PLATFORM.get(str(acc.get("platform") or "").upper())
            if not p:
                continue
            platforms.add(p)
            normalized_accounts.append(
                {
                    "id": str(acc.get("id") or ""),
                    "platform": p,
                    "handle": str(
                        acc.get("username")
                        or acc.get("name")
                        or acc.get("displayName")
                        or acc.get("handle")
                        or p.title()
                    ),
                }
            )
        return {
            "external_id": chosen_id,
            "connected_platforms": sorted(platforms),
            "social_accounts": normalized_accounts,
            "projects": [
                {"id": str(p.get("id") or ""), "name": str(p.get("name") or "Project")}
                for p in projects
                if isinstance(p, dict)
            ],
        }

    def get_connect_url(self, project_id: str, platform: str) -> str:
        target = WOOP_PLATFORMS.get(platform.lower(), platform.upper())
        got = self._call(
            "POST",
            "/social-accounts/authorization-url",
            json_body={"projectId": project_id, "platform": target},
        )
        if not isinstance(got, dict):
            return ""
        return str(got.get("url") or got.get("authorizationUrl") or "")

    def publish(
        self,
        *,
        video_path: Path,
        project_id: str,
        platforms: list[str],
        title: str,
        caption: str,
        tiktok_caption: str = "",
        instagram_caption: str = "",
        youtube_caption: str = "",
        scheduled_for: str = "",
        options: dict[str, Any] | None = None,
    ) -> PublishFanOut:
        opts = options or {}
        size = video_path.stat().st_size
        if size > WOOP_MAX_BYTES:
            mb = round(size / (1024 * 1024), 1)
            raise ProviderError(
                f"Ukuran video {mb} MB melebihi batas WoopSocial 100 MB. Kompres video terlebih dahulu atau gunakan Upload-Post.",
                status_code=413,
            )

        wanted = {p.lower() for p in platforms if p.lower() in WOOP_PLATFORMS}
        if not wanted:
            raise ProviderError("Pilih minimal satu platform tujuan.", status_code=400)

        raw_accounts = self._call(
            "GET", "/social-accounts", params={"projectId": project_id} if project_id else None
        )
        acc_list = raw_accounts if isinstance(raw_accounts, list) else (raw_accounts.get("data") or [])

        selected_ids = set(opts.get("social_account_ids") or [])
        matched_accounts: list[dict[str, Any]] = []
        for acc in acc_list:
            if not isinstance(acc, dict):
                continue
            pname = WOOP_FROM_PLATFORM.get(str(acc.get("platform") or "").upper())
            if pname not in wanted:
                continue
            if selected_ids and str(acc.get("id") or "") not in selected_ids:
                continue
            matched_accounts.append(acc)

        if not matched_accounts:
            raise ProviderError(
                "Akun TikTok atau Instagram belum terhubung di proyek WoopSocial ini. Hubungkan akun di halaman Akun Terhubung.",
                status_code=400,
            )

        uploaded = self._call(
            "POST",
            "/media",
            params={"projectId": project_id},
            files=[("file", video_path)],
            timeout=UPLOAD_TIMEOUT,
        )
        media_id = str(
            (uploaded.get("id") or uploaded.get("mediaId") or "")
            if isinstance(uploaded, dict)
            else ""
        )
        if not media_id:
            raise ProviderError("WoopSocial menerima video tetapi tidak mengembalikan ID media.", status_code=502)

        def _caption_for_platform(pname: str) -> str:
            if pname == "tiktok":
                raw = (tiktok_caption or caption or title).strip()
                return adapt_caption_handles_for_platform(raw, "tiktok")
            if pname == "instagram":
                raw = (instagram_caption or caption or title).strip()
                return adapt_caption_handles_for_platform(raw, "instagram")
            if pname == "youtube":
                raw = (youtube_caption or caption or title).strip()
                return adapt_caption_handles_for_platform(raw, "youtube")
            return (caption or tiktok_caption or instagram_caption or youtube_caption or title).strip()

        grouped_children: list[tuple[str, list[dict[str, Any]]]] = []
        group_index: dict[str, int] = {}
        for acc in matched_accounts:
            pname = WOOP_FROM_PLATFORM[str(acc["platform"]).upper()]
            child: dict[str, Any] = {
                "platform": acc["platform"],
                "socialAccountId": acc["id"],
            }
            if pname == "tiktok":
                child["postType"] = "VIDEO"
                child["privacyLevel"] = opts.get("tiktok_privacy") or "PUBLIC_TO_EVERYONE"
                child["allowComment"] = bool(opts.get("tiktok_allow_comment", True))
                child["allowDuet"] = bool(opts.get("tiktok_allow_duet", True))
                child["allowStitch"] = bool(opts.get("tiktok_allow_stitch", True))
                child["isYourBrand"] = False
                child["isBrandedContent"] = False
                child["autoAddMusic"] = False
            elif pname == "instagram":
                child["postType"] = "REEL"
            elif pname == "youtube":
                child["title"] = (title or caption or video_path.stem)[:100]
                child["privacy"] = opts.get("youtube_privacy") or "public"
            text_for_child = _caption_for_platform(pname)
            if text_for_child not in group_index:
                group_index[text_for_child] = len(grouped_children)
                grouped_children.append((text_for_child, []))
            grouped_children[group_index[text_for_child]][1].append(child)

        schedule_obj = (
            {"type": "SCHEDULE_FOR_LATER", "scheduledFor": scheduled_for}
            if scheduled_for
            else {"type": "PUBLISH_NOW"}
        )

        fanout = PublishFanOut(media_id=media_id)
        request_ids: list[str] = []
        for group_text, group_accounts in grouped_children:
            body: dict[str, Any] = {
                "content": [
                    {
                        "text": group_text,
                        "media": [{"type": "MEDIA_LIBRARY", "mediaId": media_id}],
                    }
                ],
                "schedule": schedule_obj,
                "socialAccounts": group_accounts,
            }
            created = self._call("POST", "/posts", json_body=body, timeout=UPLOAD_TIMEOUT)
            part = self._parse_post(created if isinstance(created, dict) else {})
            if part.request_id:
                request_ids.append(part.request_id)
            fanout.outcomes.extend(part.outcomes)

        fanout.request_id = ",".join(request_ids)
        present = {o.platform for o in fanout.outcomes}
        for acc in matched_accounts:
            p = WOOP_FROM_PLATFORM[str(acc["platform"]).upper()]
            if p not in present:
                fanout.outcomes.append(Outcome(platform=p, state="queued"))
                present.add(p)
        for missing in sorted(wanted - present):
            fanout.outcomes.append(
                Outcome(
                    platform=missing,
                    state="skipped",
                    error="Platform belum dihubungkan di WoopSocial.",
                )
            )
        fanout.outcomes.sort(key=lambda o: o.platform)
        return fanout

    def check_status(self, post_id: str) -> PublishFanOut:
        ids = [part.strip() for part in (post_id or "").split(",") if part.strip()]
        if not ids:
            raise ProviderError("ID kiriman tidak valid untuk permintaan API.", status_code=400)
        combined = PublishFanOut(request_id=",".join(ids))
        for pid in ids:
            got = self._call("GET", f"/posts/{_safe_id(pid)}")
            part = self._parse_post(got if isinstance(got, dict) else {})
            combined.outcomes.extend(part.outcomes)
        combined.outcomes.sort(key=lambda o: o.platform)
        return combined

    def cancel(self, post_id: str) -> dict[str, Any]:
        ids = [part.strip() for part in (post_id or "").split(",") if part.strip()]
        if not ids:
            raise ProviderError("ID kiriman tidak ditemukan untuk dibatalkan.", status_code=400)
        cancelled: list[str] = []
        not_found = 0
        for pid in ids:
            try:
                self._call("DELETE", f"/posts/{_safe_id(pid)}")
                cancelled.append(pid)
            except ProviderError as err:
                if err.status_code == 404:
                    not_found += 1
                    continue
                if err.status_code in (400, 409, 422):
                    raise ProviderError(
                        "Kiriman sudah mulai diproses atau tayang di WoopSocial sehingga tidak bisa dibatalkan.",
                        status_code=err.status_code,
                        detail=err.detail,
                    ) from err
                raise
        if not cancelled and not_found == len(ids):
            return {"cancelled_ids": [], "already_missing": True}
        return {"cancelled_ids": cancelled, "already_missing": False}

    @staticmethod
    def _parse_post(payload: dict[str, Any]) -> PublishFanOut:
        res = PublishFanOut(request_id=str(payload.get("id") or payload.get("postId") or ""))
        children = (
            payload.get("socialAccountPosts")
            or payload.get("socialAccounts")
            or payload.get("children")
            or []
        )
        for child in children if isinstance(children, list) else []:
            if not isinstance(child, dict):
                continue
            pname = WOOP_FROM_PLATFORM.get(str(child.get("platform") or "").upper())
            if not pname:
                continue
            raw_status = str(
                child.get("deliveryStatus") or child.get("status") or ""
            ).upper()
            if raw_status in ("PUBLISHED", "SUCCESS", "COMPLETED"):
                state = "published"
            elif raw_status in ("FAILED", "ERROR"):
                state = "failed"
            elif raw_status in ("NOT_STARTED", "SCHEDULED", "PENDING", "DRAFT", "QUEUED"):
                state = "queued"
            else:
                state = "processing"
            err = str(
                child.get("errorMessage")
                or child.get("error")
                or child.get("failureReason")
                or ""
            )[:300]
            res.outcomes.append(
                Outcome(
                    platform=pname,
                    state=state,
                    post_id=str(child.get("externalPostId") or child.get("id") or ""),
                    post_url=str(
                        child.get("externalPostUrl")
                        or child.get("permalink")
                        or child.get("url")
                        or ""
                    ),
                    error=err if state == "failed" else "",
                )
            )
        return res


class UploadPostService:
    def __init__(self, api_key: str, base_url: str = UPLOADPOST_BASE):
        self.api_key = (api_key or "").strip()
        self.base_url = base_url.rstrip("/")

    def _call(
        self,
        method: str,
        path: str,
        *,
        params: dict[str, Any] | None = None,
        json_body: dict[str, Any] | None = None,
        fields: list[tuple[str, str]] | None = None,
        files: list[tuple[str, Path]] | None = None,
        idempotency_key: str = "",
        timeout: int = TIMEOUT,
    ) -> dict[str, Any]:
        if not self.api_key:
            raise ProviderError("API Key Upload-Post belum diisi.", status_code=400)
        url = self.base_url + path
        if params:
            clean = {k: v for k, v in params.items() if v not in (None, "")}
            if clean:
                url += "?" + urllib.parse.urlencode(clean)
        headers = {"Authorization": f"Apikey {self.api_key}"}
        if idempotency_key:
            headers["Idempotency-Key"] = idempotency_key
        got = _http_json(
            method,
            url,
            headers=headers,
            json_body=json_body,
            fields=fields,
            files=files,
            timeout=timeout,
            provider_label="Upload-Post",
        )
        return got if isinstance(got, dict) else {"data": got}

    def inspect_connection(self, profile_name: str = "") -> dict[str, Any]:
        self._call("GET", "/api/uploadposts/me")
        profiles = self._call("GET", "/api/uploadposts/users").get("profiles") or []
        chosen = profile_name.strip()
        if not chosen:
            if profiles and isinstance(profiles[0], dict):
                chosen = str(profiles[0].get("username") or "autoclip-main")
            else:
                chosen = "autoclip-main"
                self._call("POST", "/api/uploadposts/users", json_body={"username": chosen})
                profiles = self._call("GET", "/api/uploadposts/users").get("profiles") or []
        elif not any(
            isinstance(p, dict) and str(p.get("username") or "") == chosen
            for p in profiles
        ):
            self._call("POST", "/api/uploadposts/users", json_body={"username": chosen})
            profiles = self._call("GET", "/api/uploadposts/users").get("profiles") or []

        found_platforms: set[str] = set()
        social_accounts: list[dict[str, str]] = []
        for prof in profiles:
            if not isinstance(prof, dict) or str(prof.get("username") or "") != chosen:
                continue
            for key in ("social_accounts", "accounts", "connections", "platforms"):
                val = prof.get(key)
                if isinstance(val, dict):
                    for k, v in val.items():
                        if v:
                            p = str(k).lower()
                            found_platforms.add(p)
                            handle = (
                                str(v.get("username") or v.get("name") or p.title())
                                if isinstance(v, dict)
                                else p.title()
                            )
                            social_accounts.append(
                                {"id": f"{chosen}:{p}", "platform": p, "handle": handle}
                            )
                elif isinstance(val, list):
                    for item in val:
                        if isinstance(item, str):
                            found_platforms.add(item.lower())
                            social_accounts.append(
                                {"id": f"{chosen}:{item.lower()}", "platform": item.lower(), "handle": item.title()}
                            )
                        elif isinstance(item, dict):
                            p = str(item.get("platform") or item.get("name") or "").lower()
                            if p:
                                found_platforms.add(p)
                                social_accounts.append(
                                    {
                                        "id": str(item.get("id") or f"{chosen}:{p}"),
                                        "platform": p,
                                        "handle": str(item.get("username") or item.get("handle") or p.title()),
                                    }
                                )
        return {
            "external_id": chosen,
            "connected_platforms": sorted(found_platforms),
            "social_accounts": social_accounts,
            "profiles": [
                str(p.get("username") or "") for p in profiles if isinstance(p, dict)
            ],
        }

    def get_connect_url(self, profile_name: str) -> str:
        got = self._call(
            "POST",
            "/api/uploadposts/users/generate-jwt",
            json_body={"username": profile_name},
        )
        return str(got.get("access_url") or "")

    def publish(
        self,
        *,
        video_path: Path,
        cover_path: Path | None,
        profile_name: str,
        platforms: list[str],
        title: str,
        caption: str,
        tiktok_caption: str = "",
        instagram_caption: str = "",
        youtube_caption: str = "",
        scheduled_for: str = "",
        options: dict[str, Any] | None = None,
        idempotency_key: str = "",
    ) -> PublishFanOut:
        opts = options or {}
        form: list[tuple[str, str]] = [
            ("user", profile_name),
            ("async_upload", "true"),
            ("title", title or caption or video_path.stem),
        ]
        for p in platforms:
            form.append(("platform[]", p.lower()))

        if scheduled_for:
            form.append(("scheduled_date", scheduled_for))

        if "tiktok" in platforms:
            form.append(("tiktok_title", adapt_caption_handles_for_platform(tiktok_caption or caption or title, "tiktok")))
            form.append(("privacy_level", str(opts.get("tiktok_privacy") or "PUBLIC_TO_EVERYONE")))
            if not opts.get("tiktok_allow_comment", True):
                form.append(("disable_comment", "true"))
            if not opts.get("tiktok_allow_duet", True):
                form.append(("disable_duet", "true"))
            if not opts.get("tiktok_allow_stitch", True):
                form.append(("disable_stitch", "true"))
            if opts.get("first_comment"):
                form.append(("tiktok_first_comment", str(opts["first_comment"])))

        if "instagram" in platforms:
            form.append(("instagram_title", adapt_caption_handles_for_platform(instagram_caption or caption or title, "instagram")))
            form.append(("media_type", "REELS"))
            form.append(
                (
                    "share_to_feed",
                    "true" if opts.get("instagram_share_to_feed", True) else "false",
                )
            )
            if opts.get("first_comment"):
                form.append(("instagram_first_comment", str(opts["first_comment"])))

        if "youtube" in platforms:
            form.append(("youtube_title", (title or caption or video_path.stem)[:100]))
            form.append(("youtube_description", adapt_caption_handles_for_platform(youtube_caption or caption or tiktok_caption or "", "youtube")))
            form.append(("privacyStatus", str(opts.get("youtube_privacy") or "public")))

        files: list[tuple[str, Path]] = [("video", video_path)]
        if cover_path and cover_path.is_file():
            files.append(("thumbnail", cover_path))

        got = self._call(
            "POST",
            "/api/upload",
            fields=form,
            files=files,
            idempotency_key=idempotency_key,
            timeout=UPLOAD_TIMEOUT,
        )
        fanout = self._parse_results(got)
        if not fanout.outcomes:
            fanout.outcomes = [Outcome(platform=p.lower(), state="queued") for p in platforms]
        return fanout

    def check_status(self, request_id: str) -> PublishFanOut:
        got = self._call(
            "GET", "/api/uploadposts/status", params={"request_id": request_id}
        )
        fanout = self._parse_results(got)
        if not fanout.request_id:
            fanout.request_id = request_id
        return fanout

    def retry(self, request_id: str) -> PublishFanOut:
        got = self._call(
            "POST", "/api/uploadposts/posts/retry", json_body={"request_id": request_id}
        )
        fanout = self._parse_results(got)
        if not fanout.request_id:
            fanout.request_id = request_id
        return fanout

    def cancel(self, request_id: str) -> dict[str, Any]:
        clean = (request_id or "").strip()
        if not clean:
            raise ProviderError("ID jadwal Upload-Post tidak ditemukan untuk dibatalkan.", status_code=400)
        try:
            self._call("DELETE", f"/api/uploadposts/schedule/{_safe_id(clean)}")
        except ProviderError as err:
            if err.status_code == 404:
                return {"cancelled_ids": [], "already_missing": True}
            if err.status_code in (400, 409, 422):
                raise ProviderError(
                    "Jadwal kiriman sudah diproses atau tayang di Upload-Post sehingga tidak bisa dibatalkan.",
                    status_code=err.status_code,
                    detail=err.detail,
                ) from err
            raise
        return {"cancelled_ids": [clean], "already_missing": False}

    @staticmethod
    def _parse_results(payload: dict[str, Any]) -> PublishFanOut:
        res = PublishFanOut(
            request_id=str(payload.get("request_id") or payload.get("job_id") or "")
        )
        raw = payload.get("results")
        items: list[tuple[str, Any]] = []
        if isinstance(raw, dict):
            items = [(str(k).lower(), v) for k, v in raw.items()]
        elif isinstance(raw, list):
            for entry in raw:
                if isinstance(entry, dict):
                    items.append((str(entry.get("platform") or "").lower(), entry))

        for platform, entry in items:
            if not platform:
                continue
            if not isinstance(entry, dict):
                res.outcomes.append(
                    Outcome(platform=platform, state="failed", error=str(entry)[:300])
                )
                continue
            if entry.get("skipped"):
                res.outcomes.append(
                    Outcome(
                        platform=platform,
                        state="skipped",
                        error=str(entry.get("reason") or "Platform belum terhubung.")[:300],
                    )
                )
                continue
            post_id = ""
            for key in ("post_id", "video_id", "publish_id", "container_id", "id"):
                if entry.get(key):
                    post_id = str(entry[key])
                    break
            status = str(entry.get("status") or "").lower()
            success = entry.get("success")
            if success is False or status == "failed":
                state = "failed"
            elif success is True or status in ("completed", "publish_success", "success"):
                state = "published"
            elif status in ("queued", "pending", "scheduled"):
                state = "queued"
            else:
                state = "processing"
            res.outcomes.append(
                Outcome(
                    platform=platform,
                    state=state,
                    post_id=post_id,
                    post_url=str(entry.get("url") or entry.get("post_url") or ""),
                    error=str(entry.get("error") or entry.get("message") or "")[:300]
                    if state == "failed"
                    else "",
                )
            )
        res.outcomes.sort(key=lambda o: o.platform)
        return res

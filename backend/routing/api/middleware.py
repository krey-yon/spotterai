from __future__ import annotations

import json
import os
import threading
import time
import urllib.parse
import urllib.request
from collections.abc import Callable

from django.http import HttpRequest, HttpResponse

_NOTIFY_TIMEOUT_SECONDS = 5
_THROTTLE_SECONDS = 5
_IGNORED_PATH_PREFIXES = ("/api/health",)
_IGNORED_METHODS = {"OPTIONS"}
_LOOPBACK_ADDRESSES = {"127.0.0.1", "::1", "localhost"}

_recent_notifications: dict[str, float] = {}
_recent_lock = threading.Lock()


class SecurityHeadersMiddleware:
    """Attach baseline framing and Content-Security-Policy response headers."""

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]) -> None:
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        response = self.get_response(request)
        response.setdefault("Content-Security-Policy", "frame-ancestors 'self'")
        response.setdefault("X-Frame-Options", "DENY")
        return response


def _client_ip(request: HttpRequest) -> str:
    forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR", "")
    if forwarded_for:
        return forwarded_for.split(",")[0].strip()
    return request.META.get("REMOTE_ADDR", "")


def _should_notify(request: HttpRequest) -> bool:
    if request.method in _IGNORED_METHODS:
        return False
    path = request.path or "/"
    return not path.startswith(_IGNORED_PATH_PREFIXES)


def _is_throttled(key: str) -> bool:
    now = time.monotonic()
    with _recent_lock:
        last_seen = _recent_notifications.get(key)
        if last_seen is not None and now - last_seen < _THROTTLE_SECONDS:
            return True
        if len(_recent_notifications) > 512:
            _recent_notifications.clear()
        _recent_notifications[key] = now
    return False


def _format_message(request: HttpRequest, ip: str, status_code: int) -> str:
    agent = (request.META.get("HTTP_USER_AGENT") or "unknown agent")[:120]
    referer = request.META.get("HTTP_REFERER", "")
    lines = [f"{request.method} {request.path} -> {status_code} from {ip}", agent]
    if referer:
        lines.append(f"referer: {referer[:120]}")
    return "\n".join(lines)


def _notification_targets_configured() -> bool:
    return bool(
        os.getenv("VISIT_NOTIFY_NTFY_TOPIC", "").strip()
        or os.getenv("VISIT_NOTIFY_WEBHOOK_URL", "").strip()
    )


def _post_ntfy(topic: str, message: str) -> None:
    url = f"https://ntfy.sh/{urllib.parse.quote(topic, safe='')}"
    request = urllib.request.Request(
        url,
        data=message.encode("utf-8"),
        headers={"Title": "SpotterAI visit", "Tags": "truck"},
    )
    urllib.request.urlopen(request, timeout=_NOTIFY_TIMEOUT_SECONDS).close()


def _post_webhook(webhook_url: str, message: str) -> None:
    payload = json.dumps({"content": message, "text": message}).encode("utf-8")
    request = urllib.request.Request(
        webhook_url, data=payload, headers={"Content-Type": "application/json"}
    )
    urllib.request.urlopen(request, timeout=_NOTIFY_TIMEOUT_SECONDS).close()


def _send_notifications(message: str) -> None:
    topic = os.getenv("VISIT_NOTIFY_NTFY_TOPIC", "").strip()
    if topic:
        try:
            _post_ntfy(topic, message)
        except Exception:
            pass
    webhook_url = os.getenv("VISIT_NOTIFY_WEBHOOK_URL", "").strip()
    if webhook_url:
        try:
            _post_webhook(webhook_url, message)
        except Exception:
            pass


def _dispatch(message: str) -> None:
    threading.Thread(target=_send_notifications, args=(message,), daemon=True).start()


class VisitNotificationMiddleware:
    """Push a best-effort notification for each real visitor request.

    Delivery targets are optional environment settings: an ntfy topic
    (VISIT_NOTIFY_NTFY_TOPIC) and/or a generic JSON webhook
    (VISIT_NOTIFY_WEBHOOK_URL). With neither configured this middleware is a
    no-op. Sending happens on a daemon thread after the response, so the
    request is never delayed or failed by the notification path.
    """

    def __init__(self, get_response: Callable[[HttpRequest], HttpResponse]) -> None:
        self.get_response = get_response

    def __call__(self, request: HttpRequest) -> HttpResponse:
        response = self.get_response(request)
        try:
            if _notification_targets_configured() and _should_notify(request):
                ip = _client_ip(request)
                key = f"{ip}:{request.path}"
                if ip not in _LOOPBACK_ADDRESSES and not _is_throttled(key):
                    _dispatch(_format_message(request, ip, response.status_code))
        except Exception:
            pass
        return response

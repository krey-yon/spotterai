from __future__ import annotations

from unittest.mock import patch

import pytest
from django.http import HttpResponse
from django.test import RequestFactory

from routing.api import middleware


def _ok_response() -> HttpResponse:
    return HttpResponse(status=200)


@pytest.fixture(autouse=True)
def clear_throttle_state() -> None:
    middleware._recent_notifications.clear()
    yield
    middleware._recent_notifications.clear()


@pytest.fixture
def factory() -> RequestFactory:
    return RequestFactory()


def _visitor_request(factory: RequestFactory):
    return factory.post(
        "/api/route-analyses/",
        REMOTE_ADDR="10.0.8.2",
        HTTP_X_FORWARDED_FOR="203.0.113.7, 10.0.8.2",
        HTTP_USER_AGENT="Mozilla/5.0 test browser",
    )


def _run_middleware(request) -> HttpResponse:
    return middleware.VisitNotificationMiddleware(lambda _request: _ok_response())(request)


def test_health_and_options_requests_are_ignored(factory: RequestFactory) -> None:
    assert not middleware._should_notify(factory.get("/api/health/"))
    assert not middleware._should_notify(factory.options("/api/route-analyses/"))
    assert middleware._should_notify(factory.post("/api/route-analyses/"))


def test_client_ip_prefers_forwarded_for(factory: RequestFactory) -> None:
    assert middleware._client_ip(_visitor_request(factory)) == "203.0.113.7"


def test_client_ip_falls_back_to_remote_addr(factory: RequestFactory) -> None:
    request = factory.get("/api/schema/", REMOTE_ADDR="198.51.100.9")
    assert middleware._client_ip(request) == "198.51.100.9"


def test_throttle_blocks_repeat_key_within_window() -> None:
    key = "203.0.113.7:/api/route-analyses/"
    assert not middleware._is_throttled(key)
    assert middleware._is_throttled(key)
    assert not middleware._is_throttled("203.0.113.8:/api/route-analyses/")


def test_middleware_dispatches_for_visitor(factory: RequestFactory, monkeypatch) -> None:
    monkeypatch.setenv("VISIT_NOTIFY_NTFY_TOPIC", "spotter-test-topic")
    dispatched: list[str] = []
    monkeypatch.setattr(middleware, "_dispatch", dispatched.append)

    response = _run_middleware(_visitor_request(factory))

    assert response.status_code == 200
    assert len(dispatched) == 1
    assert "POST /api/route-analyses/" in dispatched[0]
    assert "203.0.113.7" in dispatched[0]


def test_middleware_skips_loopback_clients(factory: RequestFactory, monkeypatch) -> None:
    monkeypatch.setenv("VISIT_NOTIFY_NTFY_TOPIC", "spotter-test-topic")
    dispatched: list[str] = []
    monkeypatch.setattr(middleware, "_dispatch", dispatched.append)

    _run_middleware(factory.get("/api/schema/", REMOTE_ADDR="127.0.0.1"))

    assert dispatched == []


def test_middleware_is_noop_without_targets(factory: RequestFactory, monkeypatch) -> None:
    monkeypatch.delenv("VISIT_NOTIFY_NTFY_TOPIC", raising=False)
    monkeypatch.delenv("VISIT_NOTIFY_WEBHOOK_URL", raising=False)
    dispatched: list[str] = []
    monkeypatch.setattr(middleware, "_dispatch", dispatched.append)

    _run_middleware(_visitor_request(factory))

    assert dispatched == []


def test_notification_payloads_are_sent(monkeypatch) -> None:
    monkeypatch.setenv("VISIT_NOTIFY_NTFY_TOPIC", "spotter-test-topic")
    monkeypatch.setenv("VISIT_NOTIFY_WEBHOOK_URL", "https://example.invalid/hook")
    with (
        patch.object(middleware, "_post_ntfy") as post_ntfy,
        patch.object(middleware, "_post_webhook") as post_webhook,
    ):
        middleware._send_notifications("visit happened")
    post_ntfy.assert_called_once_with("spotter-test-topic", "visit happened")
    post_webhook.assert_called_once_with("https://example.invalid/hook", "visit happened")

from datetime import datetime

import pytest

from app.models import Alert
from app.simulators.generator import generate_tick


def test_clean_startup_and_readiness(client):
    assert client.get("/health").json()["status"] == "ok"
    services = client.get("/services/").json()
    assert len(services) == 4
    assert services[0]["last_heartbeat"].endswith("+00:00")
    summary = client.get("/services/summary").json()
    assert summary["total_services"] == 4
    assert summary["healthy_count"] + summary["degraded_count"] + summary["down_count"] == 4
    settings = client.get("/settings").json()
    assert settings["data_source"] == "synthetic"
    assert "database_url" not in settings


@pytest.mark.parametrize("path", ["/services/missing", "/metrics/missing", "/metrics/missing/latest", "/logs/missing"])
def test_unknown_service_returns_404(client, path):
    assert client.get(path).status_code == 404


@pytest.mark.parametrize("path", ["/metrics/auth-service?limit=0", "/logs/auth-service?limit=1001", "/logs/auth-service?level=DEBUG", "/alerts/?limit=501", "/alerts/?offset=-1", "/alerts/recent?limit=0"])
def test_invalid_queries_are_rejected(client, path):
    assert client.get(path).status_code == 422


def test_metrics_have_ids_utc_and_latest_order(client, db):
    generate_tick(db, datetime(2026, 1, 1))
    generate_tick(db, datetime(2026, 1, 1, 0, 0, 3))
    metrics = client.get("/metrics/auth-service?limit=1").json()
    assert len(metrics) == 1
    assert isinstance(metrics[0]["id"], int)
    assert metrics[0]["timestamp"] == "2026-01-01T00:00:03+00:00"
    assert client.get("/metrics/auth-service/latest").json() == metrics[0]
    assert client.get("/logs/auth-service?level=INFO").json()[0]["level"] == "INFO"


def test_latest_metrics_without_samples_is_null(client):
    assert client.get("/metrics/auth-service/latest").json() is None


def test_alert_acknowledgement_is_idempotent_and_paginated(client, db):
    for index in range(3):
        db.add(Alert(id=f"alert-{index}", service_id="auth-service", metric="cpu", severity="high", message="CPU", triggered_at=datetime(2026, 1, 1, 0, 0, index)))
    db.commit()
    page = client.get("/alerts/?limit=1&offset=1").json()
    assert [alert["id"] for alert in page] == ["alert-1"]
    first = client.post("/alerts/alert-1/acknowledge").json()
    second = client.post("/alerts/alert-1/acknowledge").json()
    assert first == second
    assert first["acknowledged"] and first["resolved_at"].endswith("+00:00")
    assert len(client.get("/alerts/?only_open=true").json()) == 2
    assert client.get("/services/summary").json()["open_alerts_count"] == 2
    assert client.post("/alerts/missing/acknowledge").status_code == 404


def test_cors_allows_configured_origin_only(client):
    headers = {"Origin": "http://localhost:5173", "Access-Control-Request-Method": "POST"}
    response = client.options("/alerts/any/acknowledge", headers=headers)
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    headers["Origin"] = "https://untrusted.example"
    assert "access-control-allow-origin" not in client.options("/alerts/any/acknowledge", headers=headers).headers


def test_health_reports_database_failure(client, monkeypatch):
    from sqlalchemy.exc import OperationalError
    from sqlalchemy.orm import Session
    def fail(*_args, **_kwargs):
        raise OperationalError("SELECT 1", {}, RuntimeError("offline"))
    monkeypatch.setattr(Session, "execute", fail)
    assert client.get("/health").status_code == 503


def test_dead_simulator_is_not_reported_healthy(client, monkeypatch):
    from dataclasses import replace
    from app import main
    monkeypatch.setattr(main, "settings", replace(main.settings, simulator_enabled=True))
    assert client.get("/health").status_code == 503

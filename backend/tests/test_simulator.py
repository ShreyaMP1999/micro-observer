import asyncio
from dataclasses import replace
from datetime import datetime, timedelta
from itertools import cycle
from unittest.mock import patch

from fastapi.testclient import TestClient

from app.time import utc_now
from app import main
from app.database import SessionLocal
from app.models import Alert, Log, MetricSample, Service
from app.simulators import generator


def test_bootstrap_is_idempotent(db):
    generator._bootstrap_services(db)
    assert db.query(Service).count() == 4


def test_alerts_deduplicate_recover_and_reopen(db):
    now = utc_now()
    with patch.object(generator.random, "uniform", side_effect=cycle([95, 70, 100, 9])):
        generator.generate_tick(db, now)
        generator.generate_tick(db, now + timedelta(seconds=3))
    assert db.query(Alert).filter(Alert.resolved_at.is_(None)).count() == 8
    assert db.query(MetricSample).count() == 8
    with patch.object(generator.random, "uniform", side_effect=cycle([30, 50, 100, 0])):
        generator.generate_tick(db, now + timedelta(seconds=6))
    assert db.query(Alert).filter(Alert.resolved_at.is_(None)).count() == 0
    with patch.object(generator.random, "uniform", side_effect=cycle([95, 70, 100, 9])):
        generator.generate_tick(db, now + timedelta(seconds=9))
    assert db.query(Alert).filter(Alert.resolved_at.is_(None)).count() == 8
    assert db.query(Alert).count() == 16


def test_retention_keeps_active_alerts(db):
    now = utc_now()
    old = now - timedelta(hours=48)
    generator.generate_tick(db, old)
    db.add(Alert(id="active", service_id="auth-service", metric="cpu", severity="high", message="active", triggered_at=old))
    db.add(Alert(id="resolved", service_id="auth-service", metric="cpu", severity="high", message="old", triggered_at=old, resolved_at=old))
    db.commit()
    generator.prune_history(db, now)
    db.commit()
    assert db.query(MetricSample).count() == 0
    assert db.query(Log).count() == 0
    assert db.get(Alert, "active") is not None
    assert db.get(Alert, "resolved") is None


def test_startup_seeds_samples_and_shutdown_awaits_worker(monkeypatch):
    monkeypatch.setattr(main, "settings", replace(main.settings, simulator_enabled=True, simulator_interval_seconds=0.01))
    with TestClient(main.app) as client:
        assert client.get("/health").status_code == 200
        assert client.get("/metrics/auth-service/latest").json()["id"] > 0
        task = main.app.state.simulator_task
        assert not task.done()
    assert task.cancelled()


def test_generator_recovers_from_tick_failure():
    calls = []
    def tick():
        calls.append(1)
        if len(calls) == 1:
            raise RuntimeError("temporary database failure")
    async def scenario():
        with patch.object(generator, "run_tick", side_effect=tick):
            task = asyncio.create_task(generator.metrics_generator_loop(0.001))
            for _ in range(100):
                if len(calls) >= 2:
                    break
                await asyncio.sleep(0.002)
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
        assert len(calls) >= 2
    asyncio.run(scenario())


def test_failed_tick_rolls_back_and_closes_session():
    from unittest.mock import MagicMock
    session = MagicMock()
    session.__enter__.return_value = session
    with patch.object(generator, "SessionLocal", return_value=session), patch.object(generator, "generate_tick", side_effect=RuntimeError("write failed")):
        import pytest
        with pytest.raises(RuntimeError, match="write failed"):
            generator.run_tick()
    session.rollback.assert_called_once()
    session.__exit__.assert_called_once()

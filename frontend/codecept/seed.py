"""Create predictable browser and API fixtures in the runner's temporary database."""
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

NOW = datetime(2025, 1, 2, 12, tzinfo=timezone.utc)


def seed(database: Path):
    database.touch(exist_ok=False)
    os.environ["DATABASE_URL"] = f"sqlite:///{database.resolve()}"

    from app.database import SessionLocal, engine
    from app.main import initialize_database
    from app.models import Alert, Log, MetricSample, Service

    initialize_database()
    with SessionLocal.begin() as db:
        db.get(Service, "auth-service").status = "degraded"
        db.get(Service, "payments-service").status = "down"

        for minutes_ago, cpu in [(1, 78.5), (2, 31.0)]:
            db.add(MetricSample(
                service_id="auth-service", timestamp=NOW - timedelta(minutes=minutes_ago),
                cpu_usage=cpu, memory_usage=41.2, request_rate=97.3, error_rate=2.5,
            ))

        db.add_all([
            Log(
                id="auth-warn", service_id="auth-service", timestamp=NOW,
                level="WARN", message="Authentication latency elevated",
            ),
            Log(
                id="auth-info", service_id="auth-service", timestamp=NOW - timedelta(minutes=1),
                level="INFO", message="Authentication health check completed",
            ),
            Alert(
                id="auth-cpu-open", service_id="auth-service", metric="cpu",
                severity="high", message="Auth CPU threshold exceeded", triggered_at=NOW,
            ),
            Alert(
                id="payments-error-open", service_id="payments-service", metric="errorRate",
                severity="critical", message="Payments error threshold exceeded",
                triggered_at=NOW - timedelta(minutes=1),
            ),
        ])
        for index in range(1, 26):
            db.add(Alert(
                id=f"recovered-{index:02}", service_id="auth-service", metric="cpu",
                severity="medium", message=f"Recovered CPU incident {index:02}",
                triggered_at=NOW - timedelta(hours=1, minutes=index),
                resolved_at=NOW - timedelta(minutes=index),
            ))

    engine.dispose()


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("Usage: seed.py <new SQLite path>")
    seed(Path(sys.argv[1]))

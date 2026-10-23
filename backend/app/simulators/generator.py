"""Synthetic telemetry with bounded history and one open alert per condition."""
import asyncio
import logging
import random
from datetime import datetime, timedelta
from uuid import uuid4

from sqlalchemy.orm import Session

from ..config import settings
from ..time import utc_now
from ..database import SessionLocal
from ..models import Service, MetricSample, Log, Alert

logger = logging.getLogger(__name__)
SERVICE_DEFS = [
    ("auth-service", "Auth Service", "Platform Team"),
    ("payments-service", "Payments Service", "Payments Team"),
    ("notifications-service", "Notifications Service", "Messaging Team"),
    ("analytics-service", "Analytics Service", "Data Team"),
]
CPU_ALERT_THRESHOLD = 85.0
ERROR_RATE_ALERT_THRESHOLD = 5.0


def _bootstrap_services(db: Session) -> None:
    for sid, name, owner in SERVICE_DEFS:
        if db.get(Service, sid) is None:
            db.add(Service(id=sid, name=name, owner=owner, status="healthy",
                           uptime_percentage=100.0, last_heartbeat=utc_now()))
    db.commit()


def update_alert(db: Session, service_id: str, metric: str, breached: bool,
                 severity: str, now: datetime) -> None:
    alerts = db.query(Alert).filter(
        Alert.service_id == service_id, Alert.metric == metric,
        Alert.resolved_at.is_(None),
    ).all()
    if not breached:
        for alert in alerts:
            alert.resolved_at = now
    elif alerts:
        alerts[0].severity = severity
        # Collapse duplicate incidents left by older versions.
        for duplicate in alerts[1:]:
            duplicate.resolved_at = now
    else:
        db.add(Alert(id=str(uuid4()), service_id=service_id, metric=metric,
                     severity=severity, message=f"{metric} threshold breached",
                     triggered_at=now, acknowledged=False))


def prune_history(db: Session, now: datetime) -> None:
    cutoff = now - timedelta(hours=settings.retention_hours)
    for model, column in ((MetricSample, MetricSample.timestamp), (Log, Log.timestamp)):
        db.query(model).filter(column < cutoff).delete(synchronize_session=False)
    # Keep active incidents until they recover or are acknowledged.
    db.query(Alert).filter(Alert.resolved_at < cutoff).delete(synchronize_session=False)


def generate_tick(db: Session, now: datetime | None = None) -> None:
    now = now or utc_now()
    for svc in db.query(Service).all():
        cpu = random.uniform(5, 95)
        memory = random.uniform(30, 95)
        requests = random.uniform(5, 200)
        errors = random.uniform(0, 10)
        db.add(MetricSample(service_id=svc.id, timestamp=now, cpu_usage=cpu,
                            memory_usage=memory, request_rate=requests, error_rate=errors))
        svc.last_heartbeat = now
        if cpu > 90 or errors > 8:
            svc.status = "down"
            svc.uptime_percentage = max(svc.uptime_percentage - 0.1, 90.0)
        elif cpu > 75 or errors > 4:
            svc.status = "degraded"
            svc.uptime_percentage = max(svc.uptime_percentage - 0.05, 90.0)
        else:
            svc.status = "healthy"
            svc.uptime_percentage = min(svc.uptime_percentage + 0.02, 100.0)
        db.add(Log(id=str(uuid4()), service_id=svc.id, timestamp=now, level="INFO",
                   message=f"Service {svc.name} handled {requests:.1f} req/sec."))
        if errors > 0:
            db.add(Log(id=str(uuid4()), service_id=svc.id, timestamp=now,
                       level="ERROR" if errors > 4 else "WARN",
                       message=f"Error rate: {errors:.2f} errors/min"))
        update_alert(db, svc.id, "cpu", cpu > CPU_ALERT_THRESHOLD,
                     "high" if cpu > 90 else "medium", now)
        update_alert(db, svc.id, "errorRate", errors > ERROR_RATE_ALERT_THRESHOLD,
                     "high" if errors > 8 else "medium", now)
    prune_history(db, now)
    db.commit()


def run_tick() -> None:
    with SessionLocal() as db:
        try:
            generate_tick(db)
        except Exception:
            db.rollback()
            raise


async def metrics_generator_loop(poll_interval_seconds: float = 3) -> None:
    while True:
        await asyncio.sleep(poll_interval_seconds)
        # Run blocking SQLite work off the event loop; finish an active transaction
        # before shutdown disposes the engine.
        work = asyncio.create_task(asyncio.to_thread(run_tick))
        try:
            await asyncio.shield(work)
        except asyncio.CancelledError:
            try:
                await work
            except Exception:
                logger.exception("Simulator tick failed during shutdown")
            raise
        except Exception:
            logger.exception("Simulator tick failed; retrying next interval")

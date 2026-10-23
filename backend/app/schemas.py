from datetime import datetime, timezone
from typing import Annotated
from enum import Enum
from pydantic import BaseModel, ConfigDict, PlainSerializer


UtcTimestamp = Annotated[datetime, PlainSerializer(
    lambda value: (value.replace(tzinfo=timezone.utc) if value.tzinfo is None
                   else value.astimezone(timezone.utc)).isoformat(),
    return_type=str, when_used="json",
)]


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class ServiceStatus(str, Enum):
    healthy = "healthy"
    degraded = "degraded"
    down = "down"


class Service(ORMModel):
    id: str
    name: str
    owner: str | None = None
    status: ServiceStatus
    uptime_percentage: float
    last_heartbeat: UtcTimestamp


class MetricSnapshot(ORMModel):
    id: int
    service_id: str
    timestamp: UtcTimestamp
    cpu_usage: float
    memory_usage: float
    request_rate: float
    error_rate: float


class LogLevel(str, Enum):
    info = "INFO"
    warn = "WARN"
    error = "ERROR"


class LogEntry(ORMModel):
    id: str
    service_id: str
    timestamp: UtcTimestamp
    level: LogLevel
    message: str
    trace_id: str | None = None


class AlertSeverity(str, Enum):
    low = "low"
    medium = "medium"
    high = "high"
    critical = "critical"


class Alert(ORMModel):
    id: str
    service_id: str
    metric: str
    severity: AlertSeverity
    message: str
    triggered_at: UtcTimestamp
    resolved_at: UtcTimestamp | None = None
    acknowledged: bool = False


class ServiceHealthSummary(ORMModel):
    total_services: int
    healthy_count: int
    degraded_count: int
    down_count: int
    open_alerts_count: int

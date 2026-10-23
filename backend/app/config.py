"""Runtime configuration; environment variables are read when the process starts."""
import os
from dataclasses import dataclass, field
from pathlib import Path


def positive_number(name: str, default: str) -> float:
    value = float(os.getenv(name, default))
    if not 0 < value < float("inf"):
        raise ValueError(f"{name} must be a finite positive number")
    return value


@dataclass(frozen=True)
class Settings:
    database_url: str = field(default_factory=lambda: os.getenv(
        "DATABASE_URL", f"sqlite:///{Path(__file__).resolve().parent.parent / 'micro_observer.db'}"))
    cors_origins: tuple[str, ...] = field(default_factory=lambda: tuple(
        origin.strip() for origin in os.getenv(
            "CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173"
        ).split(",") if origin.strip()))
    simulator_enabled: bool = field(default_factory=lambda: os.getenv(
        "SIMULATOR_ENABLED", "true").lower() in {"1", "true", "yes"})
    simulator_interval_seconds: float = field(default_factory=lambda: positive_number(
        "SIMULATOR_INTERVAL_SECONDS", "3"))
    retention_hours: float = field(default_factory=lambda: positive_number("RETENTION_HOURS", "24"))


settings = Settings()

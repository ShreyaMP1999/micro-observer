"""SQLite stores naive UTC; API schemas attach the UTC offset when serializing."""
from datetime import datetime, timezone


def utc_now() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)

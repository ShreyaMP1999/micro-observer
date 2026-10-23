import asyncio
from contextlib import asynccontextmanager, suppress

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from .config import settings
from .database import engine, Base, SessionLocal
from .deps import get_db
from .routers import services, metrics, logs, alerts
from .simulators.generator import _bootstrap_services, metrics_generator_loop, run_tick


def initialize_database():
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        _bootstrap_services(db)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await asyncio.to_thread(initialize_database)
    task = None
    if settings.simulator_enabled:
        await asyncio.to_thread(run_tick)
        task = asyncio.create_task(metrics_generator_loop(settings.simulator_interval_seconds))
    app.state.simulator_task = task
    try:
        yield
    finally:
        if task is not None:
            task.cancel()
            with suppress(asyncio.CancelledError):
                await task
        engine.dispose()


app = FastAPI(title="Micro Observer API", version="0.2.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)
app.include_router(services.router, prefix="/services", tags=["services"])
app.include_router(metrics.router, prefix="/metrics", tags=["metrics"])
app.include_router(logs.router, prefix="/logs", tags=["logs"])
app.include_router(alerts.router, prefix="/alerts", tags=["alerts"])


@app.get("/health")
def health_check(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError as exc:
        raise HTTPException(status_code=503, detail="Database unavailable") from exc
    task = getattr(app.state, "simulator_task", None)
    if settings.simulator_enabled and (task is None or task.done()):
        raise HTTPException(status_code=503, detail="Simulator unavailable")
    return {"status": "ok", "simulator_enabled": settings.simulator_enabled}


@app.get("/settings")
def runtime_settings():
    return {
        "simulator_enabled": settings.simulator_enabled,
        "simulator_interval_seconds": settings.simulator_interval_seconds,
        "retention_hours": settings.retention_hours,
        "data_source": "synthetic",
    }

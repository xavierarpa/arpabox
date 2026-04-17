"""FastAPI application factory for ArpaBox Cockpit."""

from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from .api import health, config, logs, tools, dashboard, accounts, backtest, pines, simulator
from .core.config import get_settings

VERSION = "0.1.0"


def create_app() -> FastAPI:
    settings = get_settings()

    app = FastAPI(
        title="ArpaBox Cockpit",
        version=VERSION,
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # --- Routers ---
    app.include_router(health.router, prefix="/api")
    app.include_router(dashboard.router, prefix="/api")
    app.include_router(config.router, prefix="/api/config")
    app.include_router(logs.router, prefix="/api/logs")
    app.include_router(tools.router, prefix="/api")
    app.include_router(accounts.router, prefix="/api")
    app.include_router(backtest.router, prefix="/api")
    app.include_router(pines.router, prefix="/api")
    app.include_router(simulator.router, prefix="/api")

    # Serve Angular build in production (if dist exists)
    dist_path = Path(__file__).resolve().parent.parent / "frontend" / "dist" / "frontend" / "browser"
    if dist_path.is_dir():
        app.mount("/", StaticFiles(directory=str(dist_path), html=True), name="static")

    return app


app = create_app()

"""Configuration API — read/write arpabox.toml."""

import logging
import os
import shutil
import subprocess
import tomllib
from datetime import datetime, timezone
from importlib.metadata import version as pkg_version
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ..core.config import get_settings

router = APIRouter(tags=["config"])
logger = logging.getLogger(__name__)


@router.get("")
async def get_config() -> dict[str, Any]:
    """Return full arpabox.toml as JSON."""
    settings = get_settings()
    toml_path = settings.workspace_root / "arpabox.toml"
    if not toml_path.exists():
        raise HTTPException(status_code=404, detail="arpabox.toml not found")
    with open(toml_path, "rb") as f:
        return tomllib.load(f)


@router.get("/raw")
async def get_config_raw() -> dict[str, str]:
    """Return raw arpabox.toml text for the Monaco editor."""
    settings = get_settings()
    toml_path = settings.workspace_root / "arpabox.toml"
    if not toml_path.exists():
        raise HTTPException(status_code=404, detail="arpabox.toml not found")
    return {"content": toml_path.read_text(encoding="utf-8")}


@router.put("/raw")
async def save_config_raw(body: dict[str, str]) -> dict[str, str]:
    """Save raw TOML content. Validates syntax before writing."""
    content = body.get("content", "")
    if not content.strip():
        raise HTTPException(status_code=400, detail="Empty content")

    # Validate TOML syntax
    try:
        tomllib.loads(content)
    except tomllib.TOMLDecodeError as e:
        raise HTTPException(status_code=422, detail=f"Invalid TOML: {e}")

    settings = get_settings()
    toml_path = settings.workspace_root / "arpabox.toml"

    # Backup before overwrite
    if toml_path.exists():
        backup_dir = settings.workspace_root / ".config-backups"
        backup_dir.mkdir(exist_ok=True)
        ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
        shutil.copy2(toml_path, backup_dir / f"arpabox_{ts}.toml")

    toml_path.write_text(content, encoding="utf-8")
    return {"status": "saved"}


# ── Environment check ───────────────────────────────────────────


class _EnvItem(BaseModel):
    name: str
    status: str  # "ok" | "warn" | "error"
    detail: str


class EnvCheckResult(BaseModel):
    python: _EnvItem
    packages: list[_EnvItem]
    connections: list[_EnvItem]
    credentials: list[_EnvItem]


def _check_package(name: str) -> _EnvItem:
    """Check if a Python package is installed."""
    try:
        ver = pkg_version(name)
        return _EnvItem(name=name, status="ok", detail=ver)
    except Exception:
        return _EnvItem(name=name, status="error", detail="not installed")


@router.get("/env-check")
async def env_check() -> EnvCheckResult:
    """Verify environment: Python, packages, credentials."""
    import sys

    # Python version
    py_ver = f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}"
    py_ok = sys.version_info >= (3, 11)
    python = _EnvItem(
        name="Python",
        status="ok" if py_ok else "warn",
        detail=py_ver,
    )

    # Packages
    required_pkgs = [
        "pydantic", "httpx", "rich", "questionary",
        "yfinance", "MetaTrader5", "arpabox",
    ]
    packages = [_check_package(p) for p in required_pkgs]

    # Credentials (check env vars exist, never expose values)
    cred_vars = [
        ("ARPABOX_ETORO_API_KEY", "eToro API Key"),
        ("ARPABOX_ETORO_USER_KEY", "eToro User Key"),
    ]
    credentials: list[_EnvItem] = []
    for var, label in cred_vars:
        present = bool(os.environ.get(var))
        credentials.append(_EnvItem(
            name=label,
            status="ok" if present else "warn",
            detail="configured" if present else "not set",
        ))

    # MT5 login check
    settings = get_settings()
    mt5_path = settings.arpabox_config.get("mt5", {}).get("terminal_path", "")
    credentials.append(_EnvItem(
        name="MT5 Terminal",
        status="ok" if mt5_path else "warn",
        detail=mt5_path if mt5_path else "not configured",
    ))

    # Connections (lightweight, no actual network calls in this first version)
    connections: list[_EnvItem] = []

    return EnvCheckResult(
        python=python,
        packages=packages,
        connections=connections,
        credentials=credentials,
    )

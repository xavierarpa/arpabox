"""Accounts API — manage platform account configurations."""

import tomllib
from pathlib import Path
from typing import Any

import tomli_w
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from ..core.config import get_settings

router = APIRouter(prefix="/accounts", tags=["accounts"])

VALID_PLATFORMS = {"etoro", "mt5", "tradingview"}


class AccountConfig(BaseModel):
    """Platform account configuration."""

    enabled: bool = False
    label: str = ""
    environment: str = "demo"  # demo | real
    credentials: dict[str, str] = {}


class AccountUpdate(BaseModel):
    """Payload for creating/updating an account."""

    enabled: bool = True
    label: str = ""
    environment: str = "demo"
    credentials: dict[str, str] = {}


def _toml_path() -> Path:
    return get_settings().workspace_root / "arpabox.toml"


def _read_toml() -> dict[str, Any]:
    path = _toml_path()
    if not path.exists():
        raise HTTPException(status_code=404, detail="arpabox.toml not found")
    with open(path, "rb") as f:
        return tomllib.load(f)


def _write_toml(data: dict[str, Any]) -> None:
    path = _toml_path()
    with open(path, "wb") as f:
        tomli_w.dump(data, f)


def _validate_platform(platform: str) -> None:
    if platform not in VALID_PLATFORMS:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid platform '{platform}'. Valid: {', '.join(sorted(VALID_PLATFORMS))}",
        )


@router.get("")
async def list_accounts() -> dict[str, AccountConfig]:
    """Return all platform account configs."""
    data = _read_toml()
    accounts_section = data.get("accounts", {})
    result: dict[str, AccountConfig] = {}
    for platform in VALID_PLATFORMS:
        raw = accounts_section.get(platform, {})
        result[platform] = AccountConfig(**raw)
    return result


@router.get("/{platform}")
async def get_account(platform: str) -> AccountConfig:
    """Return config for a specific platform."""
    _validate_platform(platform)
    data = _read_toml()
    raw = data.get("accounts", {}).get(platform, {})
    return AccountConfig(**raw)


@router.put("/{platform}")
async def save_account(platform: str, body: AccountUpdate) -> dict[str, str]:
    """Create or update a platform account config."""
    _validate_platform(platform)
    data = _read_toml()

    if "accounts" not in data:
        data["accounts"] = {}

    data["accounts"][platform] = body.model_dump()
    _write_toml(data)
    return {"status": "saved"}


@router.delete("/{platform}")
async def delete_account(platform: str) -> dict[str, str]:
    """Remove a platform account config (reset to unconfigured)."""
    _validate_platform(platform)
    data = _read_toml()

    accounts = data.get("accounts", {})
    if platform in accounts:
        del accounts[platform]
        if not accounts:
            del data["accounts"]
        _write_toml(data)

    return {"status": "deleted"}


@router.post("/{platform}/test")
async def test_connection(platform: str) -> dict[str, Any]:
    """Test connectivity for a platform account.

    Returns status + detail message. Actual connection tests
    will be implemented per-platform as integrations mature.
    """
    _validate_platform(platform)
    data = _read_toml()
    raw = data.get("accounts", {}).get(platform, {})
    account = AccountConfig(**raw)

    if not account.enabled:
        return {"ok": False, "detail": "Account not enabled"}

    # Platform-specific checks
    if platform == "etoro":
        has_creds = bool(account.credentials.get("username") and account.credentials.get("password"))
        if not has_creds:
            return {"ok": False, "detail": "Missing username or password"}
        return {"ok": True, "detail": "Credentials configured (live test not yet implemented)"}

    if platform == "mt5":
        has_creds = bool(
            account.credentials.get("login")
            and account.credentials.get("password")
            and account.credentials.get("server")
        )
        if not has_creds:
            return {"ok": False, "detail": "Missing login, password, or server"}
        return {"ok": True, "detail": "Credentials configured (live test not yet implemented)"}

    if platform == "tradingview":
        has_creds = bool(account.credentials.get("username") and account.credentials.get("password"))
        if not has_creds:
            return {"ok": False, "detail": "Missing username or password"}
        return {"ok": True, "detail": "Credentials configured (live test not yet implemented)"}

    return {"ok": False, "detail": "Unknown platform"}

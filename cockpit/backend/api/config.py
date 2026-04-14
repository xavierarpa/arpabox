"""Configuration API — read/write arpabox.toml."""

import tomllib
from typing import Any

from fastapi import APIRouter, HTTPException

from ..core.config import get_settings

router = APIRouter(tags=["config"])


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
    toml_path.write_text(content, encoding="utf-8")
    return {"status": "saved"}

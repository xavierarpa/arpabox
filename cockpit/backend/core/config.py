"""Cockpit-specific configuration."""

import tomllib
from functools import lru_cache
from pathlib import Path
from typing import Any

from pydantic import BaseModel


def _find_workspace_root() -> Path:
    """Walk up from this file to find arpabox.toml."""
    current = Path(__file__).resolve().parent
    for _ in range(10):
        if (current / "arpabox.toml").exists():
            return current
        current = current.parent
    raise FileNotFoundError("Could not find arpabox.toml in parent directories")


class Settings(BaseModel):
    """Cockpit backend settings."""

    workspace_root: Path
    cors_origins: list[str] = ["http://localhost:4200"]
    host: str = "0.0.0.0"
    port: int = 8000
    arpabox_config: dict[str, Any] = {}


@lru_cache
def get_settings() -> Settings:
    root = _find_workspace_root()
    with open(root / "arpabox.toml", "rb") as f:
        toml_data = tomllib.load(f)
    return Settings(workspace_root=root, arpabox_config=toml_data)

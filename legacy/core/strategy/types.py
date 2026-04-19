"""ArpaBox shared types — enums and dataclasses used across the codebase."""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum


class Direction(str, Enum):
    UP_BOX = "UP_BOX"
    DOWN_BOX = "DOWN_BOX"


class BoxPhase(str, Enum):
    BUILDING = "BUILDING"
    CONFIRMED = "CONFIRMED"
    BROKEN = "BROKEN"


@dataclass
class Candle:
    timestamp: str
    open: float
    high: float
    low: float
    close: float
    volume: float = 0.0


@dataclass
class Box:
    top: float = 0.0
    bottom: float = 0.0
    phase: BoxPhase = BoxPhase.BUILDING
    direction: Direction = Direction.UP_BOX

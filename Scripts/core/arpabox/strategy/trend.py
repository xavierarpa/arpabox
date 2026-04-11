"""Trend enum for ArpaBox."""

from __future__ import annotations

from enum import Enum


class Trend(str, Enum):
    BULLISH = "BULLISH"
    BEARISH = "BEARISH"
    UNDEFINED = "UNDEFINED"

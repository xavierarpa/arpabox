"""TradingView convenience wrapper around arpabox.llm_analyst.

Accepts AnalysisResult objects and converts them to dicts before
delegating to the core LLMAnalyst.
"""

from __future__ import annotations

from arpabox.llm_analyst import LLMAnalyst as _CoreAnalyst, LLMOpinion  # noqa: F401

from .analyzer import AnalysisResult
from .config import ToolsConfig, load_config


class LLMAnalyst(_CoreAnalyst):
    """LLMAnalyst that accepts TradingView AnalysisResult objects."""

    def __init__(self, cfg: ToolsConfig | None = None):
        cfg = cfg or load_config()
        super().__init__(
            base_url=cfg.llm_base_url,
            model=cfg.llm_model,
        )

    def evaluate_setup(self, result: AnalysisResult) -> LLMOpinion:  # type: ignore[override]
        return super().evaluate_setup(result.to_dict())

    def compare_setups(self, results: list[AnalysisResult]) -> str:  # type: ignore[override]
        return super().compare_setups(
            summaries=[r.summary() for r in results],
            full_data=[r.to_dict() for r in results],
        )

    def market_commentary(self, results: list[AnalysisResult]) -> str:  # type: ignore[override]
        return super().market_commentary([r.to_dict() for r in results])

    def debate(self, thesis: str, results: list[AnalysisResult]) -> str:  # type: ignore[override]
        return super().debate(thesis, [r.to_dict() for r in results])

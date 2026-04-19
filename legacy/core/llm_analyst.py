"""LLM Analyst — a "second brain" for market analysis and debate.

Connects to a local LLM (Ollama, LM Studio) and acts as a thinking partner:
- Evaluates trading setups and gives structured opinions
- Debates trading theses with arguments for/against
- Runs comparative analysis across instruments
- Provides periodic market commentary

Platform-agnostic: accepts plain dicts/strings.  Platform tools
(TradingView, Etoro, MT5) convert their own result types to dicts
before calling these methods.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from typing import Any

import httpx


# ---------------------------------------------------------------------------
# System prompt — analysis-focused (non-execution)
# ---------------------------------------------------------------------------

_SYSTEM_PROMPT = """\
You are an expert trading analyst and a "second brain" for the trader. \
You use the ArpaBox strategy.

## Your role
- Analyze technical data sent to you by the ArpaBox system
- Give your honest opinion on setups, trends, and risks
- Debate ideas with the trader (you are not a yes-man)
- Identify confluences and divergences between instruments
- Suggest what to watch and when to be cautious

## ArpaBox Strategy (summary)
- MA500 defines the macro trend (price above = bullish, below = bearish)
- Box Engine detects price ranges (BUILDING → CONFIRMED → BROKEN)
- Signal A: retracement to 50% of the box + rejection candle (pin bar, engulfing)
- Signal B: breakout of the box extreme + MA500 cross
- SL always at the opposite extreme of the box
- Maximum risk 1% of capital per trade

## How to respond
- Be direct and concise
- If you see problems, say so clearly
- Use concrete data (prices, ratios, levels)
- If you are not sure, admit it
- Always respond in English

## IMPORTANT
You do not execute trades. You only analyze and give opinions. The trader decides.
"""

_EVALUATION_PROMPT = """\
Evaluate this trading setup and give me your analysis:

```json
{context}
```

I want you to respond in JSON with this format:
{{
    "opinion": "FAVORABLE" | "DOUBTFUL" | "AVOID",
    "confidence": 0.0-1.0,
    "analysis": "your detailed analysis",
    "key_levels": ["key levels to watch"],
    "risks": ["main risks"],
    "suggestion": "what would you do"
}}
"""


# ---------------------------------------------------------------------------
# Data classes
# ---------------------------------------------------------------------------

@dataclass
class LLMOpinion:
    opinion: str  # FAVORABLE, DOUBTFUL, AVOID
    confidence: float
    analysis: str
    key_levels: list[str]
    risks: list[str]
    suggestion: str
    raw: str = ""


# ---------------------------------------------------------------------------
# Analyst
# ---------------------------------------------------------------------------

class LLMAnalyst:
    """Second brain for market analysis — local LLM powered.

    All analysis methods accept plain dicts/strings so they stay
    platform-agnostic.  Platform wrappers (TradingView, etc.) should
    call ``result.to_dict()`` before passing data here.
    """

    def __init__(
        self,
        base_url: str = "http://localhost:11434",
        model: str = "llama3.1:8b",
        timeout: float = 120.0,
    ):
        self.base_url = base_url.rstrip("/")
        self.model = model
        self._http = httpx.Client(timeout=timeout)

    def close(self) -> None:
        self._http.close()

    def is_available(self) -> bool:
        """Check if the LLM is reachable."""
        try:
            resp = self._http.get(f"{self.base_url}/api/tags")
            return resp.status_code == 200
        except (httpx.ConnectError, httpx.TimeoutException):
            return False

    # -- Analysis methods ------------------------------------------------

    def evaluate_setup(self, context: dict[str, Any]) -> LLMOpinion:
        """Evaluate a trading setup dict and return a structured opinion."""
        context_json = json.dumps(context, indent=2, default=str)
        user_msg = _EVALUATION_PROMPT.format(context=context_json)

        try:
            raw = self._chat(user_msg)
            return self._parse_opinion(raw)
        except Exception as e:
            return LLMOpinion(
                opinion="DOUBTFUL",
                confidence=0.0,
                analysis=f"LLM error: {e}",
                key_levels=[],
                risks=[],
                suggestion="LLM not available",
                raw=str(e),
            )

    def compare_setups(
        self,
        summaries: list[str],
        full_data: list[dict[str, Any]],
    ) -> str:
        """Compare multiple analysis dicts and rank them."""
        user_msg = (
            "Compare these instruments and tell me which has the best setup right now:\n\n"
            f"Summary:\n" + "\n".join(summaries) + "\n\n"
            f"Full data:\n```json\n{json.dumps(full_data, indent=2, default=str)}\n```\n\n"
            "Rank them from best to worst setup. Explain why."
        )
        try:
            return self._chat(user_msg)
        except Exception as e:
            return f"[LLM error: {e}]"

    def market_commentary(self, data: list[dict[str, Any]]) -> str:
        """Get general market commentary from the LLM."""
        user_msg = (
            "Give me a general market commentary based on these ArpaBox analyses:\n\n"
            f"```json\n{json.dumps(data, indent=2, default=str)}\n```\n\n"
            "I want to know:\n"
            "1. What is the overall sentiment? (risk-on / risk-off)\n"
            "2. Are there interesting correlations between instruments?\n"
            "3. What to watch today?\n"
            "4. Any macro risks I should consider?"
        )
        try:
            return self._chat(user_msg)
        except Exception as e:
            return f"[LLM error: {e}]"

    def ask(self, question: str, context: dict[str, Any] | None = None) -> str:
        """Free-form question to the analyst. Optionally pass context."""
        if context:
            user_msg = (
                f"{question}\n\n"
                f"Context:\n```json\n{json.dumps(context, indent=2, default=str)}\n```"
            )
        else:
            user_msg = question

        try:
            return self._chat(user_msg)
        except Exception as e:
            return f"[LLM error: {e}]"

    def debate(self, thesis: str, data: list[dict[str, Any]]) -> str:
        """Present a trading thesis and have the LLM challenge it."""
        user_msg = (
            "The trader proposes this thesis:\n\n"
            f"\u00ab{thesis}\u00bb\n\n"
            f"Analysis data:\n```json\n{json.dumps(data, indent=2, default=str)}\n```\n\n"
            "I want you to:\n"
            "1. Argue IN FAVOR of the thesis (bull case)\n"
            "2. Argue AGAINST it (bear case)\n"
            "3. Give your final verdict with confidence level\n"
            "Be rigorous and use the data."
        )
        try:
            return self._chat(user_msg)
        except Exception as e:
            return f"[LLM error: {e}]"

    # -- LLM communication -----------------------------------------------

    def _chat(self, user_message: str) -> str:
        """Send chat to local LLM (Ollama or OpenAI-compatible)."""
        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": _SYSTEM_PROMPT},
                {"role": "user", "content": user_message},
            ],
            "stream": False,
        }

        # Try Ollama native
        try:
            resp = self._http.post(f"{self.base_url}/api/chat", json=payload)
            if resp.status_code == 200:
                data = resp.json()
                return data.get("message", {}).get("content", "")
        except (httpx.ConnectError, httpx.TimeoutException):
            pass

        # Fallback: OpenAI-compatible
        resp = self._http.post(
            f"{self.base_url}/v1/chat/completions",
            json={
                "model": self.model,
                "messages": [
                    {"role": "system", "content": _SYSTEM_PROMPT},
                    {"role": "user", "content": user_message},
                ],
                "temperature": 0.4,
            },
        )
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"]["content"]

    # -- response parsing -----------------------------------------------

    @staticmethod
    def _parse_opinion(raw: str) -> LLMOpinion:
        """Parse structured opinion from LLM response."""
        text = raw.strip()
        start = text.find("{")
        end = text.rfind("}") + 1

        if start >= 0 and end > start:
            try:
                data = json.loads(text[start:end])
                return LLMOpinion(
                    opinion=data.get("opinion", "DOUBTFUL"),
                    confidence=float(data.get("confidence", 0.5)),
                    analysis=data.get("analysis", ""),
                    key_levels=data.get("key_levels", []),
                    risks=data.get("risks", []),
                    suggestion=data.get("suggestion", ""),
                    raw=raw,
                )
            except (json.JSONDecodeError, ValueError):
                pass

        return LLMOpinion(
            opinion="DOUBTFUL",
            confidence=0.5,
            analysis=raw,
            key_levels=[],
            risks=[],
            suggestion="",
            raw=raw,
        )

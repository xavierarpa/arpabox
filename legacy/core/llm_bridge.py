"""LLM Bridge — connect to a local LLM (Ollama, OpenClaw, LM Studio, etc.)
for qualitative market analysis and signal confirmation.

The LLM acts as a "second brain": it reads the same analysis/signals the bot
produces and can approve, veto, or add commentary before execution.

Supports any OpenAI-compatible local API (Ollama default: http://localhost:11434).
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from enum import Enum
from typing import Any

import httpx


class LLMVerdict(str, Enum):
    APPROVE = "APPROVE"
    VETO = "VETO"
    ABSTAIN = "ABSTAIN"  # LLM can't decide → fallback to bot logic


@dataclass
class LLMResponse:
    verdict: LLMVerdict
    reasoning: str
    confidence: float  # 0.0–1.0
    raw: str = ""


# ---------------------------------------------------------------------------
# System prompt — teaches the LLM the ArpaBox strategy context
# ---------------------------------------------------------------------------

_SYSTEM_PROMPT = """\
You are an expert trading analyst who uses the ArpaBox strategy.

## Your role
You receive technical analysis data from the ArpaBox bot (trend, boxes, signals) and \
decide whether to APPROVE or VETO the signal before a real order is executed.

## ArpaBox Strategy (summary)
- MA500 defines the macro trend (price above = bullish, below = bearish)
- Box Engine detects ranges (BUILDING → CONFIRMED → BROKEN)
- Signal A: retracement to 50% of the box + rejection candle (pin bar, engulfing)
- Signal B: breakout of the box extreme + MA500 cross
- SL always at the opposite extreme of the box
- Maximum risk 1% of capital per trade
- Only trade during London (09-10) and New York (15:30-16:30) sessions

## What to evaluate
1. Is the trend clear or ambiguous?
2. Is the box well-formed (reasonable height, not a micro-box)?
3. Is the rejection convincing (long wick, volume)?
4. Is there macro context that invalidates the signal? (news, correlations)
5. Is the risk/reward favorable?

## MANDATORY response format
ALWAYS respond in exact JSON:
{
    "verdict": "APPROVE" | "VETO" | "ABSTAIN",
    "reasoning": "brief explanation in English",
    "confidence": 0.0-1.0
}

Do not add text outside the JSON.
"""


class LLMBridge:
    """Communicate with a local LLM for signal evaluation."""

    def __init__(
        self,
        base_url: str = "http://localhost:11434",
        model: str = "llama3.1:8b",
        timeout: float = 300.0,
        min_confidence: float = 0.6,
    ):
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.min_confidence = min_confidence
        self._http = httpx.AsyncClient(timeout=timeout)

    async def close(self) -> None:
        await self._http.aclose()

    # -- health check ---------------------------------------------------

    async def is_available(self) -> bool:
        """Check if the LLM server is reachable."""
        try:
            resp = await self._http.get(f"{self.base_url}/api/tags")
            return resp.status_code == 200
        except (httpx.ConnectError, httpx.TimeoutException):
            return False

    # -- core evaluation ------------------------------------------------

    async def evaluate_signal(self, context: dict[str, Any]) -> LLMResponse:
        """Send analysis context to the LLM and get a verdict.

        Parameters
        ----------
        context : dict with keys like instrument, trend, box_top, box_bottom,
                  signal_type, entry_price, sl_price, ma500, last_close, etc.
        """
        user_msg = (
            "Evaluate this trading signal:\n\n"
            f"```json\n{json.dumps(context, indent=2, default=str)}\n```\n\n"
            "APPROVE, VETO, or ABSTAIN? Respond in JSON."
        )

        try:
            print(f"\n{'─'*60}")
            print(f"🤖 [LLM] Evaluating signal → {context.get('symbol', '?')} {context.get('signal_type', '?')}")
            print(f"   Model: {self.model}")
            print(f"   Context: trend={context.get('trend')}, entry={context.get('entry')}, sl={context.get('sl')}")
            raw_text = await self._chat(user_msg)
            result = self._parse_response(raw_text)
            print(f"   ✅ Verdict: {result.verdict.value} (confidence: {result.confidence:.0%})")
            print(f"   💬 Reason: {result.reasoning}")
            print(f"{'─'*60}")
            return result
        except Exception as exc:
            return LLMResponse(
                verdict=LLMVerdict.ABSTAIN,
                reasoning=f"LLM error: {exc}",
                confidence=0.0,
                raw=str(exc),
            )

    async def analyze_market(self, context: dict[str, Any]) -> str:
        """Ask the LLM for a free-form market analysis (no verdict needed).

        Useful for periodic market commentary that gets logged.
        """
        user_msg = (
            "Analyze the current market state for these instruments:\n\n"
            f"```json\n{json.dumps(context, indent=2, default=str)}\n```\n\n"
            "Give me a brief analysis in English: general trend, "
            "opportunities, risks, and what to watch."
        )
        try:
            print(f"\n{'─'*60}")
            print(f"🤖 [LLM] Market analysis requested...")
            result = await self._chat(user_msg)
            print(f"   💬 LLM response:")
            for line in result.strip().split('\n'):
                print(f"      {line}")
            print(f"{'─'*60}")
            return result
        except Exception as exc:
            print(f"   ❌ LLM not available: {type(exc).__name__}: {exc or 'no detail'}")
            return f"[LLM not available: {type(exc).__name__}: {exc or 'no detail'}]"

    # -- Ollama / OpenAI-compatible chat --------------------------------

    async def _chat(self, user_message: str) -> str:
        """Send a chat completion request. Tries Ollama format first,
        falls back to OpenAI-compatible /v1/chat/completions."""

        payload = {
            "model": self.model,
            "messages": [
                {"role": "system", "content": _SYSTEM_PROMPT},
                {"role": "user", "content": user_message},
            ],
            "stream": False,
        }

        # Try Ollama native API
        try:
            resp = await self._http.post(
                f"{self.base_url}/api/chat",
                json=payload,
            )
            if resp.status_code == 200:
                data = resp.json()
                content = data.get("message", {}).get("content", "")
                if content:
                    return content
                raise ValueError("Ollama returned empty content")
            else:
                raise ValueError(f"Ollama /api/chat returned {resp.status_code}: {resp.text[:200]}")
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            print(f"   ⚠️  Ollama /api/chat not reachable: {type(exc).__name__}: {exc or 'timeout/connection error'}")

        # Fallback: OpenAI-compatible endpoint (LM Studio, OpenClaw, etc.)
        print(f"   ↪ Trying OpenAI-compatible fallback (/v1/chat/completions)...")
        resp = await self._http.post(
            f"{self.base_url}/v1/chat/completions",
            json={
                "model": self.model,
                "messages": [
                    {"role": "system", "content": _SYSTEM_PROMPT},
                    {"role": "user", "content": user_message},
                ],
                "temperature": 0.3,
            },
        )
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"]["content"]

    # -- response parsing -----------------------------------------------

    @staticmethod
    def _parse_response(raw: str) -> LLMResponse:
        """Extract structured verdict from LLM text output."""
        text = raw.strip()

        # Try to find JSON in the response (LLMs sometimes wrap it in markdown)
        start = text.find("{")
        end = text.rfind("}") + 1
        if start >= 0 and end > start:
            text = text[start:end]

        try:
            data = json.loads(text)
            verdict_str = data.get("verdict", "ABSTAIN").upper()
            verdict = LLMVerdict(verdict_str) if verdict_str in LLMVerdict.__members__ else LLMVerdict.ABSTAIN
            return LLMResponse(
                verdict=verdict,
                reasoning=data.get("reasoning", ""),
                confidence=min(1.0, max(0.0, float(data.get("confidence", 0.5)))),
                raw=raw,
            )
        except (json.JSONDecodeError, ValueError, KeyError):
            # Fallback: look for keywords
            upper = raw.upper()
            if "VETO" in upper:
                return LLMResponse(LLMVerdict.VETO, raw, 0.5, raw)
            if "APPROVE" in upper:
                return LLMResponse(LLMVerdict.APPROVE, raw, 0.5, raw)
            return LLMResponse(LLMVerdict.ABSTAIN, f"Could not parse: {raw[:200]}", 0.0, raw)


# ---------------------------------------------------------------------------
# Shared backtest LLM setup helper
# ---------------------------------------------------------------------------


async def setup_backtest_llm(
    use_llm: bool,
    base_url: str,
    model: str,
) -> tuple[LLMBridge | None, bool]:
    """Create and validate an LLM bridge for backtest mode.

    Returns (llm, ok).  If ``ok`` is False, the caller should abort.
    """
    if not use_llm:
        print("[ArpaBox] Backtest mode: bot")
        return None, True

    llm = LLMBridge(base_url=base_url, model=model)
    ok = await llm.is_available()
    print(f"[ArpaBox] Backtest mode: agent | LLM: {'connected' if ok else 'NOT available'}")
    if not ok:
        print("[ArpaBox] LLM not reachable. Agent backtest requires a running LLM. Exiting.")
    return llm, ok

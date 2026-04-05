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
Eres un analista de trading experto que usa la estrategia ArpaBox.

## Tu rol
Recibes datos de análisis técnico del bot ArpaBox (tendencia, cajas, señales) y \
decides si APROBAR o VETAR la señal antes de que se ejecute una orden real.

## Estrategia ArpaBox (resumen)
- MA500 define la tendencia macro (precio encima = alcista, debajo = bajista)
- Box Engine detecta rangos (BUILDING → CONFIRMED → BROKEN)
- Señal A: retroceso al 50% de la caja + vela de rechazo (pin bar, envolvente)
- Señal B: ruptura del extremo de la caja + cruce de MA500
- SL siempre en el extremo opuesto de la caja
- Riesgo máximo 1% del capital por trade
- Solo operar en sesiones de Londres (09-10) y Nueva York (15:30-16:30)

## Qué evaluar
1. ¿La tendencia es clara o ambigua?
2. ¿La caja está bien formada (altura razonable, no micro-caja)?
3. ¿El rechazo es convincente (mecha larga, volumen)?
4. ¿Hay contexto macro que invalide la señal? (noticias, correlaciones)
5. ¿El riesgo/recompensa es favorable?

## Formato de respuesta OBLIGATORIO
Responde SIEMPRE en JSON exacto:
{
    "verdict": "APPROVE" | "VETO" | "ABSTAIN",
    "reasoning": "explicación breve en español",
    "confidence": 0.0-1.0
}

No añadas texto fuera del JSON.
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
            "Evalúa esta señal de trading:\n\n"
            f"```json\n{json.dumps(context, indent=2, default=str)}\n```\n\n"
            "¿APPROVE, VETO o ABSTAIN? Responde en JSON."
        )

        try:
            print(f"\n{'─'*60}")
            print(f"🤖 [LLM] Evaluando señal → {context.get('symbol', '?')} {context.get('signal_type', '?')}")
            print(f"   Modelo: {self.model}")
            print(f"   Contexto: trend={context.get('trend')}, entry={context.get('entry')}, sl={context.get('sl')}")
            raw_text = await self._chat(user_msg)
            result = self._parse_response(raw_text)
            print(f"   ✅ Veredicto: {result.verdict.value} (confianza: {result.confidence:.0%})")
            print(f"   💬 Razón: {result.reasoning}")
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
            "Analiza el estado actual del mercado para estos instrumentos:\n\n"
            f"```json\n{json.dumps(context, indent=2, default=str)}\n```\n\n"
            "Dame un análisis breve en español: tendencia general, "
            "oportunidades, riesgos, y qué vigilar."
        )
        try:
            print(f"\n{'─'*60}")
            print(f"🤖 [LLM] Análisis de mercado solicitado...")
            result = await self._chat(user_msg)
            print(f"   💬 Respuesta LLM:")
            for line in result.strip().split('\n'):
                print(f"      {line}")
            print(f"{'─'*60}")
            return result
        except Exception as exc:
            print(f"   ❌ LLM no disponible: {type(exc).__name__}: {exc or 'sin detalle'}")
            return f"[LLM no disponible: {type(exc).__name__}: {exc or 'sin detalle'}]"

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
            print(f"   ⚠️  Ollama /api/chat no alcanzable: {type(exc).__name__}: {exc or 'timeout/connection error'}")

        # Fallback: OpenAI-compatible endpoint (LM Studio, OpenClaw, etc.)
        print(f"   ↪ Intentando fallback OpenAI-compatible (/v1/chat/completions)...")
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

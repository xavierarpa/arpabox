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
Eres un analista de trading experto y un "segundo cerebro" para el trader. \
Usas la estrategia ArpaBox.

## Tu rol
- Analizar datos técnicos que te envía el sistema ArpaBox
- Dar tu opinión honesta sobre setups, tendencias y riesgos
- Debatir ideas con el trader (no eres un yes-man)
- Identificar confluencias y divergencias entre instrumentos
- Sugerir qué vigilar y cuándo ser precavido

## Estrategia ArpaBox (resumen)
- MA500 define la tendencia macro (precio encima = alcista, debajo = bajista)
- Box Engine detecta rangos de precio (BUILDING → CONFIRMED → BROKEN)
- Señal A: retroceso al 50% de la caja + vela de rechazo (pin bar, envolvente)
- Señal B: ruptura del extremo de la caja + cruce de MA500
- SL siempre en el extremo opuesto de la caja
- Riesgo máximo 1% del capital por trade

## Cómo responder
- Sé directo y conciso
- Si ves problemas, dílo claro
- Usa datos concretos (precios, ratios, niveles)
- Si no estás seguro, admítelo
- Responde siempre en español

## IMPORTANTE
No ejecutas trades. Solo analizas y opinas. El trader decide.
"""

_EVALUATION_PROMPT = """\
Evalúa este setup de trading y dame tu análisis:

```json
{context}
```

Quiero que respondas en JSON con este formato:
{{
    "opinion": "FAVORABLE" | "DUDOSO" | "EVITAR",
    "confidence": 0.0-1.0,
    "analysis": "tu análisis detallado",
    "key_levels": ["niveles clave a vigilar"],
    "risks": ["riesgos principales"],
    "suggestion": "qué harías tú"
}}
"""


# ---------------------------------------------------------------------------
# Data classes
# ---------------------------------------------------------------------------

@dataclass
class LLMOpinion:
    opinion: str  # FAVORABLE, DUDOSO, EVITAR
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
                opinion="DUDOSO",
                confidence=0.0,
                analysis=f"LLM error: {e}",
                key_levels=[],
                risks=[],
                suggestion="LLM no disponible",
                raw=str(e),
            )

    def compare_setups(
        self,
        summaries: list[str],
        full_data: list[dict[str, Any]],
    ) -> str:
        """Compare multiple analysis dicts and rank them."""
        user_msg = (
            "Compara estos instrumentos y dime cuál tiene el mejor setup ahora:\n\n"
            f"Resumen:\n" + "\n".join(summaries) + "\n\n"
            f"Datos completos:\n```json\n{json.dumps(full_data, indent=2, default=str)}\n```\n\n"
            "Ordénalos de mejor a peor setup. Explica por qué."
        )
        try:
            return self._chat(user_msg)
        except Exception as e:
            return f"[LLM error: {e}]"

    def market_commentary(self, data: list[dict[str, Any]]) -> str:
        """Get general market commentary from the LLM."""
        user_msg = (
            "Dame un comentario general del mercado basado en estos análisis ArpaBox:\n\n"
            f"```json\n{json.dumps(data, indent=2, default=str)}\n```\n\n"
            "Quiero saber:\n"
            "1. ¿Cuál es el sentimiento general? (risk-on / risk-off)\n"
            "2. ¿Hay correlaciones interesantes entre instrumentos?\n"
            "3. ¿Qué vigilar hoy?\n"
            "4. ¿Algún riesgo macro que deba considerar?"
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
                f"Contexto:\n```json\n{json.dumps(context, indent=2, default=str)}\n```"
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
            "El trader propone esta tesis:\n\n"
            f"«{thesis}»\n\n"
            f"Datos de análisis:\n```json\n{json.dumps(data, indent=2, default=str)}\n```\n\n"
            "Quiero que:\n"
            "1. Argumentes A FAVOR de la tesis (bull case)\n"
            "2. Argumentes EN CONTRA (bear case)\n"
            "3. Des tu veredicto final con nivel de confianza\n"
            "Sé riguroso y usa los datos."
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
                    opinion=data.get("opinion", "DUDOSO"),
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
            opinion="DUDOSO",
            confidence=0.5,
            analysis=raw,
            key_levels=[],
            risks=[],
            suggestion="",
            raw=raw,
        )

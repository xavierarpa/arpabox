"""PineEngine — ejecuta un indicador Pine→Python sobre datos OHLCV.

Carga dinámicamente el .py generado, lee settings, alimenta velas
barra-a-barra y recolecta artefactos (boxes, lines, labels).

Uso:
    engine = PineEngine("Indicators/Python/ArpaBox_Indicator_v2.py")
    result = engine.run(candles)
    # result.boxes, result.lines, result.labels, result.plots
"""

from __future__ import annotations

import importlib.util
import json
import sys
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .runtime import PineRuntime, BoxArtifact, LineArtifact, LabelArtifact


@dataclass
class PineResult:
    """Resultado de ejecutar el indicador sobre un set de velas."""
    boxes: list[BoxArtifact] = field(default_factory=list)
    lines: list[LineArtifact] = field(default_factory=list)
    labels: list[LabelArtifact] = field(default_factory=list)
    plots: dict[str, list[Any]] = field(default_factory=dict)
    bar_count: int = 0
    indicator_name: str = ""


class PineEngine:
    """Motor standalone de indicador — carga un .py generado y lo ejecuta."""

    def __init__(
        self,
        py_path: str | Path,
        settings_path: str | Path | None = None,
        overrides: dict[str, Any] | None = None,
    ) -> None:
        self.py_path = Path(py_path).resolve()
        if not self.py_path.exists():
            raise FileNotFoundError(f"Indicador no encontrado: {self.py_path}")

        # Cargar settings
        if settings_path is None:
            settings_path = self.py_path.with_name(self.py_path.stem + "_settings.json")
        self.settings_path = Path(settings_path)

        self.settings: dict[str, Any] = {}
        if self.settings_path.exists():
            self.settings = json.loads(self.settings_path.read_text(encoding="utf-8"))

        # Construir dict de inputs desde settings (group::title → value)
        self._inputs: dict[str, Any] = {}
        for inp in self.settings.get("inputs", []):
            self._inputs[inp["key"]] = inp["value"]

        # Aplicar overrides del usuario
        if overrides:
            self._inputs.update(overrides)

        # Cargar módulo Python dinámicamente
        self._pine_main = self._load_module()

    def _load_module(self) -> Any:
        """Carga el .py generado como módulo y retorna pine_main."""
        module_name = f"_pine_indicator_{self.py_path.stem}"
        spec = importlib.util.spec_from_file_location(module_name, self.py_path)
        if spec is None or spec.loader is None:
            raise ImportError(f"No se pudo cargar: {self.py_path}")

        module = importlib.util.module_from_spec(spec)
        sys.modules[module_name] = module
        spec.loader.exec_module(module)  # type: ignore[union-attr]

        if not hasattr(module, "pine_main"):
            raise AttributeError(f"El módulo no tiene 'pine_main': {self.py_path}")

        return module.pine_main

    def run(self, candles: list[dict[str, Any]]) -> PineResult:
        """Ejecuta el indicador barra-a-barra sobre las velas.

        Cada vela debe tener: {o, h, l, c, v?, t?} o {open, high, low, close, volume?, time?}
        """
        # Construir inputs con overrides de estilos inyectados en state
        rt = PineRuntime(inputs=self._inputs)

        # Pre-inyectar valores de estilo en rt.state si el user los modificó
        for style in self.settings.get("styles", []):
            key = style["key"]
            if key in (self._inputs or {}):
                rt.state[key] = self._inputs[key]

        # Alimentar velas barra-a-barra
        for candle in candles:
            o = candle.get("o", candle.get("open", 0.0))
            h = candle.get("h", candle.get("high", 0.0))
            l = candle.get("l", candle.get("low", 0.0))
            c = candle.get("c", candle.get("close", 0.0))
            v = candle.get("v", candle.get("volume", 0.0))
            t = candle.get("t", candle.get("time", 0))

            rt.feed_bar(o, h, l, c, v, t)
            self._pine_main(rt)

        return PineResult(
            boxes=rt.boxes,
            lines=rt.lines,
            labels=rt.labels,
            plots=rt.plots,
            bar_count=len(rt.bar_index_data),
            indicator_name=self.settings.get("indicator", self.py_path.stem),
        )

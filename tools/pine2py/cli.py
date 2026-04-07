"""CLI — punto de entrada para convertir Pine Script a Python y ejecutar indicadores.

Uso:
    python -m tools.pine2py convert <archivo.pine> [-o salida.py]
    python -m tools.pine2py run <archivo.py> --candles <candles.json> [--symbol GOLD] [--open]
"""

from __future__ import annotations

import argparse
import json
import sys
import webbrowser
from pathlib import Path

from .lexer import tokenize
from .parser import parse
from .codegen import generate
from .settings import extract_settings, save_settings


def convert(input_path: str, output_path: str | None = None) -> str:
    """Convierte un archivo .pine a Python y lo guarda."""
    source = Path(input_path).read_text(encoding="utf-8")

    # Pipeline: Lexer → Parser → Codegen
    tokens = tokenize(source)
    program = parse(tokens)
    python_code = generate(program)

    # Extraer settings (inputs + estilos) del AST
    settings = extract_settings(program)

    # Guardar — por defecto en Indicators/Python/ manteniendo el nombre
    if output_path is None:
        src = Path(input_path)
        out_dir = src.parents[0]
        # Si está dentro de Indicators/Pines, redirigir a Indicators/Python
        try:
            rel = src.relative_to(Path("Indicators"))
            out_dir = Path("Indicators") / "Python"
        except ValueError:
            pass
        out_dir.mkdir(parents=True, exist_ok=True)
        output_path = str(out_dir / src.with_suffix(".py").name)

    py_path = Path(output_path)
    py_path.write_text(python_code, encoding="utf-8")

    # Guardar companion _settings.json
    settings_path = py_path.with_name(py_path.stem + "_settings.json")
    save_settings(settings, settings_path)

    return output_path


def run_indicator(
    py_path: str,
    candles_path: str,
    symbol: str = "Symbol",
    output: str | None = None,
    open_browser: bool = False,
) -> str:
    """Ejecuta un indicador .py sobre velas y genera HTML."""
    from .pine_engine import PineEngine
    from .pine_viewer import save_indicator_html

    # Cargar velas
    raw = json.loads(Path(candles_path).read_text(encoding="utf-8"))
    if isinstance(raw, dict) and "candles" in raw:
        candles = raw["candles"]
        symbol = symbol or raw.get("symbol", "Symbol")
    elif isinstance(raw, list):
        candles = raw
    else:
        print(f"✗ Formato de velas no reconocido: {candles_path}", file=sys.stderr)
        sys.exit(1)

    # Ejecutar indicador
    engine = PineEngine(py_path)
    result = engine.run(candles)

    # Generar HTML
    if output is None:
        output = str(Path(py_path).with_suffix(".html"))
    out_path = Path(output)
    save_indicator_html(candles, result, engine.settings, out_path, symbol)

    if open_browser:
        webbrowser.open(out_path.resolve().as_uri())

    return str(out_path)


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="pine2py",
        description="Convierte Pine Script v5 a Python y ejecuta indicadores",
    )
    sub = parser.add_subparsers(dest="command")

    # convert
    conv = sub.add_parser("convert", help="Convierte un archivo .pine a .py")
    conv.add_argument("input", help="Archivo .pine de entrada")
    conv.add_argument("-o", "--output", help="Archivo .py de salida (default: mismo nombre)")

    # run
    run = sub.add_parser("run", help="Ejecuta un indicador .py sobre velas y genera HTML")
    run.add_argument("indicator", help="Archivo .py del indicador generado")
    run.add_argument("--candles", "-c", required=True, help="Archivo JSON con velas (cache o backtest)")
    run.add_argument("--symbol", "-s", default="Symbol", help="Nombre del símbolo (default: Symbol)")
    run.add_argument("--output", "-o", help="Archivo HTML de salida (default: mismo nombre que .py)")
    run.add_argument("--open", action="store_true", help="Abrir HTML en el navegador")

    args = parser.parse_args()

    if args.command == "convert":
        out = convert(args.input, args.output)
        print(f"✓ Convertido → {out}")
    elif args.command == "run":
        out = run_indicator(
            args.indicator, args.candles, args.symbol, args.output, args.open,
        )
        print(f"✓ Indicador → {out}")
    else:
        parser.print_help()
        sys.exit(1)


if __name__ == "__main__":
    main()

"""CLI — entry point for converting Pine Script to Python and running indicators.

Usage:
    python -m pine2py convert <file.pine> [-o output.py]
    python -m pine2py run <file.py> --candles <candles.json> [--symbol GOLD] [--open]
"""

from __future__ import annotations

import argparse
import json
import sys
import webbrowser
from pathlib import Path

from pine_lib.lexer import tokenize
from pine_lib.parser import parse
from pine_lib.settings import extract_settings

from .codegen import generate


def convert(input_path: str, output_path: str | None = None) -> str:
    """Converts a .pine file to Python and saves it."""
    source = Path(input_path).read_text(encoding="utf-8")

    # Pipeline: Lexer → Parser → Codegen (settings embedded in the .py)
    tokens = tokenize(source)
    program = parse(tokens)
    settings = extract_settings(program)
    python_code = generate(program, settings)

    # Save — defaults to same directory as .pine with .py extension
    if output_path is None:
        src = Path(input_path).resolve()
        out_dir = src.parent
        out_dir.mkdir(parents=True, exist_ok=True)
        output_path = str(out_dir / src.with_suffix(".py").name)

    py_path = Path(output_path)
    py_path.write_text(python_code, encoding="utf-8")

    return output_path


def run_indicator(
    py_path: str,
    candles_path: str,
    symbol: str = "Symbol",
    output: str | None = None,
    open_browser: bool = False,
) -> str:
    """Runs a .py indicator on candles and generates HTML."""
    from .pine_engine import PineEngine
    from .pine_viewer import save_indicator_html

    # Load candles
    raw = json.loads(Path(candles_path).read_text(encoding="utf-8"))
    if isinstance(raw, dict) and "candles" in raw:
        candles = raw["candles"]
        symbol = symbol or raw.get("symbol", "Symbol")
    elif isinstance(raw, list):
        candles = raw
    else:
        print(f"✗ Unrecognized candle format: {candles_path}", file=sys.stderr)
        sys.exit(1)

    # Run indicator
    engine = PineEngine(py_path)
    result = engine.run(candles)

    # Generate HTML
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
        description="Converts Pine Script v5 to Python and runs indicators",
    )
    sub = parser.add_subparsers(dest="command")

    # convert
    conv = sub.add_parser("convert", help="Converts a .pine file to .py")
    conv.add_argument("input", help="Input .pine file")
    conv.add_argument("-o", "--output", help="Output .py file (default: same name)")

    # run
    run = sub.add_parser("run", help="Runs a .py indicator on candles and generates HTML")
    run.add_argument("indicator", help="Generated indicator .py file")
    run.add_argument("--candles", "-c", required=True, help="JSON file with candles (cache or backtest)")
    run.add_argument("--symbol", "-s", default="Symbol", help="Symbol name (default: Symbol)")
    run.add_argument("--output", "-o", help="Output HTML file (default: same name as .py)")
    run.add_argument("--open", action="store_true", help="Open HTML in browser")

    args = parser.parse_args()

    if args.command == "convert":
        out = convert(args.input, args.output)
        print(f"✓ Converted → {out}")
    elif args.command == "run":
        out = run_indicator(
            args.indicator, args.candles, args.symbol, args.output, args.open,
        )
        print(f"✓ Indicator → {out}")
    else:
        parser.print_help()
        sys.exit(1)


if __name__ == "__main__":
    main()

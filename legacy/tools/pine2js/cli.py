"""CLI — entry point for converting Pine Script to JavaScript.

Usage:
    python -m pine2js convert <file.pine> [-o output.js]
    python -m pine2js runtime [-o runtime.js]
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from pine_lib.lexer import tokenize
from pine_lib.parser import parse
from pine_lib.settings import extract_settings

from .codegen_js import generate


def convert(input_path: str, output_path: str | None = None) -> str:
    """Converts a .pine file to JavaScript and saves it."""
    source = Path(input_path).read_text(encoding="utf-8")

    # Pipeline: Lexer → Parser → AST → Codegen JS
    tokens = tokenize(source)
    program = parse(tokens)
    settings = extract_settings(program)
    js_code = generate(program, settings)

    # Save — by default next to the .pine with .js extension
    if output_path is None:
        src = Path(input_path).resolve()
        out_dir = src.parent
        out_dir.mkdir(parents=True, exist_ok=True)
        output_path = str(out_dir / src.with_suffix(".js").name)

    js_path = Path(output_path)
    js_path.parent.mkdir(parents=True, exist_ok=True)
    js_path.write_text(js_code, encoding="utf-8")

    return output_path


def export_runtime(output_path: str | None = None) -> str:
    """Copies the JavaScript runtime to the specified path."""
    runtime_src = Path(__file__).parent / "runtime.js"
    if not runtime_src.exists():
        print("✗ Runtime file not found", file=sys.stderr)
        sys.exit(1)

    if output_path is None:
        output_path = "pine-runtime.js"

    dst = Path(output_path)
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(runtime_src.read_text(encoding="utf-8"), encoding="utf-8")
    return str(dst)


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="pine2js",
        description="Pine Script v5 → JavaScript converter",
    )
    sub = parser.add_subparsers(dest="command")

    # convert
    conv = sub.add_parser("convert", help="Convert .pine to .js")
    conv.add_argument("input", help="Path to .pine file")
    conv.add_argument("-o", "--output", help="Output .js path")

    # runtime
    rt = sub.add_parser("runtime", help="Export the JS runtime")
    rt.add_argument("-o", "--output", help="Output runtime.js path")

    args = parser.parse_args()

    if args.command == "convert":
        out = convert(args.input, args.output)
        print(f"✓ {out}")
    elif args.command == "runtime":
        out = export_runtime(args.output)
        print(f"✓ Runtime exported to {out}")
    else:
        parser.print_help()
        sys.exit(1)

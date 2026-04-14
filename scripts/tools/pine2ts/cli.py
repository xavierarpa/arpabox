"""CLI — entry point for converting Pine Script to TypeScript.

Usage:
    python -m pine2ts convert <file.pine> [-o output.ts]
    python -m pine2ts runtime [-o runtime.ts]
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from pine_lib.lexer import tokenize
from pine_lib.parser import parse
from pine_lib.settings import extract_settings

from .codegen_ts import generate


def convert(input_path: str, output_path: str | None = None) -> str:
    """Converts a .pine file to TypeScript and saves it."""
    source = Path(input_path).read_text(encoding="utf-8")

    # Pipeline: Lexer → Parser → AST → Codegen TS
    tokens = tokenize(source)
    program = parse(tokens)
    settings = extract_settings(program)
    ts_code = generate(program, settings)

    # Save — by default next to the .pine with .ts extension
    if output_path is None:
        src = Path(input_path).resolve()
        out_dir = src.parent
        out_dir.mkdir(parents=True, exist_ok=True)
        output_path = str(out_dir / src.with_suffix(".ts").name)

    ts_path = Path(output_path)
    ts_path.parent.mkdir(parents=True, exist_ok=True)
    ts_path.write_text(ts_code, encoding="utf-8")

    return output_path


def export_runtime(output_path: str | None = None) -> str:
    """Copies the TypeScript runtime to the specified path."""
    runtime_src = Path(__file__).parent / "runtime.ts"
    if not runtime_src.exists():
        print("✗ Runtime file not found", file=sys.stderr)
        sys.exit(1)

    if output_path is None:
        output_path = "pine-runtime.ts"

    dst = Path(output_path)
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(runtime_src.read_text(encoding="utf-8"), encoding="utf-8")
    return str(dst)


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="pine2ts",
        description="Converts Pine Script v5 to TypeScript (.ts)",
    )
    sub = parser.add_subparsers(dest="command")

    # convert
    conv = sub.add_parser("convert", help="Converts a .pine file to .ts")
    conv.add_argument("input", help="Input .pine file")
    conv.add_argument("-o", "--output", help="Output .ts file (default: same name)")

    # runtime
    rt_cmd = sub.add_parser("runtime", help="Exports the TypeScript runtime file")
    rt_cmd.add_argument("-o", "--output", help="Output path (default: pine-runtime.ts)")

    args = parser.parse_args()

    if args.command == "convert":
        out = convert(args.input, args.output)
        print(f"✓ Converted → {out}")
    elif args.command == "runtime":
        out = export_runtime(args.output)
        print(f"✓ Runtime → {out}")
    else:
        parser.print_help()
        sys.exit(1)


if __name__ == "__main__":
    main()

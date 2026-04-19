"""CLI — entry point for converting Pine Script to MQL5.

Usage:
    python -m pine2mq5 convert <file.pine> [-o output.mq5]
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from pine_lib.lexer import tokenize
from pine_lib.parser import parse
from pine_lib.settings import extract_settings

from .codegen_mq5 import generate


def convert(input_path: str, output_path: str | None = None) -> str:
    """Converts a .pine file to MQL5 and saves it."""
    source = Path(input_path).read_text(encoding="utf-8")

    # Pipeline: Lexer → Parser → AST → Codegen MQ5
    tokens = tokenize(source)
    program = parse(tokens)
    settings = extract_settings(program)
    mq5_code = generate(program, settings)

    # Save — by default next to the .pine with .mq5 extension
    if output_path is None:
        src = Path(input_path).resolve()
        out_dir = src.parent
        out_dir.mkdir(parents=True, exist_ok=True)
        output_path = str(out_dir / src.with_suffix(".mq5").name)

    mq5_path = Path(output_path)
    mq5_path.parent.mkdir(parents=True, exist_ok=True)
    mq5_path.write_text(mq5_code, encoding="utf-8")

    return output_path


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="pine2mq5",
        description="Converts Pine Script v5 to MQL5 (.mq5 indicator)",
    )
    sub = parser.add_subparsers(dest="command")

    # convert
    conv = sub.add_parser("convert", help="Converts a .pine file to .mq5")
    conv.add_argument("input", help="Input .pine file")
    conv.add_argument("-o", "--output", help="Output .mq5 file (default: same name)")

    args = parser.parse_args()

    if args.command == "convert":
        out = convert(args.input, args.output)
        print(f"✓ Converted → {out}")
    else:
        parser.print_help()
        sys.exit(1)


if __name__ == "__main__":
    main()

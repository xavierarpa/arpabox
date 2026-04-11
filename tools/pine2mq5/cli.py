"""CLI — punto de entrada para convertir Pine Script a MQL5.

Uso:
    python -m tools.pine2mq5 convert <archivo.pine> [-o salida.mq5]
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from tools.pine_lib.lexer import tokenize
from tools.pine_lib.parser import parse
from tools.pine_lib.settings import extract_settings

from .codegen_mq5 import generate


def convert(input_path: str, output_path: str | None = None, target: str = "Indicators") -> str:
    """Convierte un archivo .pine a MQL5 y lo guarda."""
    source = Path(input_path).read_text(encoding="utf-8")

    # Pipeline: Lexer → Parser → AST → Codegen MQ5
    tokens = tokenize(source)
    program = parse(tokens)
    settings = extract_settings(program)
    mq5_code = generate(program, settings)

    # Guardar — por defecto junto al .pine con extensión .mq5
    if output_path is None:
        src = Path(input_path).resolve()
        out_dir = src.parent
        # Si está en .../Scripts/Pines/..., redirigir a Scripts/MQL5/{target}
        parts = src.parts
        for i, part in enumerate(parts):
            if part == "Scripts" and i + 1 < len(parts) and parts[i + 1] == "Pines":
                out_dir = Path(*parts[:i + 1]) / "MQL5" / target
                break
        out_dir.mkdir(parents=True, exist_ok=True)
        output_path = str(out_dir / src.with_suffix(".mq5").name)

    mq5_path = Path(output_path)
    mq5_path.parent.mkdir(parents=True, exist_ok=True)
    mq5_path.write_text(mq5_code, encoding="utf-8")

    return output_path


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="pine2mq5",
        description="Convierte Pine Script v5 a MQL5 (indicador .mq5)",
    )
    sub = parser.add_subparsers(dest="command")

    # convert
    conv = sub.add_parser("convert", help="Convierte un archivo .pine a .mq5")
    conv.add_argument("input", help="Archivo .pine de entrada")
    conv.add_argument("-o", "--output", help="Archivo .mq5 de salida (default: mismo nombre)")
    conv.add_argument("-t", "--target", choices=["Indicators", "Experts"], default="Indicators",
                      help="Carpeta destino en MQL5 (default: Indicators)")

    args = parser.parse_args()

    if args.command == "convert":
        out = convert(args.input, args.output, args.target)
        print(f"✓ Convertido → {out}")
    else:
        parser.print_help()
        sys.exit(1)


if __name__ == "__main__":
    main()

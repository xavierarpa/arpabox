"""CLI — punto de entrada para convertir Pine Script a Python.

Uso:
    python -m tools.pine2py convert <archivo.pine> [-o salida.py]
    python -m tools.pine2py convert Indicators/Pines/ArpaBox_Indicator_v2.pine
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from .lexer import tokenize
from .parser import parse
from .codegen import generate


def convert(input_path: str, output_path: str | None = None) -> str:
    """Convierte un archivo .pine a Python y lo guarda."""
    source = Path(input_path).read_text(encoding="utf-8")

    # Pipeline: Lexer → Parser → Codegen
    tokens = tokenize(source)
    program = parse(tokens)
    python_code = generate(program)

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

    Path(output_path).write_text(python_code, encoding="utf-8")
    return output_path


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="pine2py",
        description="Convierte Pine Script v5 a Python",
    )
    sub = parser.add_subparsers(dest="command")

    # convert
    conv = sub.add_parser("convert", help="Convierte un archivo .pine a .py")
    conv.add_argument("input", help="Archivo .pine de entrada")
    conv.add_argument("-o", "--output", help="Archivo .py de salida (default: mismo nombre)")

    args = parser.parse_args()

    if args.command == "convert":
        out = convert(args.input, args.output)
        print(f"✓ Convertido → {out}")
    else:
        parser.print_help()
        sys.exit(1)


if __name__ == "__main__":
    main()

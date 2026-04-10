"""CLI — punto de entrada para fusionar SubIndicadores Pine Script.

Uso:
    python -m tools.pines2pine merge [--manifest PATH] [--dry-run]
    python -m tools.pines2pine scan  [--manifest PATH]
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from .merger import load_manifest, merge_engines, scan_symbols, _strip_header

# Forzar UTF-8 en stdout (Windows cp1252 no soporta caracteres decorativos)
if sys.stdout.encoding != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]


def merge(manifest_path: str = "tools/pines2pine/manifest.json", dry_run: bool = False) -> str:
    """Lee el manifiesto, fusiona los SubIndicadores y genera el archivo de salida."""
    base_dir = Path.cwd()
    manifest = load_manifest(manifest_path, base_dir)

    output = merge_engines(manifest, base_dir)

    if dry_run:
        print(output)
        return ""

    out_path = base_dir / manifest.output
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(output, encoding="utf-8")
    return str(out_path)


def scan(manifest_path: str = "tools/pines2pine/manifest.json") -> None:
    """Escanea los SubIndicadores y muestra símbolos + posibles conflictos."""
    base_dir = Path.cwd()
    manifest = load_manifest(manifest_path, base_dir)

    all_symbols: dict[str, dict[str, list[str]]] = {}
    for engine in manifest.engines:
        filepath = base_dir / engine.file
        source = filepath.read_text(encoding="utf-8")
        body = _strip_header(source)
        symbols = scan_symbols(body)
        all_symbols[engine.name] = symbols

    # Mostrar símbolos por motor
    for engine_name, symbols in all_symbols.items():
        print(f"\n{'═' * 60}")
        print(f"  {engine_name}")
        print(f"{'═' * 60}")
        for category, names in symbols.items():
            if names:
                print(f"  {category}: {', '.join(names)}")

    # Detectar conflictos (mismo nombre en múltiples motores)
    name_to_engines: dict[str, list[str]] = {}
    for engine_name, symbols in all_symbols.items():
        for category, names in symbols.items():
            for name in names:
                name_to_engines.setdefault(name, []).append(engine_name)

    conflicts = {
        name: engines
        for name, engines in name_to_engines.items()
        if len(engines) > 1
    }

    # Separar compartidos (en shared_constants/shared_functions) de conflictos reales
    shared_names = set(manifest.shared_constants + manifest.shared_functions)
    real_conflicts = {
        name: engines
        for name, engines in conflicts.items()
        if name not in shared_names
    }

    if real_conflicts:
        print(f"\n{'─' * 60}")
        print("  ⚠ CONFLICTOS (mismo nombre en múltiples motores):")
        print(f"{'─' * 60}")
        for name, engines in sorted(real_conflicts.items()):
            # Verificar si ya tiene rename en el manifest
            has_rename = any(
                name in e.renames
                for e in manifest.engines
                if e.name in engines
            )
            status = "✓ rename definido" if has_rename else "✗ SIN RENAME"
            print(f"  {name:30s} → {', '.join(engines)}  [{status}]")

    shared_hits = {n for n in conflicts if n in shared_names}
    if shared_hits:
        print(f"\n  ℹ Compartidos (deduplicados): {', '.join(sorted(shared_hits))}")

    if not real_conflicts:
        print(f"\n  ✓ Sin conflictos de nombres.")


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="pines2pine",
        description="Fusiona SubIndicadores Pine Script en un indicador unificado",
    )
    sub = parser.add_subparsers(dest="cmd")

    # merge
    merge_p = sub.add_parser("merge", help="Fusionar SubIndicadores")
    merge_p.add_argument(
        "--manifest", default="tools/pines2pine/manifest.json",
        help="Ruta al manifiesto JSON (default: tools/pines2pine/manifest.json)",
    )
    merge_p.add_argument(
        "--dry-run", action="store_true",
        help="Imprimir resultado en stdout sin escribir archivo",
    )

    # scan
    scan_p = sub.add_parser("scan", help="Escanear símbolos y detectar conflictos")
    scan_p.add_argument(
        "--manifest", default="tools/pines2pine/manifest.json",
        help="Ruta al manifiesto JSON",
    )

    args = parser.parse_args()
    if args.cmd == "merge":
        out = merge(args.manifest, args.dry_run)
        if out:
            print(f"✓ Generado: {out}")
    elif args.cmd == "scan":
        scan(args.manifest)
    else:
        parser.print_help()
        sys.exit(1)

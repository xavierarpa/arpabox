"""CLI — entry point for merging Pine Script SubIndicators.

Usage:
    python -m pines2pine merge <manifest.json> [--dry-run]
    python -m pines2pine scan  <manifest.json>
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

from .merger import load_manifest, merge_engines, extract_symbols

# Force UTF-8 on stdout (Windows cp1252 doesn't support decorative characters)
if sys.stdout.encoding != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]


def merge(manifest_path: str, dry_run: bool = False) -> str:
    """Read the manifest, merge the SubIndicators, and generate the output file."""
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


def scan(manifest_path: str) -> None:
    """Scan the SubIndicators and display symbols + potential conflicts."""
    base_dir = Path.cwd()
    manifest = load_manifest(manifest_path, base_dir)

    all_symbols: dict[str, dict[str, list[str]]] = {}
    for engine in manifest.engines:
        filepath = base_dir / engine.file
        source = filepath.read_text(encoding="utf-8")
        symbols = extract_symbols(source)
        all_symbols[engine.name] = symbols

    # Display symbols per engine
    for engine_name, symbols in all_symbols.items():
        print(f"\n{'═' * 60}")
        print(f"  {engine_name}")
        print(f"{'═' * 60}")
        for category, names in symbols.items():
            if names:
                print(f"  {category}: {', '.join(names)}")

    # Detect conflicts (same name in multiple engines)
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

    # Separate shared (in shared_constants/shared_functions) from real conflicts
    shared_names = set(manifest.shared_constants + manifest.shared_functions)
    real_conflicts = {
        name: engines
        for name, engines in conflicts.items()
        if name not in shared_names
    }

    if real_conflicts:
        print(f"\n{'─' * 60}")
        print("  ⚠ CONFLICTS (same name in multiple engines):")
        print(f"{'─' * 60}")
        for name, engines in sorted(real_conflicts.items()):
            # Check if rename is already defined in the manifest
            has_rename = any(
                name in e.renames
                for e in manifest.engines
                if e.name in engines
            )
            status = "✓ rename defined" if has_rename else "✗ NO RENAME"
            print(f"  {name:30s} → {', '.join(engines)}  [{status}]")

    shared_hits = {n for n in conflicts if n in shared_names}
    if shared_hits:
        print(f"\n  ℹ Shared (deduplicated): {', '.join(sorted(shared_hits))}")

    if not real_conflicts:
        print(f"\n  ✓ No name conflicts.")


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="pines2pine",
        description="Merge Pine Script SubIndicators into a unified indicator",
    )
    sub = parser.add_subparsers(dest="cmd")

    # merge
    merge_p = sub.add_parser("merge", help="Merge SubIndicators")
    merge_p.add_argument(
        "manifest",
        help="Path to the JSON manifest",
    )
    merge_p.add_argument(
        "--dry-run", action="store_true",
        help="Print result to stdout without writing file",
    )

    # scan
    scan_p = sub.add_parser("scan", help="Scan symbols and detect conflicts")
    scan_p.add_argument(
        "manifest",
        help="Path to the JSON manifest",
    )

    args = parser.parse_args()
    if args.cmd == "merge":
        out = merge(args.manifest, args.dry_run)
        if out:
            print(f"✓ Generated: {out}")
    elif args.cmd == "scan":
        scan(args.manifest)
    else:
        parser.print_help()
        sys.exit(1)

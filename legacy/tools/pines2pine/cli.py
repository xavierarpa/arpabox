"""CLI — entry point for merging Pine Script SubIndicators.

Usage:
    # With manifest (existing flow):
    python -m pines2pine merge <manifest.json> [--dry-run]

    # Without manifest (auto mode):
    python -m pines2pine merge file1.pine file2.pine -o output.pine

    # Scan symbols:
    python -m pines2pine scan <manifest.json>
    python -m pines2pine scan file1.pine file2.pine

    # Generate manifest from files:
    python -m pines2pine generate-manifest file1.pine file2.pine -o manifest.json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .merger import (
    build_manifest_from_files,
    extract_symbols,
    load_manifest,
    manifest_to_dict,
    merge_engines,
)

# Force UTF-8 on stdout (Windows cp1252 doesn't support decorative characters)
if sys.stdout.encoding != "utf-8":
    sys.stdout.reconfigure(encoding="utf-8")  # type: ignore[union-attr]


def _filter_engines(
    manifest: "Manifest",
    include: list[str] | None,
    exclude: list[str] | None,
) -> "Manifest":
    """Return a copy of the manifest with engines filtered by include/exclude."""
    engines = manifest.engines

    if include:
        include_lower = [n.lower() for n in include]
        engines = [e for e in engines if e.name.lower() in include_lower]
        if not engines:
            available = [e.name for e in manifest.engines]
            raise SystemExit(
                f"No engines matched --include {include}. "
                f"Available: {available}"
            )

    if exclude:
        exclude_lower = [n.lower() for n in exclude]
        engines = [e for e in engines if e.name.lower() not in exclude_lower]
        if not engines:
            raise SystemExit("All engines excluded. Nothing to merge.")

    # Return a shallow copy with filtered engines
    from dataclasses import replace
    return replace(manifest, engines=engines)


def _is_manifest(path: str) -> bool:
    """True if the path points to a JSON manifest (not a .pine file)."""
    return path.endswith(".json")


def _resolve_manifest(
    args_files: list[str],
    output: str | None = None,
    include: list[str] | None = None,
    exclude: list[str] | None = None,
) -> "Manifest":
    """Resolve a Manifest from either a JSON path or a list of .pine files.

    Special case: when given a single .pine file and a ``subindicators/``
    directory exists next to it, the .pine is treated as the **output** and
    the subindicators are used as source engines.
    """
    base_dir = Path.cwd()

    if len(args_files) == 1 and _is_manifest(args_files[0]):
        # Traditional manifest mode
        manifest = load_manifest(args_files[0], base_dir)
    elif len(args_files) == 1 and args_files[0].endswith(".pine"):
        # Single .pine — check for subindicators/ convention
        pine_path = base_dir / args_files[0]
        sub_dir = pine_path.parent / "subindicators"
        if sub_dir.is_dir():
            # Auto-discover source engines from subindicators/
            sources = sorted(
                str(p.relative_to(base_dir))
                for p in sub_dir.glob("*.pine")
            )
            if not sources:
                raise SystemExit(
                    f"No .pine files found in {sub_dir}. "
                    "Place source engines there or pass them explicitly."
                )
            manifest = build_manifest_from_files(
                sources, base_dir, output=output or args_files[0],
            )
        else:
            # No subindicators/ — treat the file as a single source
            manifest = build_manifest_from_files(
                args_files, base_dir, output=output,
            )
    else:
        # Auto mode: multiple .pine files directly
        pine_files = args_files
        for f in pine_files:
            if not (base_dir / f).exists():
                raise SystemExit(f"File not found: {f}")
        manifest = build_manifest_from_files(
            pine_files, base_dir, output=output,
        )

    return _filter_engines(manifest, include, exclude)


def merge(
    files: list[str],
    dry_run: bool = False,
    include: list[str] | None = None,
    exclude: list[str] | None = None,
    output: str | None = None,
    save_manifest: str | None = None,
) -> str:
    """Read manifest or .pine files, merge SubIndicators, generate output."""
    base_dir = Path.cwd()
    manifest = _resolve_manifest(files, output=output, include=include, exclude=exclude)

    result = merge_engines(manifest, base_dir)

    if dry_run:
        print(result)
        return ""

    out_path = base_dir / (output or manifest.output)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(result, encoding="utf-8")

    # Optionally persist the auto-generated manifest
    if save_manifest:
        manifest_path = base_dir / save_manifest
        manifest_path.parent.mkdir(parents=True, exist_ok=True)
        manifest_path.write_text(
            json.dumps(manifest_to_dict(manifest), indent=4, ensure_ascii=False),
            encoding="utf-8",
        )
        print(f"✓ Manifest saved: {save_manifest}")

    return str(out_path)


def list_engines(files: list[str]) -> None:
    """List available engines from manifest or auto-detected from files."""
    manifest = _resolve_manifest(files)
    source = "manifest" if len(files) == 1 and _is_manifest(files[0]) else "auto-detected"
    print(f"\nEngines ({source}):")
    print(f"{'─' * 50}")
    for i, engine in enumerate(manifest.engines, 1):
        print(f"  {i}. {engine.name:20s}  prefix={engine.prefix:4s}  file={engine.file}")
    print(f"{'─' * 50}")
    print(f"Output: {manifest.output}")


def scan(files: list[str], include: list[str] | None = None, exclude: list[str] | None = None) -> None:
    """Scan SubIndicators and display symbols + potential conflicts."""
    base_dir = Path.cwd()
    manifest = _resolve_manifest(files, include=include, exclude=exclude)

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

    # In auto mode, show proposed renames
    auto_mode = not (len(files) == 1 and _is_manifest(files[0]))
    if auto_mode and manifest.engines:
        has_renames = any(e.renames for e in manifest.engines)
        if has_renames:
            print(f"\n{'─' * 60}")
            print("  Auto-generated renames:")
            print(f"{'─' * 60}")
            for engine in manifest.engines:
                if engine.renames:
                    print(f"\n  {engine.name} (prefix: {engine.prefix}):")
                    for old, new in sorted(engine.renames.items()):
                        print(f"    {old:30s} → {new}")


def generate_manifest(
    files: list[str],
    output: str = "manifest.json",
    pine_output: str | None = None,
    indicator_name: str | None = None,
    shorttitle: str | None = None,
) -> str:
    """Generate a manifest.json from .pine files for later reuse."""
    base_dir = Path.cwd()
    manifest = build_manifest_from_files(
        files, base_dir,
        output=pine_output,
        indicator_name=indicator_name,
        shorttitle=shorttitle,
    )

    out_path = base_dir / output
    # Safety: refuse to overwrite .pine files with JSON
    if out_path.suffix == ".pine":
        raise SystemExit(f"Error: --output is a .pine file ({out_path}). Use --pine-output for the target .pine path.")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(
        json.dumps(manifest_to_dict(manifest), indent=4, ensure_ascii=False),
        encoding="utf-8",
    )
    return str(out_path)


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="pines2pine",
        description="Merge Pine Script SubIndicators into a unified indicator",
    )
    sub = parser.add_subparsers(dest="cmd")

    # Common arguments for engine filtering
    def add_filter_args(p: argparse.ArgumentParser) -> None:
        p.add_argument(
            "--include", "-i", nargs="+", metavar="ENGINE",
            help="Only include these engines (by name, case-insensitive)",
        )
        p.add_argument(
            "--exclude", "-e", nargs="+", metavar="ENGINE",
            help="Exclude these engines (by name, case-insensitive)",
        )

    # merge — accepts manifest.json OR .pine files directly
    merge_p = sub.add_parser(
        "merge",
        help="Merge SubIndicators (from manifest.json or .pine files)",
    )
    merge_p.add_argument(
        "files", nargs="+",
        help="Path to manifest.json OR one or more .pine files",
    )
    merge_p.add_argument(
        "--dry-run", action="store_true",
        help="Print result to stdout without writing file",
    )
    merge_p.add_argument(
        "--output", "-o", metavar="PATH",
        help="Override the output .pine file path",
    )
    merge_p.add_argument(
        "--save-manifest", metavar="PATH",
        help="Save the (auto-generated) manifest to a JSON file",
    )
    add_filter_args(merge_p)

    # scan — accepts manifest.json OR .pine files
    scan_p = sub.add_parser(
        "scan",
        help="Scan symbols and detect conflicts",
    )
    scan_p.add_argument(
        "files", nargs="+",
        help="Path to manifest.json OR one or more .pine files",
    )
    add_filter_args(scan_p)

    # list — accepts manifest.json OR .pine files
    list_p = sub.add_parser("list", help="List engines")
    list_p.add_argument(
        "files", nargs="+",
        help="Path to manifest.json OR one or more .pine files",
    )

    # generate-manifest — create a manifest from .pine files
    gen_p = sub.add_parser(
        "generate-manifest",
        help="Generate manifest.json from .pine files",
    )
    gen_p.add_argument(
        "files", nargs="+",
        help="One or more .pine files to include",
    )
    gen_p.add_argument(
        "--output", "-o", metavar="PATH", default="manifest.json",
        help="Output manifest path (default: manifest.json)",
    )
    gen_p.add_argument(
        "--pine-output", metavar="PINE",
        help="Target .pine output file (for metadata extraction and manifest output field)",
    )
    gen_p.add_argument(
        "--name", metavar="NAME", default=None,
        help="Indicator name (default: extracted from --pine-output, or derived from filename)",
    )
    gen_p.add_argument(
        "--shorttitle", metavar="TITLE", default=None,
        help="Short title (default: extracted from --pine-output or 'Merged')",
    )

    args = parser.parse_args()
    if args.cmd == "merge":
        out = merge(
            args.files,
            dry_run=args.dry_run,
            include=args.include,
            exclude=args.exclude,
            output=args.output,
            save_manifest=args.save_manifest,
        )
        if out:
            print(f"✓ Generated: {out}")
    elif args.cmd == "scan":
        scan(args.files, include=args.include, exclude=args.exclude)
    elif args.cmd == "list":
        list_engines(args.files)
    elif args.cmd == "generate-manifest":
        out = generate_manifest(
            args.files,
            output=args.output,
            pine_output=args.pine_output,
            indicator_name=args.name,
            shorttitle=args.shorttitle,
        )
        print(f"✓ Manifest generated: {out}")
    else:
        parser.print_help()
        sys.exit(1)

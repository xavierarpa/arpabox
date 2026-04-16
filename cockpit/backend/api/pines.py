"""Pines API — list, read, parse inputs, and update .pine files."""

import re
import sys
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel

from ..core.config import get_settings

router = APIRouter(tags=["pines"])

# Safe filename — no path traversal
_SAFE_NAME = re.compile(r"^[\w\-]+\.pine$")

# ─── Models ──────────────────────────────────────────────────────────────────


class PineInputMeta(BaseModel):
    key: str
    var: str
    group: str
    title: str
    type: str
    value: Any
    default: Any
    min: float | int | None = None
    max: float | int | None = None
    step: float | int | None = None
    options: list[Any] | None = None
    tooltip: str | None = None


class PineFileInfo(BaseModel):
    filename: str
    path: str
    kind: str  # "indicator" | "strategy"
    name: str
    input_count: int
    group_count: int
    variants: dict[str, bool]  # {"py": True, "ts": False, "mq5": False}
    subfolder: str  # "" for root, "subindicators", "substrategies"


class PineDetail(BaseModel):
    filename: str
    path: str
    kind: str
    name: str
    source: str
    inputs: list[PineInputMeta]
    variants: dict[str, bool]


class PineInputUpdate(BaseModel):
    inputs: dict[str, Any]  # var_name → new_value


# ─── Helpers ─────────────────────────────────────────────────────────────────


def _pine_dir() -> Path:
    return get_settings().workspace_root / "scripts" / "pines" / "pine"


def _ts_dir() -> Path:
    return get_settings().workspace_root / "scripts" / "pines" / "ts"


def _js_dir() -> Path:
    return get_settings().workspace_root / "scripts" / "pines" / "js"


def _variant_dirs() -> dict[str, Path]:
    root = get_settings().workspace_root / "scripts" / "pines"
    return {
        "py": root / "py",
        "ts": root / "ts",
        "js": root / "js",
        "mq5": root / "mq5",
    }


def _check_variants(stem: str) -> dict[str, bool]:
    """Check which transpiled variants exist for a given pine file stem.

    All variant dirs are searched recursively since mq5 has subdirs
    (indicators/, experts/) and future transpilers may use subdirs too.
    """
    exts = {"py": ".py", "ts": ".ts", "js": ".js", "mq5": ".mq5"}
    result: dict[str, bool] = {}
    for key, base_dir in _variant_dirs().items():
        ext = exts[key]
        result[key] = any(base_dir.rglob(f"{stem}{ext}"))
    return result


def _detect_kind(source: str) -> str:
    """Detect if a .pine file is an indicator or strategy."""
    for line in source.splitlines()[:30]:
        stripped = line.strip()
        if stripped.startswith("strategy("):
            return "strategy"
        if stripped.startswith("indicator("):
            return "indicator"
    return "indicator"


def _extract_name(source: str) -> str:
    """Extract the name from indicator/strategy declaration."""
    for line in source.splitlines()[:30]:
        stripped = line.strip()
        m = re.match(r'(?:indicator|strategy)\(\s*"([^"]+)"', stripped)
        if m:
            return m.group(1)
    return "Unknown"


def _parse_inputs_via_ast(source: str) -> list[dict[str, Any]]:
    """Parse inputs from .pine source using pine_lib AST parser."""
    settings = get_settings()
    tools_dir = settings.workspace_root / "scripts" / "tools"

    # Add tools dir to sys.path so we can import pine_lib
    tools_str = str(tools_dir)
    if tools_str not in sys.path:
        sys.path.insert(0, tools_str)

    try:
        from pine_lib.lexer import tokenize
        from pine_lib.parser import parse
        from pine_lib.settings import extract_settings

        tokens = tokenize(source)
        prog = parse(tokens)
        meta = extract_settings(prog)
        return meta.get("inputs", [])
    except Exception:
        # Fallback: regex-based extraction
        return _parse_inputs_regex(source)


def _parse_inputs_regex(source: str) -> list[dict[str, Any]]:
    """Fallback regex parser for input.*() declarations."""
    inputs: list[dict[str, Any]] = []
    pattern = re.compile(
        r"^(\w+)\s*=\s*input\.(bool|int|float|string|color|session|source)\("
    )
    for line in source.splitlines():
        m = pattern.match(line.strip())
        if not m:
            continue
        var_name = m.group(1)
        input_type = m.group(2)

        # Extract default value (first arg)
        call_start = line.index("(") + 1
        rest = line[call_start:]

        # Extract title from second positional arg or title=
        title_m = re.search(r'"([^"]*)"', rest)
        title = title_m.group(1) if title_m else var_name

        # Extract group
        group_m = re.search(r'group\s*=\s*(\w+)', rest)
        group = group_m.group(1) if group_m else ""

        inputs.append({
            "key": f"{group}::{title}" if group else title,
            "var": var_name,
            "group": group,
            "title": title,
            "type": input_type,
            "value": None,
            "default": None,
        })
    return inputs


def _update_input_value(source: str, var_name: str, new_value: Any) -> str:
    """Replace the default value in an input.*() call for a given variable.

    Works by finding the line `var_name = input.TYPE(DEFAULT, ...)` and
    replacing the first argument (the default) with the new value.
    """
    lines = source.splitlines(keepends=True)
    # Pattern: varname = input.TYPE(  default_value  , ...  or  default_value  )
    pat = re.compile(
        rf"^(\s*{re.escape(var_name)}\s*=\s*input\.\w+\()(.+)$"
    )
    for i, line in enumerate(lines):
        m = pat.match(line)
        if not m:
            continue
        prefix = m.group(1)  # e.g. "i_bxLookback = input.int("
        rest = m.group(2)    # e.g. '1,      "Swing Lookback",  group=GRP_BOX, ...)\n'

        # Find the extent of the first argument (handles strings, numbers, bools)
        new_rest = _replace_first_arg(rest, new_value)
        lines[i] = prefix + new_rest
        break
    return "".join(lines)


def _replace_first_arg(rest: str, new_value: Any) -> str:
    """Replace the first argument in a function call's remaining text."""
    # Skip whitespace
    idx = 0
    while idx < len(rest) and rest[idx] in " \t":
        idx += 1

    # Determine end of first argument
    if rest[idx] == '"':
        # String literal — find closing quote
        end = rest.index('"', idx + 1) + 1
    elif rest[idx] == "'":
        end = rest.index("'", idx + 1) + 1
    else:
        # Number, bool, identifier — find next comma or )
        end = idx
        while end < len(rest) and rest[end] not in ",)":
            end += 1

    # Format the new value
    if isinstance(new_value, bool):
        formatted = "true" if new_value else "false"
    elif isinstance(new_value, str):
        formatted = f'"{new_value}"'
    elif isinstance(new_value, float):
        # Keep minimal decimals
        formatted = f"{new_value:g}"
    elif isinstance(new_value, int):
        formatted = str(new_value)
    else:
        formatted = str(new_value)

    return rest[:idx] + formatted + rest[end:]


# ─── Routes ──────────────────────────────────────────────────────────────────


@router.get("/pines")
async def list_pines() -> list[PineFileInfo]:
    """List all .pine files with metadata and transpiled variants."""
    pine_dir = _pine_dir()
    if not pine_dir.is_dir():
        return []

    result: list[PineFileInfo] = []
    for f in sorted(pine_dir.rglob("*.pine")):
        source = f.read_text(encoding="utf-8")
        inputs = _parse_inputs_via_ast(source)
        groups = {inp.get("group", "") for inp in inputs if inp.get("group")}

        # Subfolder relative to pine_dir (e.g. "subindicators", "substrategies", "")
        rel = f.parent.relative_to(pine_dir)
        subfolder = str(rel).replace("\\", "/") if rel != Path(".") else ""

        result.append(PineFileInfo(
            filename=f.name,
            path=str(f.relative_to(get_settings().workspace_root)).replace("\\", "/"),
            kind=_detect_kind(source),
            name=_extract_name(source),
            input_count=len(inputs),
            group_count=len(groups),
            variants=_check_variants(f.stem),
            subfolder=subfolder,
        ))

    return result


def _compile_pine_to_js(pine_path: Path, js_path: Path) -> None:
    """Compile a .pine file to .js using pine2js."""
    tools_dir = get_settings().workspace_root / "scripts" / "tools"
    tools_str = str(tools_dir)
    if tools_str not in sys.path:
        sys.path.insert(0, tools_str)

    from pine2js.cli import convert
    convert(str(pine_path), str(js_path))


@router.get("/pines/js/{pine_path:path}")
async def get_pine_js(pine_path: str) -> PlainTextResponse:
    """Serve compiled JS for a pine file. Compiles .pine→.js on-demand via pine2js."""
    parts = pine_path.replace("\\", "/").split("/")
    for part in parts:
        if part in (".", "..") or not part:
            raise HTTPException(400, "Invalid path")
    if not parts[-1].endswith(".pine"):
        raise HTTPException(400, "Invalid filename")

    stem = parts[-1].removesuffix(".pine")
    pine_file = _pine_dir() / pine_path
    js_path = _js_dir() / f"{stem}.js"

    if not pine_file.is_file():
        raise HTTPException(404, f"Pine file not found: {pine_path}")

    # Compile if .js missing or older than .pine
    if not js_path.is_file() or js_path.stat().st_mtime < pine_file.stat().st_mtime:
        try:
            _compile_pine_to_js(pine_file, js_path)
        except Exception as exc:
            raise HTTPException(500, f"Compilation failed: {exc}")

    js_text = js_path.read_text(encoding="utf-8")
    return PlainTextResponse(js_text, media_type="application/javascript")


@router.get("/pines/{pine_path:path}")
async def get_pine(pine_path: str) -> PineDetail:
    """Get full details of a .pine file: source code + parsed inputs.

    pine_path can be ``BoxEngine.pine`` or ``subindicators/BoxEngine.pine``.
    """
    # Validate each segment
    parts = pine_path.replace("\\", "/").split("/")
    for part in parts:
        if part in (".", "..") or not part:
            raise HTTPException(400, "Invalid path")
    if not parts[-1].endswith(".pine"):
        raise HTTPException(400, "Invalid filename")

    resolved = _pine_dir() / pine_path
    if not resolved.is_file():
        raise HTTPException(404, f"Pine file not found: {pine_path}")

    source = resolved.read_text(encoding="utf-8")
    raw_inputs = _parse_inputs_via_ast(source)
    inputs = [PineInputMeta(**inp) for inp in raw_inputs]

    return PineDetail(
        filename=resolved.name,
        path=str(resolved.relative_to(get_settings().workspace_root)).replace("\\", "/"),
        kind=_detect_kind(source),
        name=_extract_name(source),
        source=source,
        inputs=inputs,
        variants=_check_variants(resolved.stem),
    )


@router.put("/pines/{pine_path:path}/inputs")
async def update_pine_inputs(pine_path: str, body: PineInputUpdate) -> PineDetail:
    """Update input default values in a .pine file and return updated detail."""
    parts = pine_path.replace("\\", "/").split("/")
    for part in parts:
        if part in (".", "..") or not part:
            raise HTTPException(400, "Invalid path")
    if not parts[-1].endswith(".pine"):
        raise HTTPException(400, "Invalid filename")

    resolved = _pine_dir() / pine_path
    if not resolved.is_file():
        raise HTTPException(404, f"Pine file not found: {pine_path}")

    source = resolved.read_text(encoding="utf-8")

    # Validate that all var names exist in the file
    raw_inputs = _parse_inputs_via_ast(source)
    known_vars = {inp["var"] for inp in raw_inputs}
    for var_name in body.inputs:
        if var_name not in known_vars:
            raise HTTPException(400, f"Unknown input variable: {var_name}")

    # Apply each update
    for var_name, new_value in body.inputs.items():
        source = _update_input_value(source, var_name, new_value)

    # Write back
    resolved.write_text(source, encoding="utf-8")

    # Re-parse and return updated detail
    updated_inputs = _parse_inputs_via_ast(source)

    return PineDetail(
        filename=resolved.name,
        path=str(resolved.relative_to(get_settings().workspace_root)).replace("\\", "/"),
        kind=_detect_kind(source),
        name=_extract_name(source),
        source=source,
        inputs=[PineInputMeta(**inp) for inp in updated_inputs],
        variants=_check_variants(resolved.stem),
    )




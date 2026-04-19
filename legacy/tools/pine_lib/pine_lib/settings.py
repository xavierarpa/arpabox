"""Settings — extracts input and style metadata from the Pine Script AST.

Generates a JSON companion (_settings.json) with the structure:
{
  "indicator": "name",
  "inputs": [...],
  "styles": [...]
}

Input keys use the format "group::title" to avoid collisions.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from . import ast_nodes as ast


def extract_settings(prog: ast.Program) -> dict[str, Any]:
    """Traverses the AST and extracts inputs + styles as metadata."""
    indicator_name = _extract_indicator_name(prog)
    constants = _collect_constants(prog)
    inputs = _extract_inputs(prog, constants)
    styles = _extract_styles(prog)

    return {
        "indicator": indicator_name,
        "inputs": inputs,
        "styles": styles,
    }


def save_settings(settings: dict[str, Any], path: Path) -> None:
    """Saves the settings JSON."""
    path.write_text(json.dumps(settings, indent=2, ensure_ascii=False), encoding="utf-8")


# ─── Internals ───────────────────────────────────────────────────────────────

def _extract_indicator_name(prog: ast.Program) -> str:
    for stmt in prog.statements:
        if isinstance(stmt, ast.IndicatorDecl):
            if stmt.args and isinstance(stmt.args[0], ast.StringLit):
                return stmt.args[0].value
            if "title" in stmt.kwargs and isinstance(stmt.kwargs["title"], ast.StringLit):
                return stmt.kwargs["title"].value
            if "shorttitle" in stmt.kwargs and isinstance(stmt.kwargs["shorttitle"], ast.StringLit):
                return stmt.kwargs["shorttitle"].value
    return "Indicator"


def _collect_constants(prog: ast.Program) -> dict[str, str]:
    """Collects simple string constant assignments (e.g. GRP_BOX = '...').

    NOTE: This only collects the FIRST assignment per name to avoid
    last-write-wins when a variable is reassigned (e.g. GRP_BOX used
    for both '▸ Box Engine' and '▸ Moving Average').
    """
    consts: dict[str, str] = {}
    for stmt in prog.statements:
        if isinstance(stmt, ast.VarDecl) and not stmt.is_var:
            if isinstance(stmt.value, ast.StringLit):
                if stmt.name not in consts:
                    consts[stmt.name] = stmt.value.value
    return consts


def _resolve_string(node: ast.Node | None, constants: dict[str, str]) -> str:
    """Resolves a node to string: literal, constant reference, or DotAccess."""
    if node is None:
        return ""
    if isinstance(node, ast.StringLit):
        return node.value
    if isinstance(node, ast.Identifier) and node.name in constants:
        return constants[node.name]
    # line.style_dashed → "dashed", etc.
    if isinstance(node, ast.DotAccess) and isinstance(node.obj, ast.Identifier):
        member = node.member
        if member.startswith("style_"):
            return member[6:]  # "style_dashed" → "dashed"
        return f"{node.obj.name}.{member}"
    return ""


def _resolve_value(node: ast.Node | None) -> Any:
    """Resolves a node to a simple Python value."""
    if node is None:
        return None
    if isinstance(node, ast.NumberLit):
        return int(node.value) if node.is_int else node.value
    if isinstance(node, ast.StringLit):
        return node.value
    if isinstance(node, ast.BoolLit):
        return node.value
    if isinstance(node, ast.NaLit):
        return None
    if isinstance(node, ast.ArrayLit):
        return [_resolve_value(e) for e in node.elements]
    return None


def _is_input_call(node: ast.Node) -> tuple[str, bool]:
    """Detects if a node is input.bool/int/float/string/source.

    Returns (type, True) if it's an input call, ("", False) otherwise.
    The parser generates MethodCall for input.X(), not FuncCall.
    """
    # MethodCall: input.bool(...)
    if isinstance(node, ast.MethodCall):
        if isinstance(node.obj, ast.Identifier) and node.obj.name == "input":
            return (node.method, True)
    # FuncCall: input.bool(...) via DotAccess (fallback)
    if isinstance(node, ast.FuncCall):
        func = node.func
        if isinstance(func, ast.DotAccess):
            if isinstance(func.obj, ast.Identifier) and func.obj.name == "input":
                return (func.member, True)
    return ("", False)


def _extract_inputs(
    prog: ast.Program,
    constants: dict[str, str],
) -> list[dict[str, Any]]:
    """Extracts metadata from all input.*() calls in the AST."""
    inputs: list[dict[str, Any]] = []

    for stmt in prog.statements:
        if not isinstance(stmt, ast.VarDecl):
            continue
        if stmt.value is None:
            continue

        input_type, is_input = _is_input_call(stmt.value)
        if not is_input:
            continue

        call = stmt.value
        # MethodCall and FuncCall have the same args/kwargs attributes
        assert isinstance(call, (ast.FuncCall, ast.MethodCall))

        # args[0] = default, args[1] = title (puede estar en kwargs)
        default_node = call.args[0] if call.args else None
        if input_type == "color" and default_node is not None:
            default = _resolve_color(default_node)
        else:
            default = _resolve_value(default_node) if default_node else None
        title = ""
        if len(call.args) > 1:
            title = _resolve_string(call.args[1], constants)
        if not title and "title" in call.kwargs:
            title = _resolve_string(call.kwargs["title"], constants)

        group = _resolve_string(call.kwargs.get("group"), constants)
        key = f"{group}::{title}" if group else title

        entry: dict[str, Any] = {
            "key": key,
            "var": stmt.name,
            "group": group,
            "title": title,
            "type": input_type,
            "value": default,
            "default": default,
        }

        # Optional constraints
        if "minval" in call.kwargs:
            entry["min"] = _resolve_value(call.kwargs["minval"])
        if "maxval" in call.kwargs:
            entry["max"] = _resolve_value(call.kwargs["maxval"])
        if "step" in call.kwargs:
            entry["step"] = _resolve_value(call.kwargs["step"])
        if "options" in call.kwargs:
            entry["options"] = _resolve_value(call.kwargs["options"])
        if "tooltip" in call.kwargs:
            entry["tooltip"] = _resolve_string(call.kwargs["tooltip"], constants)

        inputs.append(entry)

    return inputs


def _resolve_color_new_args(args: list[ast.Node]) -> str | None:
    """Extracts hex from color.new(base, transp) arguments."""
    if not args:
        return None
    base = args[0]
    transp = 0
    if len(args) > 1 and isinstance(args[1], ast.NumberLit):
        transp = int(args[1].value)
    # color.new(color.purple, 75)
    if isinstance(base, ast.DotAccess) and isinstance(base.obj, ast.Identifier) and base.obj.name == "color":
        return _color_to_hex(base.member, transp)
    # color.new(#ffa600, 0) — the lexer converts #hex to StringLit
    if isinstance(base, ast.StringLit) and base.value.startswith("#"):
        return _hex_with_alpha(base.value, transp)
    return None


def _resolve_color(node: ast.Node) -> str | None:
    """Attempts to resolve color.new(color.X, transp) or color.new(#hex, transp) to a hex string."""
    # MethodCall: color.new(...)
    if isinstance(node, ast.MethodCall):
        if isinstance(node.obj, ast.Identifier) and node.obj.name == "color" and node.method == "new":
            return _resolve_color_new_args(node.args)
    # FuncCall fallback: color.new(...) — in case the parser generates it this way
    if isinstance(node, ast.FuncCall):
        func = node.func
        if isinstance(func, ast.DotAccess):
            if isinstance(func.obj, ast.Identifier) and func.obj.name == "color" and func.member == "new":
                return _resolve_color_new_args(node.args)
    # color.purple directo (sin .new)
    if isinstance(node, ast.DotAccess) and isinstance(node.obj, ast.Identifier) and node.obj.name == "color":
        return _color_to_hex(node.member, 0)
    # #ffa600 literal directo (StringLit sin color.new)
    if isinstance(node, ast.StringLit) and node.value.startswith("#"):
        return _hex_with_alpha(node.value, 0)
    return None


_COLOR_MAP = {
    "white": "#FFFFFF", "black": "#000000", "red": "#FF0000",
    "green": "#00FF00", "blue": "#0000FF", "yellow": "#FFFF00",
    "purple": "#800080", "orange": "#FFA500", "gray": "#808080",
    "teal": "#008080", "aqua": "#00FFFF", "lime": "#00FF00",
    "maroon": "#800000", "navy": "#000080", "olive": "#808000",
    "silver": "#C0C0C0", "fuchsia": "#FF00FF",
}


def _color_to_hex(name: str, transparency: int) -> str:
    base = _COLOR_MAP.get(name, "#808080")
    alpha = int(255 * (100 - transparency) / 100)
    return f"{base}{alpha:02X}"


def _hex_with_alpha(hex_str: str, transparency: int) -> str:
    """Adds alpha channel to a hex literal like #ffa600."""
    base = hex_str.upper()
    if len(base) == 4:  # #RGB → #RRGGBB
        base = f"#{base[1]*2}{base[2]*2}{base[3]*2}"
    # Strip any existing alpha (keep only #RRGGBB)
    base = base[:7]
    alpha = int(255 * (100 - transparency) / 100)
    return f"{base}{alpha:02X}"


def _humanize_name(name: str) -> str:
    """BX_BUILD_COLOR → Box Build Color."""
    prefixes = {"BX": "Box", "BB": "Bubble", "ST": "Structure", "PV": "Pivot"}
    parts = name.split("_")
    if parts and parts[0] in prefixes:
        parts[0] = prefixes[parts[0]]
    return " ".join(p.capitalize() for p in parts)


def _extract_styles(prog: ast.Program) -> list[dict[str, Any]]:
    """Extracts var color and var string as overrideable styles."""
    styles: list[dict[str, Any]] = []

    for stmt in prog.statements:
        if not isinstance(stmt, ast.VarDecl) or not stmt.is_var:
            continue
        if stmt.type_hint not in ("color", "string"):
            continue
        if stmt.value is None:
            continue

        if stmt.type_hint == "color":
            resolved = _resolve_color(stmt.value)
            if resolved:
                styles.append({
                    "key": stmt.name,
                    "name": _humanize_name(stmt.name),
                    "type": "color",
                    "value": resolved,
                    "default": resolved,
                })
        elif stmt.type_hint == "string":
            val = _resolve_string(stmt.value, {})
            if val:
                styles.append({
                    "key": stmt.name,
                    "name": _humanize_name(stmt.name),
                    "type": "string",
                    "value": val,
                    "default": val,
                })

    return styles

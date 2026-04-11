"""Núcleo de fusión: parsea SubIndicadores con pine2py y ensambla el .pine unificado."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path

from tools.pine_lib import ast_nodes as ast
from tools.pine_lib.lexer import TT, tokenize
from tools.pine_lib.parser import parse


# ── Tipos de sección reconocidos ────────────────────────────────────────────

SECTION_ORDER = [
    "INPUTS",
    "CONSTANTS",
    "STATE",
    "FUNCTIONS",
    "LOGIC",
    "LIVE_UPDATE",
]


# ── Dataclasses de configuración ────────────────────────────────────────────

@dataclass
class EngineConfig:
    name: str
    file: str
    prefix: str
    renames: dict[str, str] = field(default_factory=dict)


@dataclass
class Manifest:
    output: str
    engines: list[EngineConfig]
    shared_constants: list[str]
    shared_functions: list[str]
    indicator_name: str = "Arpa Box Indicator v4"
    shorttitle: str = "ArpaBox v4"
    max_boxes_count: int = 500
    max_labels_count: int = 500
    max_lines_count: int = 500
    extra_tail: str = ""


def load_manifest(path: str, base_dir: Path | None = None) -> Manifest:
    """Carga el manifiesto JSON."""
    manifest_path = Path(path)
    data = json.loads(manifest_path.read_text(encoding="utf-8"))

    engines: list[EngineConfig] = []
    for e in data["engines"]:
        engines.append(EngineConfig(
            name=e["name"],
            file=e["file"],
            prefix=e["prefix"],
            renames=e.get("renames", {}),
        ))

    return Manifest(
        output=data["output"],
        engines=engines,
        shared_constants=data.get("shared_constants", []),
        shared_functions=data.get("shared_functions", []),
        indicator_name=data.get("indicator_name", "Arpa Box Indicator v4"),
        shorttitle=data.get("shorttitle", "ArpaBox v4"),
        max_boxes_count=data.get("max_boxes_count", 500),
        max_labels_count=data.get("max_labels_count", 500),
        max_lines_count=data.get("max_lines_count", 500),
        extra_tail=data.get("extra_tail", ""),
    )


# ── Análisis con pine2py ────────────────────────────────────────────────────

def _is_input_value(node: ast.Node | None) -> bool:
    """True si el nodo es una llamada ``input.*(…)``."""
    # FuncCall con DotAccess: input.bool(...)
    if isinstance(node, ast.FuncCall) and isinstance(node.func, ast.DotAccess):
        if isinstance(node.func.obj, ast.Identifier) and node.func.obj.name == "input":
            return True
    # MethodCall: input.bool(...)
    if isinstance(node, ast.MethodCall):
        if isinstance(node.obj, ast.Identifier) and node.obj.name == "input":
            return True
    return False


def _collect_global_locals(stmts: list[ast.Node], out: list[str]) -> None:
    """Recoge nombres de VarDecl locales en scope global.

    Incluye tipadas y no-tipadas.  Excluye var/varip, inputs y constantes
    (UPPER_CASE).  Recorre recursivamente bloques if/for/while pero NO
    cuerpos de funciones.
    """
    for stmt in stmts:
        if isinstance(stmt, ast.VarDecl):
            if stmt.is_var or stmt.is_varip:
                continue
            if _is_input_value(stmt.value):
                continue
            if re.match(r"^[A-Z][A-Z_0-9]+$", stmt.name):
                continue
            out.append(stmt.name)
        elif isinstance(stmt, ast.IfStmt):
            _collect_global_locals(stmt.body, out)
            for _, body in stmt.elseif_clauses:
                _collect_global_locals(body, out)
            _collect_global_locals(stmt.else_body, out)
        elif isinstance(stmt, ast.ForStmt):
            _collect_global_locals(stmt.body, out)
        elif isinstance(stmt, ast.WhileStmt):
            _collect_global_locals(stmt.body, out)


def extract_symbols(source: str) -> dict[str, list[str]]:
    """Parsea source con pine2py y clasifica todos los símbolos top-level.

    Retorna ``{"inputs": [...], "constants": [...], "vars": [...],
               "functions": [...], "locals": [...]}``.
    """
    tokens = tokenize(source)
    prog = parse(tokens)

    result: dict[str, list[str]] = {
        "inputs": [],
        "constants": [],
        "vars": [],
        "functions": [],
        "locals": [],
    }

    for stmt in prog.statements:
        if isinstance(stmt, ast.IndicatorDecl):
            continue

        if isinstance(stmt, ast.VarDecl):
            if _is_input_value(stmt.value):
                result["inputs"].append(stmt.name)
            elif stmt.is_var or stmt.is_varip:
                result["vars"].append(stmt.name)
            elif re.match(r"^[A-Z][A-Z_0-9]+$", stmt.name):
                result["constants"].append(stmt.name)
            else:
                result["locals"].append(stmt.name)
            continue

        if isinstance(stmt, ast.FuncDef):
            result["functions"].append(stmt.name)
            continue

        # Variables locales tipadas dentro de bloques de control
        if isinstance(stmt, (ast.IfStmt, ast.ForStmt, ast.WhileStmt)):
            _collect_global_locals([stmt], result["locals"])

    return result


def extract_local_decls(source: str) -> set[str]:
    """Extrae nombres de variables locales tipadas del scope global.

    Solo VarDecl con type_hint y sin var/varip.  Excluye cuerpos de funciones
    (están scoped) e IndicatorDecl.
    """
    tokens = tokenize(source)
    prog = parse(tokens)

    names: list[str] = []
    for stmt in prog.statements:
        if isinstance(stmt, (ast.IndicatorDecl, ast.FuncDef)):
            continue
        _collect_global_locals([stmt], names)

    return set(names)


def find_body_start(source: str) -> int:
    """Retorna la línea (1-indexed) donde termina el header.

    Usa el lexer de pine2py para localizar el cierre de ``indicator()``
    o ``strategy()``.  El cuerpo empieza en ``source.splitlines()[retval:]``.
    """
    tokens = tokenize(source)
    last_header_line = 0

    i = 0
    while i < len(tokens):
        tok = tokens[i]

        # //@version → parte del header
        if tok.type == TT.ANNOTATION and "version" in tok.value:
            last_header_line = max(last_header_line, tok.line)
            i += 1
            continue

        # indicator() o strategy() → buscar cierre de paréntesis
        if tok.type == TT.IDENT and tok.value in ("indicator", "strategy"):
            if i + 1 < len(tokens) and tokens[i + 1].type == TT.LPAREN:
                depth = 0
                for j in range(i + 1, len(tokens)):
                    if tokens[j].type == TT.LPAREN:
                        depth += 1
                    elif tokens[j].type == TT.RPAREN:
                        depth -= 1
                        if depth == 0:
                            last_header_line = max(last_header_line, tokens[j].line)
                            break
                break
        i += 1

    return last_header_line


# ── Detección de secciones (por comentarios) ────────────────────────────────

def _detect_section(line: str) -> str | None:
    """Detecta si una línea marca el inicio de una sección conocida.

    Reconoce dos formatos:
      - ``// ── SECTION ──`` (BoxEngine, BubbleEngine)
      - ``// ║  SECTION  ║`` (StructureEngine, PivotEngine)
    """
    s = line.strip()
    if not s.startswith("//"):
        return None

    upper = s.upper()

    # Formato ── MARKER ──
    if "── INPUTS" in upper:
        return "INPUTS"
    if "── CONSTANTS" in upper:
        return "CONSTANTS"
    if "── STATE" in upper:
        return "STATE"
    if "── PURE FUNCTIONS" in upper or "── FUNCTIONS" in upper:
        return "FUNCTIONS"
    if "── MAIN LOGIC" in upper:
        return "LOGIC"
    if "LIVE UPDATE" in upper:
        return "LIVE_UPDATE"

    # Formato ║ MARKER ║ (box comments)
    if "║" in s:
        content = re.sub(r"[║╔╚═\s/]", " ", s).strip().upper()
        if content.startswith("STATE"):
            return "STATE"
        if content.startswith("FUNCIONES") or content.startswith("FUNCTIONS"):
            return "FUNCTIONS"
        if content.startswith("PASO 1") or content.startswith("PASO 2"):
            return "LOGIC"

    return None


def _parse_sections(text: str) -> dict[str, list[str]]:
    """Parsea el cuerpo de un SubIndicador en secciones.

    Retorna un dict {SECTION_NAME: [líneas]}.
    Todo lo que aparezca antes del primer marcador se descarta (es el header).
    """
    sections: dict[str, list[str]] = {s: [] for s in SECTION_ORDER}
    current: str | None = None

    for line in text.splitlines():
        detected = _detect_section(line)
        if detected is not None:
            current = detected

        if current is not None:
            sections[current].append(line)

    return sections


# ── Renombrado ──────────────────────────────────────────────────────────────

def _apply_renames(text: str, renames: dict[str, str]) -> str:
    """Aplica renombramientos con word-boundary regex.

    Ordena por longitud descendente para evitar que un rename corto
    interfiera con uno largo (e.g., ``ph`` antes que ``phaseName``).
    """
    if not renames:
        return text

    sorted_renames = sorted(renames.items(), key=lambda kv: len(kv[0]), reverse=True)

    for old, new in sorted_renames:
        text = re.sub(r"\b" + re.escape(old) + r"\b", new, text)

    return text


# ── Deduplicación de símbolos compartidos ───────────────────────────────────

def _strip_shared_constants(lines: list[str], already_defined: set[str]) -> list[str]:
    """Elimina definiciones de constantes compartidas que ya fueron emitidas."""
    result: list[str] = []
    for line in lines:
        skip = False
        for sym in list(already_defined):
            if re.search(r"\b" + re.escape(sym) + r"\b", line) and "var " in line:
                skip = True
                break
        if not skip:
            result.append(line)
    return result


def _parse_function_blocks(lines: list[str]) -> list[tuple[str | None, list[str]]]:
    """Parsea líneas de sección FUNCTIONS en bloques de funciones.

    Retorna [(func_name | None, [líneas]), ...].
    El cuerpo de una función Pine Script se define por indentación:
    todo lo que comience con espacios/tabs después del ``=>`` pertenece al cuerpo.
    """
    blocks: list[tuple[str | None, list[str]]] = []
    buf: list[str] = []
    buf_name: str | None = None
    in_body = False

    def flush() -> None:
        nonlocal buf, buf_name, in_body
        if buf:
            blocks.append((buf_name, buf[:]))
        buf = []
        buf_name = None
        in_body = False

    for line in lines:
        stripped = line.strip()

        is_func_def = False
        if stripped and not line[0:1].isspace() and not stripped.startswith("//"):
            m = re.match(r"^(\w+)\s*\(", stripped)
            if m and "=>" in line:
                is_func_def = True
                fname = m.group(1)

        if is_func_def:
            flush()
            buf_name = fname
            buf.append(line)
            in_body = True
        elif in_body:
            if line[0:1] in (" ", "\t"):
                buf.append(line)
            else:
                flush()
                buf.append(line)
        else:
            buf.append(line)

    flush()
    return blocks


def _strip_shared_functions(
    lines: list[str],
    shared_names: list[str],
    already_defined: set[str],
) -> tuple[list[str], list[str]]:
    """Separa funciones compartidas de las engine-specific.

    Retorna (shared_lines, specific_lines).
    Las funciones compartidas solo se incluyen la primera vez.
    """
    blocks = _parse_function_blocks(lines)
    shared_lines: list[str] = []
    specific_lines: list[str] = []

    for func_name, block_lines in blocks:
        if func_name is not None and func_name in shared_names:
            if func_name not in already_defined:
                already_defined.add(func_name)
                shared_lines.extend(block_lines)
        else:
            specific_lines.extend(block_lines)

    return shared_lines, specific_lines


# ── Header del archivo fusionado ────────────────────────────────────────────

def _generate_header(manifest: Manifest, engine_names: list[str]) -> str:
    """Genera el header del archivo fusionado."""
    engine_list = "\n".join(
        f"// ║  {i+1}. {name:<56s}║" for i, name in enumerate(engine_names)
    )
    title = manifest.indicator_name
    padded_title = title.center(72)
    return f"""\
// ╔══════════════════════════════════════════════════════════════════════════╗
// ║{padded_title}║
// ║                                                                          ║
// ║  Indicador multi-motor para TradingView.                                 ║
// ║  Generado automáticamente por pines2pine.                                ║
// ║                                                                          ║
// ║  MOTORES:                                                                ║
{engine_list}
// ╚══════════════════════════════════════════════════════════════════════════╝
//@version=5
indicator("{manifest.indicator_name}", overlay=true, shorttitle="{manifest.shorttitle}",
         max_boxes_count={manifest.max_boxes_count}, max_labels_count={manifest.max_labels_count}, max_lines_count={manifest.max_lines_count})
"""


def _strip_section_marker(lines: list[str]) -> str:
    """Elimina marcadores de sección decorativos al inicio del bloque."""
    if not lines:
        return ""

    start = 0
    while start < len(lines):
        s = lines[start].strip()
        if _detect_section(lines[start]) is not None:
            start += 1
            continue
        if re.match(r"^//\s*[╔╚═]+", s):
            start += 1
            continue
        break

    return "\n".join(lines[start:])


# ── Fusión principal ────────────────────────────────────────────────────────

def merge_engines(manifest: Manifest, base_dir: Path | None = None) -> str:
    """Lee, parsea con pine2py, renombra y fusiona todos los motores."""
    base = base_dir or Path.cwd()

    # Fase 1: leer fuentes, extraer locals (AST) y preparar secciones
    all_sections: dict[str, dict[str, list[str]]] = {}
    engine_locals: dict[str, set[str]] = {}

    for engine in manifest.engines:
        filepath = base / engine.file
        source = filepath.read_text(encoding="utf-8")

        # Extraer variables locales ANTES de renames (AST sobre fuente original)
        engine_locals[engine.name] = extract_local_decls(source)

        # Quitar header con pine2py (version + indicator/strategy)
        body_start = find_body_start(source)
        body = "\n".join(source.splitlines()[body_start:])

        # Aplicar renames del manifest
        body = _apply_renames(body, engine.renames)

        # Parsear secciones por comentarios
        sections = _parse_sections(body)
        all_sections[engine.name] = sections

    # Fase 2: construir la salida
    parts: list[str] = []

    # 1) Header
    engine_names = [e.name for e in manifest.engines]
    parts.append(_generate_header(manifest, engine_names))

    # 2) INPUTS
    parts.append("// ═══════════════════════════════════════════════════════════════════════════")
    parts.append("// INPUTS")
    parts.append("// ═══════════════════════════════════════════════════════════════════════════")
    parts.append("")
    for engine in manifest.engines:
        section_lines = all_sections[engine.name]["INPUTS"]
        if section_lines:
            parts.append(f"// ── {engine.name} " + "─" * max(1, 60 - len(engine.name)) + "──")
            content = _strip_section_marker(section_lines)
            parts.append(content)
            parts.append("")

    # 3) CONSTANTS — compartidas solo una vez
    parts.append("// ═══════════════════════════════════════════════════════════════════════════")
    parts.append("// CONSTANTS")
    parts.append("// ═══════════════════════════════════════════════════════════════════════════")
    defined_constants: set[str] = set()
    first_constants_emitted = False
    for engine in manifest.engines:
        section_lines = all_sections[engine.name]["CONSTANTS"]
        if not section_lines:
            continue
        cleaned = _strip_section_marker(section_lines).splitlines()
        if manifest.shared_constants:
            if not first_constants_emitted:
                shared = [
                    ln for ln in cleaned
                    if any(
                        re.search(r"\b" + re.escape(s) + r"\b", ln)
                        for s in manifest.shared_constants
                    ) and "var " in ln
                ]
                if shared:
                    parts.append("\n".join(shared))
                    for s in manifest.shared_constants:
                        defined_constants.add(s)
                    first_constants_emitted = True
            non_shared = _strip_shared_constants(cleaned, defined_constants)
            non_empty = [ln for ln in non_shared if ln.strip()]
            if non_empty:
                parts.append("\n".join(non_empty))
        else:
            parts.append("\n".join(cleaned))
    parts.append("")

    # 4) STATE
    parts.append("// ═══════════════════════════════════════════════════════════════════════════")
    parts.append("// STATE")
    parts.append("// ═══════════════════════════════════════════════════════════════════════════")
    for engine in manifest.engines:
        section_lines = all_sections[engine.name]["STATE"]
        if section_lines:
            parts.append("")
            parts.append(f"// ── {engine.name} " + "─" * max(1, 60 - len(engine.name)) + "──")
            content = _strip_section_marker(section_lines)
            parts.append(content)
    parts.append("")

    # 5) FUNCTIONS — compartidas primero, luego engine-specific
    defined_functions: set[str] = set()
    shared_func_parts: list[str] = []
    engine_func_parts: list[str] = []

    for engine in manifest.engines:
        section_lines = all_sections[engine.name]["FUNCTIONS"]
        if not section_lines:
            continue
        content_lines = _strip_section_marker(section_lines).splitlines()

        if manifest.shared_functions:
            shared, specific = _strip_shared_functions(
                content_lines, manifest.shared_functions, defined_functions,
            )
            if shared:
                shared_func_parts.extend(shared)
            if specific:
                engine_func_parts.append(
                    f"// ── {engine.name} " + "─" * max(1, 60 - len(engine.name)) + "──"
                )
                engine_func_parts.extend(specific)
                engine_func_parts.append("")
        else:
            engine_func_parts.append(
                f"// ── {engine.name} " + "─" * max(1, 60 - len(engine.name)) + "──"
            )
            engine_func_parts.extend(content_lines)
            engine_func_parts.append("")

    if shared_func_parts or engine_func_parts:
        parts.append("// ═══════════════════════════════════════════════════════════════════════════")
        parts.append("// FUNCTIONS")
        parts.append("// ═══════════════════════════════════════════════════════════════════════════")
        if shared_func_parts:
            parts.append("")
            parts.append("// ── Compartidas " + "─" * 44 + "──")
            parts.append("\n".join(shared_func_parts))
            parts.append("")
        if engine_func_parts:
            parts.append("\n".join(engine_func_parts))

    # 6) LOGIC — con auto-resolución de colisiones via AST
    logic_texts: dict[str, str] = {}
    for engine in manifest.engines:
        section_lines = all_sections[engine.name]["LOGIC"]
        if section_lines:
            logic_texts[engine.name] = _strip_section_marker(section_lines)

    # Mapear nombres originales → efectivos (post-rename) por motor
    engine_locals_effective: dict[str, set[str]] = {}
    for engine in manifest.engines:
        engine_locals_effective[engine.name] = {
            engine.renames.get(name, name)
            for name in engine_locals.get(engine.name, set())
        }

    # Detectar colisiones en nombres efectivos
    eff_to_engines: dict[str, list[str]] = {}
    for ename, names in engine_locals_effective.items():
        for name in names:
            eff_to_engines.setdefault(name, []).append(ename)

    colliding_locals = {
        name for name, engines in eff_to_engines.items()
        if len(engines) > 1
    }

    # Auto-prefixar colisiones en el texto LOGIC (ya renombrado)
    engine_prefix_map = {e.name: e.prefix for e in manifest.engines}
    if colliding_locals:
        for ename in logic_texts:
            prefix = engine_prefix_map.get(ename, "")
            if not prefix:
                continue
            auto_renames = {
                name: f"{prefix}_{name}"
                for name in colliding_locals
                if name in engine_locals_effective.get(ename, set())
            }
            if auto_renames:
                logic_texts[ename] = _apply_renames(logic_texts[ename], auto_renames)

    parts.append("// ═══════════════════════════════════════════════════════════════════════════")
    parts.append("// MAIN LOGIC")
    parts.append("// ═══════════════════════════════════════════════════════════════════════════")
    for engine in manifest.engines:
        text = logic_texts.get(engine.name)
        if text:
            parts.append("")
            parts.append(f"// ── {engine.name} " + "─" * max(1, 60 - len(engine.name)) + "──")
            parts.append(text)
            parts.append("")

    # 7) LIVE_UPDATE
    live_parts: list[str] = []
    for engine in manifest.engines:
        section_lines = all_sections[engine.name]["LIVE_UPDATE"]
        if section_lines:
            live_parts.append(f"// ── {engine.name} ──")
            content = _strip_section_marker(section_lines)
            live_parts.append(content)
            live_parts.append("")

    if live_parts:
        parts.append("// ═══════════════════════════════════════════════════════════════════════════")
        parts.append("// LIVE UPDATE (every tick)")
        parts.append("// ═══════════════════════════════════════════════════════════════════════════")
        parts.append("")
        parts.extend(live_parts)

    # 8) Código extra (MA500, plotshape, etc.)
    if manifest.extra_tail:
        parts.append("")
        parts.append(manifest.extra_tail)

    return "\n".join(parts) + "\n"

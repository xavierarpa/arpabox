"""Núcleo de fusión: parsea SubIndicadores, aplica renames y ensambla el .pine unificado."""

from __future__ import annotations

import json
import re
from dataclasses import dataclass, field
from pathlib import Path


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


# ── Detección de secciones ──────────────────────────────────────────────────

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


# ── Extracción del body (sin header/indicator) ──────────────────────────────

def _strip_header(text: str) -> str:
    """Elimina todo antes (e incluyendo) la llamada indicator()/strategy().

    También elimina la línea //@version=N.
    """
    lines = text.splitlines()
    start_idx = 0
    in_call = False

    for i, line in enumerate(lines):
        stripped = line.strip()

        # Detectar //@version
        if stripped.startswith("//@version"):
            start_idx = i + 1
            continue

        # Detectar inicio de indicator()/strategy()
        if re.match(r"^(?:indicator|strategy)\s*\(", stripped):
            in_call = True

        if in_call:
            if ")" in line:
                start_idx = i + 1
                in_call = False

    return "\n".join(lines[start_idx:])


# ── Renombrado ──────────────────────────────────────────────────────────────

def _apply_renames(text: str, renames: dict[str, str]) -> str:
    """Aplica renombramientos con word-boundary regex.

    Ordena por longitud descendente para evitar que un rename corto
    interfiera con uno largo (e.g., ``ph`` antes que ``phaseName``).
    """
    if not renames:
        return text

    # Ordenar por longitud descendente del nombre original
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
            # Buscar: var int PHASE_NONE = ...  o  var int DIR_UP = ...
            if re.search(r"\b" + re.escape(sym) + r"\b", line) and "var " in line:
                skip = True
                break
        if not skip:
            result.append(line)
    return result


def _parse_function_blocks(lines: list[str]) -> list[tuple[str | None, list[str]]]:
    """Parsea líneas de sección FUNCTIONS en bloques de funciones.

    Retorna [(func_name | None, [líneas]), ...].
    - func_name: nombre de la función si el bloque comienza con ``name(...) =>``
    - None: contenido intermedio (comentarios, líneas en blanco entre funciones)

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

        # Detectar definición de función en columna 0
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
            # El cuerpo continúa mientras las líneas estén indentadas
            if line[0:1] in (" ", "\t"):
                buf.append(line)
            else:
                # Línea no indentada → fin del cuerpo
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
    Usa _parse_function_blocks para detección correcta de límites.
    """
    blocks = _parse_function_blocks(lines)
    shared_lines: list[str] = []
    specific_lines: list[str] = []

    for func_name, block_lines in blocks:
        if func_name is not None and func_name in shared_names:
            if func_name not in already_defined:
                already_defined.add(func_name)
                shared_lines.extend(block_lines)
            # Si ya fue emitida, se descarta silenciosamente
        else:
            specific_lines.extend(block_lines)

    return shared_lines, specific_lines


# ── Escáner de símbolos ─────────────────────────────────────────────────────

def scan_symbols(text: str) -> dict[str, list[str]]:
    """Escanea un archivo Pine para encontrar símbolos definidos a nivel top.

    Retorna {"vars": [...], "inputs": [...], "functions": [...], "constants": [...]}.
    """
    symbols: dict[str, list[str]] = {
        "vars": [],
        "inputs": [],
        "functions": [],
        "constants": [],
    }

    for line in text.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("//"):
            continue

        # var TYPE name = ...
        m = re.match(r"^var\s+\w+(?:\[\])?\s+(\w+)\s*=", stripped)
        if m:
            symbols["vars"].append(m.group(1))
            continue

        # name = input.TYPE(...)
        m = re.match(r"^(\w+)\s*=\s*input\.", stripped)
        if m:
            symbols["inputs"].append(m.group(1))
            continue

        # func(params) =>
        m = re.match(r"^(\w+)\s*\(.*?\)\s*=>", stripped)
        if m:
            symbols["functions"].append(m.group(1))
            continue

        # UPPER_CASE = ... (constant assignment, not var)
        m = re.match(r"^([A-Z][A-Z_0-9]+)\s*=\s*", stripped)
        if m and "input." not in stripped:
            symbols["constants"].append(m.group(1))
            continue

    return symbols


# ── Header del archivo fusionado ────────────────────────────────────────────

def _generate_header(manifest: Manifest, engine_names: list[str]) -> str:
    """Genera el header del archivo fusionado."""
    engine_list = "\n".join(
        f"// ║  {i+1}. {name:<56s}║" for i, name in enumerate(engine_names)
    )
    return f"""\
// ╔══════════════════════════════════════════════════════════════════════════╗
// ║                      ARPABOX INDICATOR v4                                ║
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


# ── Fusión principal ────────────────────────────────────────────────────────

def merge_engines(manifest: Manifest, base_dir: Path | None = None) -> str:
    """Lee, parsea, renombra y fusiona todos los motores."""
    base = base_dir or Path.cwd()

    # Recopilar secciones de cada motor
    all_sections: dict[str, dict[str, list[str]]] = {}

    for engine in manifest.engines:
        filepath = base / engine.file
        source = filepath.read_text(encoding="utf-8")

        # Quitar header e indicator()
        body = _strip_header(source)

        # Aplicar renames
        body = _apply_renames(body, engine.renames)

        # Parsear secciones
        sections = _parse_sections(body)
        all_sections[engine.name] = sections

    # Construir la salida
    parts: list[str] = []

    # 1) Header
    engine_names = [e.name for e in manifest.engines]
    parts.append(_generate_header(manifest, engine_names))

    # 2) INPUTS — todas las secciones de inputs agrupadas
    parts.append("// ═══════════════════════════════════════════════════════════════════════════")
    parts.append("// INPUTS")
    parts.append("// ═══════════════════════════════════════════════════════════════════════════")
    parts.append("")
    for engine in manifest.engines:
        section_lines = all_sections[engine.name]["INPUTS"]
        if section_lines:
            parts.append(f"// ── {engine.name} " + "─" * max(1, 60 - len(engine.name)) + "──")
            # Quitar el marcador de sección original (primera línea)
            content = _strip_section_marker(section_lines)
            parts.append(content)
            parts.append("")

    # 3) CONSTANTS — compartidas, solo una vez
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
            # Emitir constantes compartidas la primera vez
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
            # Strip compartidas DESPUÉS de actualizar defined_constants
            non_shared = _strip_shared_constants(cleaned, defined_constants)
            non_empty = [ln for ln in non_shared if ln.strip()]
            if non_empty:
                parts.append("\n".join(non_empty))
        else:
            parts.append("\n".join(cleaned))
    parts.append("")

    # 4) STATE — bloques por motor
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
            parts.append("// ── Compartidas (Box & Bubble) " + "─" * 30 + "──")
            parts.append("\n".join(shared_func_parts))
            parts.append("")
        if engine_func_parts:
            parts.append("\n".join(engine_func_parts))

    # 6) LOGIC — cada motor con su sección separada
    parts.append("// ═══════════════════════════════════════════════════════════════════════════")
    parts.append("// MAIN LOGIC")
    parts.append("// ═══════════════════════════════════════════════════════════════════════════")
    for engine in manifest.engines:
        section_lines = all_sections[engine.name]["LOGIC"]
        if section_lines:
            parts.append("")
            parts.append(f"// ── {engine.name} " + "─" * max(1, 60 - len(engine.name)) + "──")
            content = _strip_section_marker(section_lines)
            parts.append(content)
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


def _strip_section_marker(lines: list[str]) -> str:
    """Elimina el marcador de sección (primera línea tipo // ── SECTION ──)."""
    if not lines:
        return ""

    start = 0
    # Saltar líneas de marcador decorativo al inicio
    while start < len(lines):
        s = lines[start].strip()
        if _detect_section(lines[start]) is not None:
            start += 1
            continue
        # Saltar ╔══...╗ / ╚══...╗ decorativos
        if re.match(r"^//\s*[╔╚═]+", s):
            start += 1
            continue
        break

    return "\n".join(lines[start:])

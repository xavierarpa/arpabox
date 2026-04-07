"""Lexer — tokeniza código Pine Script v5.

Produce una secuencia de Token(type, value, line, col) que el parser consume.
Soporta el subconjunto de Pine v5 usado por ArpaBox_Indicator_v2.pine.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from enum import Enum, auto
from typing import Iterator


class TT(Enum):
    """Token types."""

    # Literales
    INT = auto()
    FLOAT = auto()
    STRING = auto()
    BOOL = auto()

    # Identificadores y keywords
    IDENT = auto()
    KW = auto()  # if, else, for, while, var, type, switch, break, not, and, or, true, false, na

    # Operadores
    ASSIGN = auto()         # =
    REASSIGN = auto()       # :=
    PLUS = auto()           # +
    MINUS = auto()          # -
    STAR = auto()           # *
    SLASH = auto()          # /
    PERCENT = auto()        # %
    EQ = auto()             # ==
    NEQ = auto()            # !=
    LT = auto()             # <
    GT = auto()             # >
    LTE = auto()            # <=
    GTE = auto()            # >=
    ARROW = auto()          # =>
    PLUS_EQ = auto()        # +=
    MINUS_EQ = auto()       # -=
    STAR_EQ = auto()        # *=
    SLASH_EQ = auto()       # /=
    QUESTION = auto()       # ?
    COLON = auto()          # :

    # Delimitadores
    LPAREN = auto()         # (
    RPAREN = auto()         # )
    LBRACKET = auto()       # [
    RBRACKET = auto()       # ]
    COMMA = auto()          # ,
    DOT = auto()            # .

    # Estructura
    NEWLINE = auto()
    INDENT = auto()
    DEDENT = auto()
    EOF = auto()

    # Especial
    ANNOTATION = auto()     # //@version=5


KEYWORDS = frozenset({
    "if", "else", "for", "while", "to", "by",
    "var", "varip", "type", "switch",
    "break", "continue", "return",
    "not", "and", "or",
    "true", "false", "na",
    "import", "export",
    "int", "float", "bool", "string", "color", "line", "box", "label", "array",
})

# Dos-caracteres primero para greedy match
OPERATORS: list[tuple[str, TT]] = [
    (":=", TT.REASSIGN),
    ("+=", TT.PLUS_EQ),
    ("-=", TT.MINUS_EQ),
    ("*=", TT.STAR_EQ),
    ("/=", TT.SLASH_EQ),
    ("==", TT.EQ),
    ("!=", TT.NEQ),
    ("<=", TT.LTE),
    (">=", TT.GTE),
    ("=>", TT.ARROW),
    ("=", TT.ASSIGN),
    ("+", TT.PLUS),
    ("-", TT.MINUS),
    ("*", TT.STAR),
    ("/", TT.SLASH),
    ("%", TT.PERCENT),
    ("<", TT.LT),
    (">", TT.GT),
    ("?", TT.QUESTION),
    (":", TT.COLON),
    ("(", TT.LPAREN),
    (")", TT.RPAREN),
    ("[", TT.LBRACKET),
    ("]", TT.RBRACKET),
    (",", TT.COMMA),
    (".", TT.DOT),
]


@dataclass(frozen=True, slots=True)
class Token:
    type: TT
    value: str
    line: int
    col: int

    def __repr__(self) -> str:
        return f"Token({self.type.name}, {self.value!r}, L{self.line}:{self.col})"


# ─── Patrón para números ────────────────────────────────────────────────────
_NUM_RE = re.compile(r"(\d+\.\d*|\.\d+|\d+)")
_IDENT_RE = re.compile(r"[a-zA-Z_][a-zA-Z0-9_]*")
_STRING_RE = re.compile(r"""(["'])(?:\\.|(?!\1).)*\1""")


def tokenize(source: str) -> list[Token]:
    """Tokeniza código Pine Script v5. Produce tokens incluyendo INDENT/DEDENT."""
    tokens: list[Token] = []
    lines = source.split("\n")
    indent_stack = [0]
    paren_depth = 0  # Track open ( [ para suprimir INDENT/DEDENT

    for lineno, raw_line in enumerate(lines, start=1):
        # Quitar CR si existe
        raw_line = raw_line.rstrip("\r")

        # ── Líneas vacías y comentarios puros → saltar ──
        stripped = raw_line.lstrip()
        if not stripped or stripped.startswith("//"):
            # Pero capturar anotación //@version
            if stripped.startswith("//@"):
                tokens.append(Token(TT.ANNOTATION, stripped, lineno, 0))
            continue

        # ── Calcular indentación (solo si no estamos dentro de parens) ──
        indent = 0
        for ch in raw_line:
            if ch == " ":
                indent += 1
            elif ch == "\t":
                indent += 4
            else:
                break

        # Emitir INDENT/DEDENT solo fuera de paréntesis/brackets
        if paren_depth == 0:
            if indent > indent_stack[-1]:
                indent_stack.append(indent)
                tokens.append(Token(TT.INDENT, "", lineno, 0))
            else:
                while indent < indent_stack[-1]:
                    indent_stack.pop()
                    tokens.append(Token(TT.DEDENT, "", lineno, 0))

        # ── Tokenizar la línea ──
        pos = indent
        line_len = len(raw_line)

        while pos < line_len:
            ch = raw_line[pos]

            # Espacios
            if ch in (" ", "\t"):
                pos += 1
                continue

            # Comentario inline → fin de línea
            if ch == "/" and pos + 1 < line_len and raw_line[pos + 1] == "/":
                break

            # String literal
            if ch in ('"', "'"):
                m = _STRING_RE.match(raw_line, pos)
                if m:
                    tokens.append(Token(TT.STRING, m.group(), lineno, pos))
                    pos = m.end()
                    continue
                # String no cerrado — tomar hasta fin de línea
                tokens.append(Token(TT.STRING, raw_line[pos:], lineno, pos))
                break

            # Número
            if ch.isdigit() or (ch == "." and pos + 1 < line_len and raw_line[pos + 1].isdigit()):
                m = _NUM_RE.match(raw_line, pos)
                if m:
                    val = m.group()
                    tt = TT.FLOAT if "." in val else TT.INT
                    tokens.append(Token(tt, val, lineno, pos))
                    pos = m.end()
                    continue

            # Identificador / keyword
            if ch.isalpha() or ch == "_":
                m = _IDENT_RE.match(raw_line, pos)
                if m:
                    val = m.group()
                    if val in ("true", "false"):
                        tokens.append(Token(TT.BOOL, val, lineno, pos))
                    elif val == "na":
                        tokens.append(Token(TT.KW, val, lineno, pos))
                    elif val in KEYWORDS:
                        tokens.append(Token(TT.KW, val, lineno, pos))
                    else:
                        tokens.append(Token(TT.IDENT, val, lineno, pos))
                    pos = m.end()
                    continue

            # Operadores (greedy: intentar 2 chars primero)
            found_op = False
            for op_str, op_tt in OPERATORS:
                if raw_line[pos:pos + len(op_str)] == op_str:
                    tokens.append(Token(op_tt, op_str, lineno, pos))
                    # Track paren depth
                    if op_tt == TT.LPAREN or op_tt == TT.LBRACKET:
                        paren_depth += 1
                    elif op_tt == TT.RPAREN or op_tt == TT.RBRACKET:
                        paren_depth = max(0, paren_depth - 1)
                    pos += len(op_str)
                    found_op = True
                    break

            if found_op:
                continue

            # Color hex literal: #ffffff, #ffffffff
            if ch == "#" and pos + 1 < line_len and raw_line[pos + 1] in "0123456789abcdefABCDEF":
                end = pos + 1
                while end < line_len and raw_line[end] in "0123456789abcdefABCDEF":
                    end += 1
                hex_val = raw_line[pos:end]
                tokens.append(Token(TT.STRING, f'"{hex_val}"', lineno, pos))
                pos = end
                continue

            # Carácter desconocido — saltar
            pos += 1

        # Newline al final de cada línea con contenido (solo si no estamos dentro de parens)
        if paren_depth == 0:
            tokens.append(Token(TT.NEWLINE, "\\n", lineno, len(raw_line)))

    # Cerrar indentación pendiente
    while len(indent_stack) > 1:
        indent_stack.pop()
        tokens.append(Token(TT.DEDENT, "", len(lines), 0))

    tokens.append(Token(TT.EOF, "", len(lines), 0))
    return tokens

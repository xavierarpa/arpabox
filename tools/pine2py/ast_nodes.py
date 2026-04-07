"""AST node definitions para Pine Script v5."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


# ─── Base ────────────────────────────────────────────────────────────────────
@dataclass
class Node:
    line: int = 0
    col: int = 0


# ─── Programa ────────────────────────────────────────────────────────────────
@dataclass
class Program(Node):
    version: int = 5
    statements: list[Node] = field(default_factory=list)


# ─── Expresiones ─────────────────────────────────────────────────────────────
@dataclass
class NumberLit(Node):
    value: float = 0.0
    is_int: bool = True


@dataclass
class StringLit(Node):
    value: str = ""


@dataclass
class BoolLit(Node):
    value: bool = True


@dataclass
class NaLit(Node):
    pass


@dataclass
class ArrayLit(Node):
    """[expr, expr, ...]"""
    elements: list[Node] = field(default_factory=list)


@dataclass
class Identifier(Node):
    name: str = ""


@dataclass
class DotAccess(Node):
    """obj.member"""
    obj: Node = field(default_factory=Node)
    member: str = ""


@dataclass
class IndexAccess(Node):
    """expr[offset]"""
    obj: Node = field(default_factory=Node)
    index: Node = field(default_factory=Node)


@dataclass
class FuncCall(Node):
    """func(args..., kwargs...)"""
    func: Node = field(default_factory=Node)
    args: list[Node] = field(default_factory=list)
    kwargs: dict[str, Node] = field(default_factory=dict)


@dataclass
class UnaryOp(Node):
    op: str = ""  # "-", "not"
    operand: Node = field(default_factory=Node)


@dataclass
class BinOp(Node):
    op: str = ""  # "+", "-", "*", "/", "%", "==", "!=", "<", ">", "<=", ">=", "and", "or"
    left: Node = field(default_factory=Node)
    right: Node = field(default_factory=Node)


@dataclass
class TernaryOp(Node):
    """cond ? then_val : else_val"""
    cond: Node = field(default_factory=Node)
    then_val: Node = field(default_factory=Node)
    else_val: Node = field(default_factory=Node)


@dataclass
class MethodCall(Node):
    """obj.method(args..., kwargs...)"""
    obj: Node = field(default_factory=Node)
    method: str = ""
    args: list[Node] = field(default_factory=list)
    kwargs: dict[str, Node] = field(default_factory=dict)


# ─── Declaraciones ───────────────────────────────────────────────────────────
@dataclass
class VarDecl(Node):
    """var type name = value  o  name = value"""
    name: str = ""
    type_hint: str | None = None
    value: Node | None = None
    is_var: bool = False       # var keyword (persistent)
    is_varip: bool = False


@dataclass
class Assignment(Node):
    """name := value  o  name += value"""
    target: Node = field(default_factory=Node)
    op: str = ":="  # ":=", "+=", "-=", "*=", "/="
    value: Node = field(default_factory=Node)


@dataclass
class TypeDecl(Node):
    """type Name\n    fields..."""
    name: str = ""
    fields: list[VarDecl] = field(default_factory=list)


# ─── Control de flujo ────────────────────────────────────────────────────────
@dataclass
class IfStmt(Node):
    cond: Node = field(default_factory=Node)
    body: list[Node] = field(default_factory=list)
    elseif_clauses: list[tuple[Node, list[Node]]] = field(default_factory=list)
    else_body: list[Node] = field(default_factory=list)


@dataclass
class ForStmt(Node):
    var: str = ""
    start: Node = field(default_factory=Node)
    end: Node = field(default_factory=Node)
    step: Node | None = None
    body: list[Node] = field(default_factory=list)


@dataclass
class WhileStmt(Node):
    cond: Node = field(default_factory=Node)
    body: list[Node] = field(default_factory=list)


@dataclass
class BreakStmt(Node):
    pass


@dataclass
class ContinueStmt(Node):
    pass


@dataclass
class SwitchStmt(Node):
    expr: Node | None = None
    cases: list[tuple[Node | None, list[Node]]] = field(default_factory=list)  # (cond, body), None=default


# ─── Funciones ───────────────────────────────────────────────────────────────
@dataclass
class FuncDef(Node):
    """name(params...) =>\n    body"""
    name: str = ""
    params: list[tuple[str, str | None]] = field(default_factory=list)  # (name, type_hint)
    body: list[Node] = field(default_factory=list)


@dataclass
class TupleUnpack(Node):
    """[a, b] = expr"""
    names: list[str] = field(default_factory=list)
    value: Node = field(default_factory=Node)


# ─── Pine built-ins ─────────────────────────────────────────────────────────
@dataclass
class IndicatorDecl(Node):
    args: list[Node] = field(default_factory=list)
    kwargs: dict[str, Node] = field(default_factory=dict)


@dataclass
class PlotCall(Node):
    func_name: str = "plot"
    args: list[Node] = field(default_factory=list)
    kwargs: dict[str, Node] = field(default_factory=dict)


@dataclass
class PlotShapeCall(Node):
    args: list[Node] = field(default_factory=list)
    kwargs: dict[str, Node] = field(default_factory=dict)


# ─── Expresión como statement ────────────────────────────────────────────────
@dataclass
class ExprStmt(Node):
    expr: Node = field(default_factory=Node)

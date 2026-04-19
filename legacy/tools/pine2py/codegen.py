"""Codegen — generates Python code from a Pine Script AST.

Produces Python code that uses the pine2py runtime to emulate
bar-by-bar Pine Script execution.
"""

from __future__ import annotations

from textwrap import indent as _indent

from pine_lib import ast_nodes as ast


class CodegenError(Exception):
    pass


class PythonGenerator:
    """Generates Python code from a Pine Script AST."""

    def __init__(self) -> None:
        self.lines: list[str] = []
        self._indent = 0
        self._var_names: set[str] = set()        # Persistent var variables
        self._toplevel_names: set[str] = set()   # All top-level vars (incl. inputs)
        self._type_names: set[str] = set()        # UDTs
        self._func_names: set[str] = set()        # Defined functions
        self._imports: set[str] = set()

    # ─── Helpers ─────────────────────────────────────────────────────────
    def _emit(self, line: str) -> None:
        prefix = "    " * self._indent
        self.lines.append(prefix + line)

    def _emit_blank(self) -> None:
        self.lines.append("")

    # ─── Programa ────────────────────────────────────────────────────────
    def generate(self, prog: ast.Program, settings: dict | None = None) -> str:
        # Header
        self.lines = [
            '"""Auto-generated from Pine Script v{ver} by pine2py."""'.format(ver=prog.version),
            "",
            "from __future__ import annotations",
            "",
            "import math",
            "from dataclasses import dataclass, field",
            "from typing import Any",
            "",
            "from pine2py.runtime import (",
            "    PineRuntime, na, nz, _cmp, _add, _sub, _mul, _div, _mod, _neg, str_tostring, Series,",
            "    ta, color, line as line_mod, box as box_mod, label as label_mod,",
            "    array as array_mod, str_ as str_mod, format_ as format_mod,",
            "    barstate, bar_index_series, time_series,",
            "    math_ as pine_math, strategy,",
            ")",
            "",
            "",
        ]

        # First pass: collect type, var, func and top-level names
        for stmt in prog.statements:
            if isinstance(stmt, ast.TypeDecl):
                self._type_names.add(stmt.name)
            elif isinstance(stmt, ast.FuncDef):
                self._func_names.add(stmt.name)
            elif isinstance(stmt, ast.VarDecl):
                if stmt.is_var:
                    self._var_names.add(stmt.name)
                self._toplevel_names.add(stmt.name)
            elif isinstance(stmt, ast.Assignment) and isinstance(stmt.target, ast.Identifier):
                self._toplevel_names.add(stmt.target.name)
            elif isinstance(stmt, ast.TupleUnpack):
                for tgt in stmt.targets:
                    if isinstance(tgt, ast.Identifier):
                        self._toplevel_names.add(tgt.name)

        # Generate types first
        for stmt in prog.statements:
            if isinstance(stmt, ast.TypeDecl):
                self._gen_type_decl(stmt)

        # Generate functions
        for stmt in prog.statements:
            if isinstance(stmt, ast.FuncDef):
                self._gen_func_def(stmt)

        # Generate main — everything else
        self._emit("def pine_main(rt: PineRuntime) -> None:")
        self._indent += 1
        self._emit('"""Executes one bar of the indicator."""')

        # Aliases for bar built-ins
        self._emit("open = rt.open")
        self._emit("high = rt.high")
        self._emit("low = rt.low")
        self._emit("close = rt.close")
        self._emit("volume = rt.volume")
        self._emit("time = rt.time")
        self._emit("bar_index = rt.bar_index")
        self._emit("last_bar_index = rt.last_bar_index")
        self._emit("strategy = rt.strategy")
        self._emit("timeframe = rt.timeframe")
        self._emit_blank()

        # Persistent variables — read from state
        for stmt in prog.statements:
            if isinstance(stmt, ast.VarDecl) and stmt.is_var:
                # Don't treat type names as vars
                if stmt.name in self._type_names:
                    continue
                self._gen_var_init(stmt)

        self._emit_blank()

        # Rest of code (not type, not funcdef)
        for stmt in prog.statements:
            if isinstance(stmt, (ast.TypeDecl, ast.FuncDef, ast.IndicatorDecl)):
                continue
            if isinstance(stmt, ast.VarDecl) and stmt.is_var:
                continue  # Already initialized above
            self._gen_stmt(stmt)
            # Sync non-var top-level names to rt.state for access from functions
            if isinstance(stmt, ast.VarDecl) and not stmt.is_var:
                name = self._py_name(stmt.name)
                self._emit(f"rt.state['{stmt.name}'] = {name}")
            elif isinstance(stmt, ast.Assignment) and isinstance(stmt.target, ast.Identifier):
                name = self._py_name(stmt.target.name)
                self._emit(f"rt.state['{stmt.target.name}'] = {name}")
            elif isinstance(stmt, ast.TupleUnpack):
                for tgt in stmt.targets:
                    if isinstance(tgt, ast.Identifier):
                        name = self._py_name(tgt.name)
                        self._emit(f"rt.state['{tgt.name}'] = {name}")

        self._emit_blank()

        # Save persistent variables back to state
        for stmt in prog.statements:
            if isinstance(stmt, ast.VarDecl) and stmt.is_var:
                if stmt.name in self._type_names:
                    continue
                self._emit(f"rt.state['{stmt.name}'] = {self._py_name(stmt.name)}")

        self._indent -= 1
        self._emit_blank()

        # Embed settings as module constant
        if settings:
            self._emit(f"PINE_SETTINGS = {repr(settings)}")
            self._emit_blank()

        return "\n".join(self.lines)

    # ─── Type declarations ───────────────────────────────────────────────
    def _gen_type_decl(self, node: ast.TypeDecl) -> None:
        self._emit("@dataclass")
        self._emit(f"class {node.name}:")
        self._indent += 1
        if not node.fields:
            self._emit("pass")
        for f in node.fields:
            py_type = self._pine_type_to_py(f.type_hint)
            default = self._gen_expr(f.value) if f.value else "None"
            if default == "na":
                default = "None"
            self._emit(f"{f.name}: {py_type} = {default}")
        self._indent -= 1
        self._emit_blank()
        self._emit_blank()

    # ─── Helpers: collect Identifiers referenced in a sub-tree ───
    def _collect_idents(self, node: ast.Node) -> set[str]:
        """Returns the Identifier names referenced in the sub-tree."""
        names: set[str] = set()
        if isinstance(node, ast.Identifier):
            names.add(node.name)
        for field_val in vars(node).values():
            if isinstance(field_val, ast.Node):
                names |= self._collect_idents(field_val)
            elif isinstance(field_val, dict):
                for v in field_val.values():
                    if isinstance(v, ast.Node):
                        names |= self._collect_idents(v)
            elif isinstance(field_val, list):
                for item in field_val:
                    if isinstance(item, ast.Node):
                        names |= self._collect_idents(item)
                    elif isinstance(item, tuple):
                        for sub in item:
                            if isinstance(sub, ast.Node):
                                names |= self._collect_idents(sub)
                            elif isinstance(sub, list):
                                for inner in sub:
                                    if isinstance(inner, ast.Node):
                                        names |= self._collect_idents(inner)
        return names

    # ─── Function definitions ────────────────────────────────────────────
    def _gen_func_def(self, node: ast.FuncDef) -> None:
        params = ["rt: PineRuntime"]
        param_names = set()
        for pname, ptype in node.params:
            hint = self._pine_type_to_py(ptype) if ptype else "Any"
            py = self._py_name(pname)
            params.append(f"{py}: {hint}")
            param_names.add(pname)
        self._emit(f"def {node.name}({', '.join(params)}):")
        self._indent += 1
        # Aliases inside functions
        self._emit("open = rt.open; high = rt.high; low = rt.low; close = rt.close")
        self._emit("time = rt.time; bar_index = rt.bar_index")
        # Inject global-scope vars used in this function
        body_idents = set()
        for stmt in node.body:
            body_idents |= self._collect_idents(stmt)
        used_vars = (body_idents & (self._var_names | self._toplevel_names)) - param_names
        for vname in sorted(used_vars):
            py = self._py_name(vname)
            self._emit(f"{py} = rt.state.get('{vname}')")
        # Emit all but the last stmt
        for stmt in node.body[:-1]:
            self._gen_stmt(stmt)
        # Last stmt: ensure it returns a value
        if node.body:
            self._gen_stmt_with_return(node.body[-1])
        self._indent -= 1
        self._emit_blank()
        self._emit_blank()

    def _gen_stmt_with_return(self, node: ast.Node) -> None:
        """Emits a statement ensuring the last expression is a return."""
        if isinstance(node, ast.ExprStmt):
            self._emit(f"return {self._gen_expr(node.expr)}")
        elif isinstance(node, ast.IfStmt):
            self._gen_if_return(node)
        elif isinstance(node, ast.SwitchStmt):
            self._gen_switch_return(node)
        else:
            self._gen_stmt(node)

    def _gen_if_return(self, node: ast.IfStmt) -> None:
        """Emits an if/else where the last expression of each branch is a return."""
        cond = self._gen_expr(node.cond)
        self._emit(f"if {cond}:")
        self._indent += 1
        self._gen_branch_with_return(node.body)
        self._indent -= 1

        for ei_cond, ei_body in node.elseif_clauses:
            self._emit(f"elif {self._gen_expr(ei_cond)}:")
            self._indent += 1
            self._gen_branch_with_return(ei_body)
            self._indent -= 1

        if node.else_body:
            self._emit("else:")
            self._indent += 1
            self._gen_branch_with_return(node.else_body)
            self._indent -= 1

    def _gen_switch_return(self, node: ast.SwitchStmt) -> None:
        """Emits a switch where the last expression of each branch is a return."""
        if node.expr:
            switch_var = self._gen_expr(node.expr)
            tmp = "_sw_val"
            self._emit(f"{tmp} = {switch_var}")
            first = True
            for cond, body in node.cases:
                if cond is None:
                    self._emit("else:")
                elif first:
                    self._emit(f"if {tmp} == {self._gen_expr(cond)}:")
                    first = False
                else:
                    self._emit(f"elif {tmp} == {self._gen_expr(cond)}:")
                self._indent += 1
                self._gen_branch_with_return(body)
                self._indent -= 1
                if cond is not None:
                    first = False
        else:
            first = True
            for cond, body in node.cases:
                if cond is None:
                    self._emit("else:")
                elif first:
                    self._emit(f"if {self._gen_expr(cond)}:")
                    first = False
                else:
                    self._emit(f"elif {self._gen_expr(cond)}:")
                self._indent += 1
                self._gen_branch_with_return(body)
                self._indent -= 1

    def _gen_branch_with_return(self, body: list[ast.Node] | None) -> None:
        """Emits the statements of a branch, returning the last one if it's an expr."""
        if not body:
            self._emit("pass")
            return
        for stmt in body[:-1]:
            self._gen_stmt(stmt)
        self._gen_stmt_with_return(body[-1])

    # ─── var init (persistent) ───────────────────────────────────────────
    def _gen_var_init(self, node: ast.VarDecl) -> None:
        name = self._py_name(node.name)
        default = self._gen_expr(node.value) if node.value else "None"
        if default == "na":
            default = "None"
        self._emit(f"if '{node.name}' not in rt.state:")
        self._indent += 1
        self._emit(f"rt.state['{node.name}'] = {default}")
        self._indent -= 1
        self._emit(f"{name} = rt.state['{node.name}']")

    # ─── Statements ──────────────────────────────────────────────────────
    def _gen_stmt(self, node: ast.Node) -> None:
        if isinstance(node, ast.VarDecl):
            self._gen_var_decl(node)
        elif isinstance(node, ast.Assignment):
            self._gen_assignment(node)
        elif isinstance(node, ast.IfStmt):
            self._gen_if(node)
        elif isinstance(node, ast.ForStmt):
            self._gen_for(node)
        elif isinstance(node, ast.WhileStmt):
            self._gen_while(node)
        elif isinstance(node, ast.SwitchStmt):
            self._gen_switch(node)
        elif isinstance(node, ast.BreakStmt):
            self._emit("break")
        elif isinstance(node, ast.ContinueStmt):
            self._emit("continue")
        elif isinstance(node, ast.ExprStmt):
            self._emit(self._gen_expr(node.expr))
        elif isinstance(node, ast.TupleUnpack):
            self._gen_tuple_unpack(node)
        elif isinstance(node, ast.PlotCall):
            self._gen_plot(node)
        elif isinstance(node, ast.PlotShapeCall):
            self._gen_plotshape(node)
        elif isinstance(node, ast.IndicatorDecl):
            pass  # Skip

    def _gen_var_decl(self, node: ast.VarDecl) -> None:
        name = self._py_name(node.name)
        if node.value:
            val = self._gen_expr(node.value)
            self._emit(f"{name} = {val}")
        else:
            self._emit(f"{name} = None")

    def _gen_assignment(self, node: ast.Assignment) -> None:
        target = self._gen_expr(node.target)
        value = self._gen_expr(node.value)
        if node.op == ":=":
            self._emit(f"{target} = {value}")
        elif node.op == "+=":
            self._emit(f"{target} += {value}")
        elif node.op == "-=":
            self._emit(f"{target} -= {value}")
        elif node.op == "*=":
            self._emit(f"{target} *= {value}")
        elif node.op == "/=":
            self._emit(f"{target} /= {value}")

    def _gen_if(self, node: ast.IfStmt) -> None:
        cond = self._gen_expr(node.cond)
        self._emit(f"if {cond}:")
        self._indent += 1
        if node.body:
            for s in node.body:
                self._gen_stmt(s)
        else:
            self._emit("pass")
        self._indent -= 1

        for ei_cond, ei_body in node.elseif_clauses:
            self._emit(f"elif {self._gen_expr(ei_cond)}:")
            self._indent += 1
            if ei_body:
                for s in ei_body:
                    self._gen_stmt(s)
            else:
                self._emit("pass")
            self._indent -= 1

        if node.else_body:
            self._emit("else:")
            self._indent += 1
            for s in node.else_body:
                self._gen_stmt(s)
            self._indent -= 1

    def _gen_for(self, node: ast.ForStmt) -> None:
        var = self._py_name(node.var)
        start = self._gen_expr(node.start)
        end = self._gen_expr(node.end)
        if node.step:
            step = self._gen_expr(node.step)
            self._emit(f"for {var} in range(int({start}), int({end}) + 1, int({step})):")
        else:
            # Pine auto-detects direction: if start > end, step is -1
            self._emit(f"for {var} in (range(int({start}), int({end}) + 1) if int({start}) <= int({end}) else range(int({start}), int({end}) - 1, -1)):")
        self._indent += 1
        if node.body:
            for s in node.body:
                self._gen_stmt(s)
        else:
            self._emit("pass")
        self._indent -= 1

    def _gen_while(self, node: ast.WhileStmt) -> None:
        cond = self._gen_expr(node.cond)
        self._emit(f"while {cond}:")
        self._indent += 1
        if node.body:
            for s in node.body:
                self._gen_stmt(s)
        else:
            self._emit("pass")
        self._indent -= 1

    def _gen_switch(self, node: ast.SwitchStmt) -> None:
        if node.expr:
            switch_var = self._gen_expr(node.expr)
            tmp = "_sw_val"
            self._emit(f"{tmp} = {switch_var}")
            first = True
            for cond, body in node.cases:
                if cond is None:
                    kw = "else"
                elif first:
                    kw = f"if {tmp} == " if not isinstance(cond, ast.StringLit) else f"if {tmp} == "
                    kw = f"if {tmp} == {self._gen_expr(cond)}"
                    first = False
                else:
                    kw = f"elif {tmp} == {self._gen_expr(cond)}"

                if cond is None:
                    self._emit(f"else:")
                else:
                    self._emit(f"{kw}:")
                self._indent += 1
                for s in body:
                    self._gen_stmt(s)
                self._indent -= 1
                if cond is not None:
                    first = False
        else:
            # Switch without expression = if/elif chain
            first = True
            for cond, body in node.cases:
                if cond is None:
                    self._emit("else:")
                elif first:
                    self._emit(f"if {self._gen_expr(cond)}:")
                    first = False
                else:
                    self._emit(f"elif {self._gen_expr(cond)}:")
                self._indent += 1
                for s in body:
                    self._gen_stmt(s)
                self._indent -= 1

    def _gen_tuple_unpack(self, node: ast.TupleUnpack) -> None:
        names = ", ".join(self._py_name(n) for n in node.names)
        val = self._gen_expr(node.value)
        self._emit(f"{names} = {val}")

    def _gen_plot(self, node: ast.PlotCall) -> None:
        args = ", ".join(self._gen_expr(a) for a in node.args)
        kwargs = ", ".join(f"{k}={self._gen_expr(v)}" for k, v in node.kwargs.items())
        all_args = ", ".join(filter(None, [args, kwargs]))
        self._emit(f"rt.{node.func_name}({all_args})")

    def _gen_plotshape(self, node: ast.PlotShapeCall) -> None:
        args = ", ".join(self._gen_expr(a) for a in node.args)
        kwargs = ", ".join(f"{k}={self._gen_expr(v)}" for k, v in node.kwargs.items())
        all_args = ", ".join(filter(None, [args, kwargs]))
        self._emit(f"rt.plotshape({all_args})")

    # ─── Expressions ─────────────────────────────────────────────────────
    def _gen_expr(self, node: ast.Node) -> str:
        if isinstance(node, ast.NumberLit):
            return str(int(node.value)) if node.is_int else str(node.value)

        if isinstance(node, ast.StringLit):
            return repr(node.value)

        if isinstance(node, ast.BoolLit):
            return "True" if node.value else "False"

        if isinstance(node, ast.NaLit):
            return "None"

        if isinstance(node, ast.ArrayLit):
            elements = ", ".join(self._gen_expr(e) for e in node.elements)
            return f"[{elements}]"

        if isinstance(node, ast.Identifier):
            return self._py_name(node.name)

        if isinstance(node, ast.DotAccess):
            obj = self._gen_expr(node.obj)
            return self._translate_dot_access(obj, node.member)

        if isinstance(node, ast.IndexAccess):
            obj = self._gen_expr(node.obj)
            idx = self._gen_expr(node.index)
            # In Pine, series[n] accesses n bars back
            return f"rt.series_get({obj}, {idx})"

        if isinstance(node, ast.FuncCall):
            return self._gen_func_call(node)

        if isinstance(node, ast.MethodCall):
            return self._gen_method_call(node)

        if isinstance(node, ast.UnaryOp):
            operand = self._gen_expr(node.operand)
            if node.op == "not":
                return f"(not {operand})"
            if node.op == "-":
                return f"_neg({operand})"
            return f"({node.op}{operand})"

        if isinstance(node, ast.BinOp):
            left = self._gen_expr(node.left)
            right = self._gen_expr(node.right)
            op = node.op
            # Numeric comparisons: use _cmp to handle None/na
            if op in (">", "<", ">=", "<="):
                return f"_cmp({left}, {right}, '{op}')"
            # Arithmetic: use na-safe helpers
            _arith = {"+": "_add", "-": "_sub", "*": "_mul", "/": "_div", "%": "_mod"}
            if op in _arith:
                return f"{_arith[op]}({left}, {right})"
            return f"({left} {op} {right})"

        if isinstance(node, ast.TernaryOp):
            cond = self._gen_expr(node.cond)
            then_v = self._gen_expr(node.then_val)
            else_v = self._gen_expr(node.else_val)
            return f"({then_v} if {cond} else {else_v})"

        # SwitchStmt/IfStmt as expression — generate as inline
        if isinstance(node, ast.SwitchStmt):
            return self._gen_switch_expr(node)

        if isinstance(node, ast.IfStmt):
            return self._gen_if_expr(node)

        return f"# UNKNOWN: {type(node).__name__}"

    # ─── Dot access translation ──────────────────────────────────────────
    def _translate_dot_access(self, obj: str, member: str) -> str:
        # Pine → Python namespace mapping
        mapping = {
            "color": "color",
            "line": "line_mod",
            "box": "box_mod",
            "label": "label_mod",
            "array": "array_mod",
            "str": "str_mod",
            "math": "pine_math",
            "format": "format_mod",
            "barstate": "barstate",
            "strategy": "strategy",
            "timeframe": "timeframe",
            "ta": "ta",
            "input": "rt.input",
            "_input": "rt.input",
            "_format": "format_mod",
            "size": "rt.size",
            "shape": "rt.shape",
            "location": "rt.location",
            "xloc": "rt.xloc",
        }

        if obj in mapping:
            return f"{mapping[obj]}.{member}"

        return f"{obj}.{member}"

    # ─── Function calls ──────────────────────────────────────────────────
    def _gen_func_call(self, node: ast.FuncCall) -> str:
        func = self._gen_expr(node.func)
        args = ", ".join(self._gen_expr(a) for a in node.args)
        kwargs = ", ".join(f"{k}={self._gen_expr(v)}" for k, v in node.kwargs.items())
        all_args = ", ".join(filter(None, [args, kwargs]))

        # Pine type casts: float(na) / int(na) → None en Python
        if func in ("float", "int") and all_args == "None":
            return "None"

        # Traducir funciones built-in de Pine
        func = self._translate_func(func)

        # Funciones definidas por usuario necesitan rt como primer arg
        base_name = func.split("(")[0].split(".")[-1]
        if base_name in self._func_names:
            all_args = f"rt, {all_args}" if all_args else "rt"

        return f"{func}({all_args})"

    def _gen_method_call(self, node: ast.MethodCall) -> str:
        obj = self._gen_expr(node.obj)
        args = ", ".join(self._gen_expr(a) for a in node.args)
        kwargs = ", ".join(f"{k}={self._gen_expr(v)}" for k, v in node.kwargs.items())
        all_args = ", ".join(filter(None, [args, kwargs]))

        # input.bool/int/float/string/source/session → rt.input_*
        if obj in ("_input", "input") and node.method in ("bool", "int", "float", "string", "color", "source", "session"):
            return f"rt.input_{node.method}({all_args})"

        # UDT.new() → Type()
        if node.method == "new" and obj in self._type_names:
            return f"{obj}({all_args})"

        # Namespace method calls: array.push → rt.array_push, etc.
        # Intentar traducir via namespace mapping + _translate_func
        ns_mapped = self._translate_dot_access(obj, node.method)
        translated = self._translate_func(ns_mapped)
        if translated != ns_mapped:
            return f"{translated}({all_args})"
        # If no specific translation, use the mapped namespace
        if ns_mapped != f"{obj}.{node.method}":
            return f"{ns_mapped}({all_args})"

        return f"{obj}.{node.method}({all_args})"

    def _translate_func(self, func: str) -> str:
        """Translates Pine function names to Python."""
        translations = {
            # ta namespace
            "ta.pivothigh": "ta.pivothigh",
            "ta.pivotlow": "ta.pivotlow",
            "ta.sma": "ta.sma",
            "ta.change": "rt.ta_change",
            "ta.atr": "rt.ta_atr",
            # nz/na como funciones
            "nz": "nz",
            "na": "na",
            # time() as function (session check)
            "time": "rt.time_func",
            # Box/Line/Label
            "box_mod.new": "rt.box_new",
            "box_mod.set_right": "rt.box_set_right",
            "box_mod.set_top": "rt.box_set_top",
            "box_mod.set_bottom": "rt.box_set_bottom",
            "box_mod.set_bgcolor": "rt.box_set_bgcolor",
            "box_mod.set_border_color": "rt.box_set_border_color",
            "box_mod.delete": "rt.box_delete",
            "line_mod.new": "rt.line_new",
            "line_mod.set_xy1": "rt.line_set_xy1",
            "line_mod.set_xy2": "rt.line_set_xy2",
            "line_mod.set_x2": "rt.line_set_x2",
            "line_mod.set_color": "rt.line_set_color",
            "line_mod.set_style": "rt.line_set_style",
            "line_mod.set_y1": "rt.line_set_y1",
            "line_mod.set_y2": "rt.line_set_y2",
            "line_mod.delete": "rt.line_delete",
            "label_mod.new": "rt.label_new",
            "label_mod.delete": "rt.label_delete",
            # array
            "array_mod.new_line": "rt.array_new",
            "array_mod.new_float": "rt.array_new",
            "array_mod.new_bool": "rt.array_new",
            "array_mod.new_box": "rt.array_new",
            "array_mod.push": "rt.array_push",
            "array_mod.get": "rt.array_get",
            "array_mod.remove": "rt.array_remove",
            "array_mod.size": "rt.array_size",
            "array_mod.from": "rt.array_from",
            "array_mod.set": "rt.array_set",
            "array_mod.last": "rt.array_last",
            # str
            "str_mod.tostring": "str_tostring",
            # input
            "rt.input.bool": "rt.input_bool",
            "rt.input.int": "rt.input_int",
            "rt.input.float": "rt.input_float",
            "rt.input.string": "rt.input_string",
            "rt.input.source": "rt.input_source",
            "rt.input.color": "rt.input_color",
            "rt.input.session": "rt.input_session",
            # strategy
            "strategy.entry": "strategy.entry",
            "strategy.exit": "strategy.exit",
            # color
            "color.new": "color.new",
        }
        return translations.get(func, func)

    # ─── Switch/If as expression ──────────────────────────────────────────
    def _gen_switch_expr(self, node: ast.SwitchStmt) -> str:
        """Generates switch as a chained ternary expression."""
        if not node.cases:
            return "None"

        def case_expr(idx: int) -> str:
            if idx >= len(node.cases):
                return "None"
            cond, body = node.cases[idx]
            # Case value: last expression of the body
            val = "None"
            if body:
                last = body[-1]
                if isinstance(last, ast.ExprStmt):
                    val = self._gen_expr(last.expr)
                else:
                    val = self._gen_expr(last) if isinstance(last, ast.Node) else "None"
            if cond is None:
                return val  # default/else
            rest = case_expr(idx + 1)
            if node.expr:
                cond_str = f"{self._gen_expr(node.expr)} == {self._gen_expr(cond)}"
            else:
                cond_str = self._gen_expr(cond)
            return f"({val} if {cond_str} else {rest})"

        return case_expr(0)

    def _gen_if_expr(self, node: ast.IfStmt) -> str:
        """Generates if as a ternary expression."""
        cond = self._gen_expr(node.cond)
        then_val = "None"
        if node.body:
            last = node.body[-1]
            then_val = self._gen_expr(last.expr) if isinstance(last, ast.ExprStmt) else "None"
        else_val = "None"
        if node.else_body:
            last = node.else_body[-1]
            else_val = self._gen_expr(last.expr) if isinstance(last, ast.ExprStmt) else "None"
        return f"({then_val} if {cond} else {else_val})"

    # ─── Utilities ───────────────────────────────────────────────────────
    def _py_name(self, name: str) -> str:
        """Converts a Pine name to a valid Python name."""
        # Avoid collisions with Python keywords
        # NOT line/box/label — those are handled via _translate_dot_access
        py_reserved = {"type", "input", "format"}
        if name in py_reserved:
            return f"_{name}"
        return name

    def _pine_type_to_py(self, pine_type: str | None) -> str:
        if not pine_type:
            return "Any"
        mapping = {
            "int": "int | None",
            "float": "float | None",
            "bool": "bool",
            "string": "str | None",
            "color": "str | None",
            "line": "int | None",
            "box": "int | None",
            "label": "int | None",
            "int[]": "list",
            "float[]": "list",
            "bool[]": "list",
            "line[]": "list",
            "box[]": "list",
        }
        return mapping.get(pine_type, "Any")


def generate(prog: ast.Program, settings: dict | None = None) -> str:
    """Convenience function."""
    return PythonGenerator().generate(prog, settings)

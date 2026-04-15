"""Codegen TS — generates TypeScript code from a Pine Script AST.

Produces a .ts file that uses the pine2ts runtime to emulate
bar-by-bar Pine Script execution in TypeScript / Angular.
"""

from __future__ import annotations

from typing import Any

from pine_lib import ast_nodes as ast


class CodegenTSError(Exception):
    pass


class TypeScriptGenerator:
    """Generates TypeScript code from a Pine Script AST."""

    def __init__(self) -> None:
        self.lines: list[str] = []
        self._indent: int = 0
        self._var_names: set[str] = set()
        self._toplevel_names: set[str] = set()
        self._type_names: set[str] = set()
        self._func_names: set[str] = set()

    # ─── Helpers ─────────────────────────────────────────────────────────

    def _emit(self, line: str = "") -> None:
        if not line:
            self.lines.append("")
            return
        prefix = "  " * self._indent
        self.lines.append(prefix + line)

    def _block_open(self) -> None:
        self._indent += 1

    def _block_close(self) -> None:
        self._indent -= 1
        self._emit("}")

    # ─── Main entry ──────────────────────────────────────────────────────

    def generate(self, prog: ast.Program, settings: dict[str, Any] | None = None) -> str:
        self.lines = [
            f"// Auto-generated from Pine Script v{prog.version} by pine2ts.",
            "// Do not edit — regenerate from the .pine source.",
            "",
            "import {",
            "  PineRuntime, Series, PineFloat, PineColor, PineSettings,",
            "  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum,",
            "  strTostring, str, format, ta, color, pineMath, array,",
            "  barstate, timeframe, Strategy,",
            "  line as lineStyle, label as labelStyle,",
            "} from './pine-runtime';",
            "",
        ]

        # First pass: collect metadata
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
                for n in stmt.names:
                    self._toplevel_names.add(n)

        # Generate interfaces for UDTs
        for stmt in prog.statements:
            if isinstance(stmt, ast.TypeDecl):
                self._gen_interface(stmt)

        # Generate functions
        for stmt in prog.statements:
            if isinstance(stmt, ast.FuncDef):
                self._gen_func_def(stmt)

        # Generate main function
        self._emit("export function pineMain(rt: PineRuntime): void {")
        self._block_open()

        # Aliases
        self._emit("const open = rt.open;")
        self._emit("const high = rt.high;")
        self._emit("const low = rt.low;")
        self._emit("const close = rt.close;")
        self._emit("const volume = rt.volume;")
        self._emit("const time = rt.time;")
        self._emit("const barIndex = rt.barIndex;")
        self._emit("const bar_index = rt.barIndex;")
        self._emit("const lastBarIndex = rt.lastBarIndex;")
        self._emit("const last_bar_index = rt.lastBarIndex;")
        self._emit("")

        # Persistent variables — read from state
        for stmt in prog.statements:
            if isinstance(stmt, ast.VarDecl) and stmt.is_var:
                if stmt.name in self._type_names:
                    continue
                self._gen_var_init(stmt)
        self._emit("")

        # Rest of code
        for stmt in prog.statements:
            if isinstance(stmt, (ast.TypeDecl, ast.FuncDef, ast.IndicatorDecl)):
                continue
            if isinstance(stmt, ast.VarDecl) and stmt.is_var:
                continue
            self._gen_stmt(stmt)
            # Sync to state
            if isinstance(stmt, ast.VarDecl) and not stmt.is_var:
                name = self._ts_name(stmt.name)
                self._emit(f"rt.state['{stmt.name}'] = {name};")
            elif isinstance(stmt, ast.Assignment) and isinstance(stmt.target, ast.Identifier):
                name = self._ts_name(stmt.target.name)
                self._emit(f"rt.state['{stmt.target.name}'] = {name};")
            elif isinstance(stmt, ast.TupleUnpack):
                for n in stmt.names:
                    name = self._ts_name(n)
                    self._emit(f"rt.state['{n}'] = {name};")

        self._emit("")

        # Save persistent variables back
        for stmt in prog.statements:
            if isinstance(stmt, ast.VarDecl) and stmt.is_var:
                if stmt.name in self._type_names:
                    continue
                self._emit(f"rt.state['{stmt.name}'] = {self._ts_name(stmt.name)};")

        self._block_close()
        self._emit("")

        # Embed settings
        if settings:
            self._emit(f"export const PINE_SETTINGS: PineSettings = {self._settings_to_ts(settings)};")
            self._emit("")

        return "\n".join(self.lines)

    # ─── Interfaces (type → interface) ───────────────────────────────────

    def _gen_interface(self, node: ast.TypeDecl) -> None:
        self._emit(f"export interface {node.name} {{")
        self._block_open()
        for f in node.fields:
            ts_type = self._pine_type_to_ts(f.type_hint)
            default = self._gen_expr(f.value) if f.value else "null"
            if default == "na":
                default = "null"
            self._emit(f"{f.name}: {ts_type};")
        self._block_close()
        self._emit("")

        # Factory function
        self._emit(f"function {node.name}_new(")
        self._block_open()
        params: list[str] = []
        for f in node.fields:
            ts_type = self._pine_type_to_ts(f.type_hint)
            default = self._gen_expr(f.value) if f.value else "null"
            if default == "na":
                default = "null"
            params.append(f"{f.name}: {ts_type} = {default}")
        self._emit(", ".join(params))
        self._indent -= 1
        self._emit(f"): {node.name} {{")
        self._block_open()
        fields = ", ".join(f.name for f in node.fields)
        self._emit(f"return {{ {fields} }};")
        self._block_close()
        self._emit("")

    # ─── Function definitions ────────────────────────────────────────────

    def _gen_func_def(self, node: ast.FuncDef) -> None:
        params = ["rt: PineRuntime"]
        param_names = set()
        for pname, ptype in node.params:
            hint = self._pine_type_to_ts(ptype) if ptype else "any"
            ts = self._ts_name(pname)
            params.append(f"{ts}: {hint}")
            param_names.add(pname)

        self._emit(f"function {node.name}({', '.join(params)}): any {{")
        self._block_open()

        # Aliases
        self._emit("const open = rt.open, high = rt.high, low = rt.low, close = rt.close;")
        self._emit("const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;")

        # Inject global-scope vars used in body
        body_idents = set()
        for stmt in node.body:
            body_idents |= self._collect_idents(stmt)
        used_vars = (body_idents & (self._var_names | self._toplevel_names)) - param_names
        for vname in sorted(used_vars):
            ts = self._ts_name(vname)
            self._emit(f"let {ts} = rt.state['{vname}'] as any;")

        # Body statements
        for stmt in node.body[:-1]:
            self._gen_stmt(stmt)
        if node.body:
            self._gen_stmt_with_return(node.body[-1])

        self._block_close()
        self._emit("")

    def _gen_stmt_with_return(self, node: ast.Node) -> None:
        if isinstance(node, ast.ExprStmt):
            self._emit(f"return {self._gen_expr(node.expr)};")
        elif isinstance(node, ast.IfStmt):
            self._gen_if_return(node)
        elif isinstance(node, ast.SwitchStmt):
            self._gen_switch_return(node)
        else:
            self._gen_stmt(node)

    def _gen_if_return(self, node: ast.IfStmt) -> None:
        cond = self._gen_expr(node.cond)
        self._emit(f"if ({cond}) {{")
        self._block_open()
        self._gen_branch_with_return(node.body)
        self._block_close()

        for ei_cond, ei_body in node.elseif_clauses:
            self._emit(f" else if ({self._gen_expr(ei_cond)}) {{")
            self._block_open()
            self._gen_branch_with_return(ei_body)
            self._block_close()

        if node.else_body:
            self._emit(" else {")
            self._block_open()
            self._gen_branch_with_return(node.else_body)
            self._block_close()

    def _gen_switch_return(self, node: ast.SwitchStmt) -> None:
        if node.expr:
            tmp = self._gen_expr(node.expr)
            self._emit(f"const _sw = {tmp};")
            first = True
            for cond, body in node.cases:
                if cond is None:
                    self._emit("} else {")
                elif first:
                    self._emit(f"if (_sw === {self._gen_expr(cond)}) {{")
                    first = False
                else:
                    self._emit(f"}} else if (_sw === {self._gen_expr(cond)}) {{")
                self._block_open()
                self._gen_branch_with_return(body)
                self._indent -= 1
            self._emit("}")
        else:
            first = True
            for cond, body in node.cases:
                if cond is None:
                    self._emit("} else {")
                elif first:
                    self._emit(f"if ({self._gen_expr(cond)}) {{")
                    first = False
                else:
                    self._emit(f"}} else if ({self._gen_expr(cond)}) {{")
                self._block_open()
                self._gen_branch_with_return(body)
                self._indent -= 1
            self._emit("}")

    def _gen_branch_with_return(self, body: list[ast.Node] | None) -> None:
        if not body:
            self._emit("// empty")
            return
        for stmt in body[:-1]:
            self._gen_stmt(stmt)
        self._gen_stmt_with_return(body[-1])

    # ─── var init (persistent) ───────────────────────────────────────────

    def _gen_var_init(self, node: ast.VarDecl) -> None:
        name = self._ts_name(node.name)
        default = self._gen_expr(node.value) if node.value else "null"
        if default == "na":
            default = "null"
        self._emit(f"if (rt.state['{node.name}'] === undefined) {{")
        self._block_open()
        self._emit(f"rt.state['{node.name}'] = {default};")
        self._block_close()
        self._emit(f"let {name} = rt.state['{node.name}'] as any;")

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
            self._emit("break;")
        elif isinstance(node, ast.ContinueStmt):
            self._emit("continue;")
        elif isinstance(node, ast.ExprStmt):
            self._emit(f"{self._gen_expr(node.expr)};")
        elif isinstance(node, ast.TupleUnpack):
            self._gen_tuple_unpack(node)
        elif isinstance(node, ast.PlotCall):
            self._gen_plot(node)
        elif isinstance(node, ast.PlotShapeCall):
            self._gen_plotshape(node)
        elif isinstance(node, ast.IndicatorDecl):
            pass

    def _gen_var_decl(self, node: ast.VarDecl) -> None:
        name = self._ts_name(node.name)
        if node.value:
            val = self._gen_expr(node.value)
            self._emit(f"let {name}: any = {val};")
        else:
            self._emit(f"let {name}: any = null;")

    def _gen_assignment(self, node: ast.Assignment) -> None:
        target = self._gen_expr(node.target)
        value = self._gen_expr(node.value)
        if node.op == ":=":
            self._emit(f"{target} = {value};")
        elif node.op == "+=":
            self._emit(f"{target} += {value};")
        elif node.op == "-=":
            self._emit(f"{target} -= {value};")
        elif node.op == "*=":
            self._emit(f"{target} *= {value};")
        elif node.op == "/=":
            self._emit(f"{target} /= {value};")

    def _gen_if(self, node: ast.IfStmt) -> None:
        cond = self._gen_expr(node.cond)
        self._emit(f"if ({cond}) {{")
        self._block_open()
        if node.body:
            for s in node.body:
                self._gen_stmt(s)
        self._block_close()

        for ei_cond, ei_body in node.elseif_clauses:
            self._emit(f" else if ({self._gen_expr(ei_cond)}) {{")
            self._block_open()
            if ei_body:
                for s in ei_body:
                    self._gen_stmt(s)
            self._block_close()

        if node.else_body:
            self._emit(" else {")
            self._block_open()
            for s in node.else_body:
                self._gen_stmt(s)
            self._block_close()

    def _gen_for(self, node: ast.ForStmt) -> None:
        var = self._ts_name(node.var)
        start = self._gen_expr(node.start)
        end = self._gen_expr(node.end)
        if node.step:
            step = self._gen_expr(node.step)
            # Auto-detect direction based on step sign; coerce nulls to 0
            self._emit(f"const _start = _toNum({start}), _end = _toNum({end}), _step = _toNum({step});")
            self._emit(f"for (let {var} = _start; _step > 0 ? {var} <= _end : {var} >= _end; {var} += _step) {{")
        else:
            # Pine auto-detects direction; coerce nulls to 0
            self._emit(f"const _start = _toNum({start}), _end = _toNum({end});")
            self._emit(f"for (let {var} = _start; _start <= _end ? {var} <= _end : {var} >= _end; {var} += _start <= _end ? 1 : -1) {{")
        self._block_open()
        if node.body:
            for s in node.body:
                self._gen_stmt(s)
        self._block_close()

    def _gen_while(self, node: ast.WhileStmt) -> None:
        cond = self._gen_expr(node.cond)
        self._emit(f"while ({cond}) {{")
        self._block_open()
        if node.body:
            for s in node.body:
                self._gen_stmt(s)
        self._block_close()

    def _gen_switch(self, node: ast.SwitchStmt) -> None:
        if node.expr:
            tmp = self._gen_expr(node.expr)
            self._emit(f"const _sw = {tmp};")
            first = True
            for cond, body in node.cases:
                if cond is None:
                    self._emit("} else {")
                elif first:
                    self._emit(f"if (_sw === {self._gen_expr(cond)}) {{")
                    first = False
                else:
                    self._emit(f"}} else if (_sw === {self._gen_expr(cond)}) {{")
                self._block_open()
                for s in body:
                    self._gen_stmt(s)
                self._indent -= 1
            self._emit("}")
        else:
            first = True
            for cond, body in node.cases:
                if cond is None:
                    self._emit("} else {")
                elif first:
                    self._emit(f"if ({self._gen_expr(cond)}) {{")
                    first = False
                else:
                    self._emit(f"}} else if ({self._gen_expr(cond)}) {{")
                self._block_open()
                for s in body:
                    self._gen_stmt(s)
                self._indent -= 1
            self._emit("}")

    def _gen_tuple_unpack(self, node: ast.TupleUnpack) -> None:
        val = self._gen_expr(node.value)
        names = [self._ts_name(n) for n in node.names]
        self._emit(f"const [{', '.join(names)}] = {val};")

    def _gen_plot(self, node: ast.PlotCall) -> None:
        args = ", ".join(self._gen_expr(a) for a in node.args)
        kwargs = ", ".join(f"/*{k}*/ {self._gen_expr(v)}" for k, v in node.kwargs.items())
        all_args = ", ".join(filter(None, [args, kwargs]))
        self._emit(f"rt.plot({all_args});")

    def _gen_plotshape(self, node: ast.PlotShapeCall) -> None:
        args = ", ".join(self._gen_expr(a) for a in node.args)
        kwargs = ", ".join(f"/*{k}*/ {self._gen_expr(v)}" for k, v in node.kwargs.items())
        all_args = ", ".join(filter(None, [args, kwargs]))
        self._emit(f"rt.plotshape({all_args});")

    # ─── Expressions ─────────────────────────────────────────────────────

    def _gen_expr(self, node: ast.Node) -> str:
        if isinstance(node, ast.NumberLit):
            return str(int(node.value)) if node.is_int else str(node.value)

        if isinstance(node, ast.StringLit):
            # Use single quotes for TS consistency
            escaped = node.value.replace("\\", "\\\\").replace("'", "\\'").replace("\n", "\\n")
            return f"'{escaped}'"

        if isinstance(node, ast.BoolLit):
            return "true" if node.value else "false"

        if isinstance(node, ast.NaLit):
            return "null"

        if isinstance(node, ast.ArrayLit):
            elements = ", ".join(self._gen_expr(e) for e in node.elements)
            return f"[{elements}]"

        if isinstance(node, ast.Identifier):
            return self._ts_name(node.name)

        if isinstance(node, ast.DotAccess):
            obj = self._gen_expr(node.obj)
            return self._translate_dot_access(obj, node.member)

        if isinstance(node, ast.IndexAccess):
            obj = self._gen_expr(node.obj)
            idx = self._gen_expr(node.index)
            return f"rt.seriesGet({obj}, {idx})"

        if isinstance(node, ast.FuncCall):
            return self._gen_func_call(node)

        if isinstance(node, ast.MethodCall):
            return self._gen_method_call(node)

        if isinstance(node, ast.UnaryOp):
            operand = self._gen_expr(node.operand)
            if node.op == "not":
                return f"(!{operand})"
            if node.op == "-":
                return f"_neg({operand})"
            return f"({node.op}{operand})"

        if isinstance(node, ast.BinOp):
            left = self._gen_expr(node.left)
            right = self._gen_expr(node.right)
            op = node.op
            if op in (">", "<", ">=", "<="):
                return f"_cmp({left}, {right}, '{op}')"
            arith = {"+": "_add", "-": "_sub", "*": "_mul", "/": "_div", "%": "_mod"}
            if op in arith:
                return f"{arith[op]}({left}, {right})"
            if op == "and":
                return f"({left} && {right})"
            if op == "or":
                return f"({left} || {right})"
            if op == "==":
                return f"({left} === {right})"
            if op == "!=":
                return f"({left} !== {right})"
            return f"({left} {op} {right})"

        if isinstance(node, ast.TernaryOp):
            cond = self._gen_expr(node.cond)
            then_v = self._gen_expr(node.then_val)
            else_v = self._gen_expr(node.else_val)
            return f"({cond} ? {then_v} : {else_v})"

        if isinstance(node, ast.SwitchStmt):
            return self._gen_switch_expr(node)

        if isinstance(node, ast.IfStmt):
            return self._gen_if_expr(node)

        return f"/* UNKNOWN: {type(node).__name__} */ null"

    # ─── Dot access translation ──────────────────────────────────────────

    def _translate_dot_access(self, obj: str, member: str) -> str:
        mapping: dict[str, str] = {
            "color": "color",
            "math": "pineMath",
            "ta": "ta",
            "array": "array",
            "str": "str",
            "barstate": "barstate",
            "strategy": "rt.strategy",
            "timeframe": "rt.timeframe",
            "format": "format",
            "input": "rt",
            "_input": "rt",
            "size": "rt.size",
            "shape": "rt.shape",
            "location": "rt.location",
            "xloc": "rt.xloc",
        }

        if obj in mapping:
            mapped = mapping[obj]
            return f"{mapped}.{member}"

        # line/box/label: style constants → lineStyle/labelStyle, methods → rt.*
        if obj == "line":
            if member.startswith("style_"):
                return f"lineStyle.{member}"
            camel = self._to_camel(f"line_{member}")
            return f"rt.{camel}"
        if obj == "box":
            camel = self._to_camel(f"box_{member}")
            return f"rt.{camel}"
        if obj == "label":
            if member.startswith("style_"):
                return f"labelStyle.{member}"
            camel = self._to_camel(f"label_{member}")
            return f"rt.{camel}"

        return f"{obj}.{member}"

    # ─── Function calls ──────────────────────────────────────────────────

    def _gen_func_call(self, node: ast.FuncCall) -> str:
        func = self._gen_expr(node.func)
        args = ", ".join(self._gen_expr(a) for a in node.args)
        kwargs = ", ".join(f"/*{k}*/ {self._gen_expr(v)}" for k, v in node.kwargs.items())
        all_args = ", ".join(filter(None, [args, kwargs]))

        # Type casts
        if func in ("float", "int") and all_args == "null":
            return "null"

        func = self._translate_func(func)

        # User-defined functions need rt as first arg
        base_name = func.split("(")[0].split(".")[-1]
        if base_name in self._func_names:
            all_args = f"rt, {all_args}" if all_args else "rt"

        return f"{func}({all_args})"

    def _gen_method_call(self, node: ast.MethodCall) -> str:
        obj = self._gen_expr(node.obj)
        args = ", ".join(self._gen_expr(a) for a in node.args)
        kwargs = ", ".join(f"/*{k}*/ {self._gen_expr(v)}" for k, v in node.kwargs.items())
        all_args = ", ".join(filter(None, [args, kwargs]))

        # input.bool/int/float/string/source/session → rt.input*
        if obj in ("_input", "input") and node.method in ("bool", "int", "float", "string", "color", "source", "session"):
            camel = self._to_camel(f"input_{node.method}")
            return f"rt.{camel}({all_args})"

        # UDT.new() → Type_new()
        if node.method == "new" and obj in self._type_names:
            return f"{obj}_new({all_args})"

        # Namespace method calls
        ns_mapped = self._translate_dot_access(obj, node.method)
        translated = self._translate_func(ns_mapped)
        if translated != ns_mapped:
            return f"{translated}({all_args})"
        if ns_mapped != f"{obj}.{node.method}":
            return f"{ns_mapped}({all_args})"

        return f"{obj}.{node.method}({all_args})"

    def _translate_func(self, func: str) -> str:
        translations: dict[str, str] = {
            # ta module — stateful → rt instance methods
            "ta.ema": "rt.taEma",
            "ta.rma": "rt.taRma",
            "ta.atr": "rt.taAtr",
            "ta.tr": "rt.taTr",
            "ta.change": "rt.taChange",
            "ta.macd": "rt.taMacd",
            "ta.mfi": "rt.taMfi",
            "ta.obv": "rt.taObv",
            "ta.cum": "rt.taCum",
            "ta.supertrend": "rt.taSupertrend",
            "ta.barssince": "rt.taBarssince",
            # ta module — stateless (computed from series window)
            "ta.pivothigh": "ta.pivothigh",
            "ta.pivotlow": "ta.pivotlow",
            "ta.sma": "ta.sma",
            "ta.wma": "ta.wma",
            "ta.vwma": "ta.vwma",
            "ta.rsi": "ta.rsi",
            "ta.stdev": "ta.stdev",
            "ta.variance": "ta.variance",
            "ta.highest": "ta.highest",
            "ta.lowest": "ta.lowest",
            "ta.highestbars": "ta.highestbars",
            "ta.lowestbars": "ta.lowestbars",
            "ta.crossover": "ta.crossover",
            "ta.crossunder": "ta.crossunder",
            "ta.rising": "ta.rising",
            "ta.falling": "ta.falling",
            "ta.cci": "ta.cci",
            "ta.bb": "ta.bb",
            "ta.linreg": "ta.linreg",
            "ta.percentrank": "ta.percentrank",
            "ta.correlation": "ta.correlation",
            "ta.valuewhen": "ta.valuewhen",
            "ta.swma": "ta.swma",
            "ta.hma": "ta.hma",
            # Strategy
            "rt.strategy.entry": "rt.strategy.entry",
            "rt.strategy.exit": "rt.strategy.exit",
            "rt.strategy.closeRemaining": "rt.strategy.closeRemaining",
            # Misc
            "nz": "nz",
            "na": "isNa",
            "time": "rt.timeFunc",
            # Box drawing
            "rt.boxNew": "rt.boxNew",
            "rt.boxSetLeft": "rt.boxSetLeft",
            "rt.boxSetRight": "rt.boxSetRight",
            "rt.boxSetTop": "rt.boxSetTop",
            "rt.boxSetBottom": "rt.boxSetBottom",
            "rt.boxSetLeftTop": "rt.boxSetLeftTop",
            "rt.boxSetRightBottom": "rt.boxSetRightBottom",
            "rt.boxSetBgcolor": "rt.boxSetBgcolor",
            "rt.boxSetBorderColor": "rt.boxSetBorderColor",
            "rt.boxSetBorderWidth": "rt.boxSetBorderWidth",
            "rt.boxSetBorderStyle": "rt.boxSetBorderStyle",
            "rt.boxSetText": "rt.boxSetText",
            "rt.boxSetTextColor": "rt.boxSetTextColor",
            "rt.boxGetLeft": "rt.boxGetLeft",
            "rt.boxGetRight": "rt.boxGetRight",
            "rt.boxGetTop": "rt.boxGetTop",
            "rt.boxGetBottom": "rt.boxGetBottom",
            "rt.boxDelete": "rt.boxDelete",
            # Line drawing
            "rt.lineNew": "rt.lineNew",
            "rt.lineSetX1": "rt.lineSetX1",
            "rt.lineSetY1": "rt.lineSetY1",
            "rt.lineSetX2": "rt.lineSetX2",
            "rt.lineSetY2": "rt.lineSetY2",
            "rt.lineSetXy1": "rt.lineSetXy1",
            "rt.lineSetXy2": "rt.lineSetXy2",
            "rt.lineSetColor": "rt.lineSetColor",
            "rt.lineSetStyle": "rt.lineSetStyle",
            "rt.lineSetWidth": "rt.lineSetWidth",
            "rt.lineSetExtend": "rt.lineSetExtend",
            "rt.lineGetX1": "rt.lineGetX1",
            "rt.lineGetY1": "rt.lineGetY1",
            "rt.lineGetX2": "rt.lineGetX2",
            "rt.lineGetY2": "rt.lineGetY2",
            "rt.lineDelete": "rt.lineDelete",
            # Label drawing
            "rt.labelNew": "rt.labelNew",
            "rt.labelSetX": "rt.labelSetX",
            "rt.labelSetY": "rt.labelSetY",
            "rt.labelSetXy": "rt.labelSetXy",
            "rt.labelSetText": "rt.labelSetText",
            "rt.labelSetColor": "rt.labelSetColor",
            "rt.labelSetTextcolor": "rt.labelSetTextcolor",
            "rt.labelSetStyle": "rt.labelSetStyle",
            "rt.labelSetSize": "rt.labelSetSize",
            "rt.labelGetX": "rt.labelGetX",
            "rt.labelGetY": "rt.labelGetY",
            "rt.labelGetText": "rt.labelGetText",
            "rt.labelDelete": "rt.labelDelete",
            # Array
            "array.new": "array.new",
            "array.push": "array.push",
            "array.get": "array.get",
            "array.remove": "array.remove",
            "array.size": "array.size",
            "array.from": "array.from",
            "array.set": "array.set",
            "array.last": "array.last",
            "array.first": "array.first",
            "array.clear": "array.clear",
            "array.includes": "array.includes",
            "array.indexof": "array.indexof",
            "array.sort": "array.sort",
            "array.slice": "array.slice",
            "array.copy": "array.copy",
            "array.reverse": "array.reverse",
            "array.concat": "array.concat",
            "array.pop": "array.pop",
            "array.shift": "array.shift",
            "array.unshift": "array.unshift",
            "array.insert": "array.insert",
            "array.fill": "array.fill",
            "array.min": "array.min",
            "array.max": "array.max",
            "array.sum": "array.sum",
            "array.avg": "array.avg",
            # String
            "str.tostring": "strTostring",
            "str.contains": "str.contains",
            "str.length": "str.length",
            "str.replace_all": "str.replace_all",
            "str.lower": "str.lower",
            "str.upper": "str.upper",
            "str.startswith": "str.startswith",
            "str.endswith": "str.endswith",
            "str.substring": "str.substring",
            "str.tostring": "strTostring",
            # Input
            "rt.inputBool": "rt.inputBool",
            "rt.inputInt": "rt.inputInt",
            "rt.inputFloat": "rt.inputFloat",
            "rt.inputString": "rt.inputString",
            "rt.inputSource": "rt.inputSource",
            "rt.inputColor": "rt.inputColor",
            "rt.inputSession": "rt.inputSession",
            # Color
            "color.new": "color.new",
            "color.rgb": "color.rgb",
            # Math
            "pineMath.abs": "pineMath.abs",
            "pineMath.max": "pineMath.max",
            "pineMath.min": "pineMath.min",
            "pineMath.round": "pineMath.round",
            "pineMath.floor": "pineMath.floor",
            "pineMath.ceil": "pineMath.ceil",
            "pineMath.sqrt": "pineMath.sqrt",
            "pineMath.pow": "pineMath.pow",
            "pineMath.log": "pineMath.log",
            "pineMath.log10": "pineMath.log10",
            "pineMath.sign": "pineMath.sign",
            "pineMath.avg": "pineMath.avg",
            "pineMath.sum": "pineMath.sum",
            "pineMath.sin": "pineMath.sin",
            "pineMath.cos": "pineMath.cos",
            "pineMath.tan": "pineMath.tan",
            "pineMath.asin": "pineMath.asin",
            "pineMath.acos": "pineMath.acos",
            "pineMath.atan": "pineMath.atan",
            "pineMath.exp": "pineMath.exp",
            "pineMath.todegrees": "pineMath.todegrees",
            "pineMath.toradians": "pineMath.toradians",
            "pineMath.random": "pineMath.random",
        }
        return translations.get(func, func)

    # ─── Switch/If as expression ─────────────────────────────────────────

    def _gen_switch_expr(self, node: ast.SwitchStmt) -> str:
        if not node.cases:
            return "null"

        def case_expr(idx: int) -> str:
            if idx >= len(node.cases):
                return "null"
            cond, body = node.cases[idx]
            val = "null"
            if body:
                last = body[-1]
                if isinstance(last, ast.ExprStmt):
                    val = self._gen_expr(last.expr)
                elif isinstance(last, ast.Node):
                    val = self._gen_expr(last)
            if cond is None:
                return val
            rest = case_expr(idx + 1)
            if node.expr:
                cond_str = f"{self._gen_expr(node.expr)} === {self._gen_expr(cond)}"
            else:
                cond_str = self._gen_expr(cond)
            return f"({cond_str} ? {val} : {rest})"

        return case_expr(0)

    def _gen_if_expr(self, node: ast.IfStmt) -> str:
        cond = self._gen_expr(node.cond)
        then_val = "null"
        if node.body:
            last = node.body[-1]
            then_val = self._gen_expr(last.expr) if isinstance(last, ast.ExprStmt) else "null"
        else_val = "null"
        if node.else_body:
            last = node.else_body[-1]
            else_val = self._gen_expr(last.expr) if isinstance(last, ast.ExprStmt) else "null"
        return f"({cond} ? {then_val} : {else_val})"

    # ─── Utilities ───────────────────────────────────────────────────────

    def _ts_name(self, name: str) -> str:
        ts_reserved = {"type", "input", "format", "delete", "new", "class", "enum",
                        "import", "export", "default", "switch", "case", "var", "let", "const"}
        if name in ts_reserved:
            return f"_{name}"
        return name

    def _to_camel(self, snake: str) -> str:
        parts = snake.split("_")
        return parts[0] + "".join(p.capitalize() for p in parts[1:])

    def _pine_type_to_ts(self, pine_type: str | None) -> str:
        if not pine_type:
            return "any"
        mapping: dict[str, str] = {
            "int": "PineFloat",
            "float": "PineFloat",
            "bool": "boolean",
            "string": "string | null",
            "color": "string | null",
            "line": "number | null",
            "box": "number | null",
            "label": "number | null",
            "int[]": "number[]",
            "float[]": "number[]",
            "bool[]": "boolean[]",
            "line[]": "number[]",
            "box[]": "number[]",
        }
        return mapping.get(pine_type, "any")

    def _settings_to_ts(self, settings: dict[str, Any]) -> str:
        """Convert settings dict to TS object literal."""
        import json
        raw = json.dumps(settings, ensure_ascii=False)
        # JSON → TS: replace true/false/null already correct in JSON
        return raw

    def _collect_idents(self, node: ast.Node) -> set[str]:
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


def generate(prog: ast.Program, settings: dict | None = None) -> str:
    """Convenience function."""
    return TypeScriptGenerator().generate(prog, settings)

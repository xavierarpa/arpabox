"""Codegen MQ5 — genera código MQL5 a partir del AST de Pine Script.

Produce un archivo .mq5 (indicador) que replica la lógica del Pine Script
usando la API nativa de MQL5: ObjectCreate, buffers, etc.

Convenciones ArpaBox MQL5:
- Prefijo AB_ en funciones auxiliares
- MAGIC_NUMBER = 202604
- datetime para timestamps, MqlRates para velas
- PrintFormat() para logs
"""

from __future__ import annotations

from typing import Any

from tools.pine_lib import ast_nodes as ast


class CodegenMQ5Error(Exception):
    pass


class MQ5Generator:
    """Genera código MQL5 desde un AST de Pine Script."""

    def __init__(self) -> None:
        self.lines: list[str] = []
        self._indent: int = 0
        self._var_names: set[str] = set()        # Variables var (persistent / global state)
        self._toplevel_names: set[str] = set()   # Todas las vars top-level
        self._type_names: set[str] = set()        # UDTs → structs
        self._func_names: set[str] = set()        # Funciones definidas por el usuario
        self._inputs: list[ast.VarDecl] = []      # Declaraciones input.*
        self._input_method_calls: dict[str, ast.MethodCall] = {}  # name → MethodCall node
        self._indicator_name: str = "ArpaBox"
        self._has_ma500: bool = False
        self._buffer_count: int = 0
        self._plot_count: int = 0
        self._box_counter_var: str = "g_boxCount"
        self._line_counter_var: str = "g_lineCount"
        self._label_counter_var: str = "g_labelCount"

    # ─── Helpers ─────────────────────────────────────────────────────────
    def _emit(self, line: str = "") -> None:
        if not line:
            self.lines.append("")
            return
        prefix = "   " * self._indent  # 3-space MQL5 indent
        self.lines.append(prefix + line)

    def _emit_raw(self, line: str) -> None:
        """Emite sin indentación."""
        self.lines.append(line)

    def _block_open(self) -> None:
        self._emit("{")
        self._indent += 1

    def _block_close(self, semicolon: bool = False) -> None:
        self._indent -= 1
        self._emit("};" if semicolon else "}")

    # ─── Programa principal ──────────────────────────────────────────────
    def generate(self, prog: ast.Program, settings: dict[str, Any] | None = None) -> str:
        """Genera el archivo .mq5 completo desde el AST."""

        # Primera pasada: recoger metadata
        self._collect_metadata(prog)

        # Header
        self._emit_header()

        # Property directives
        self._emit_properties()

        # Inputs
        self._emit_inputs(prog)

        # Constants
        self._emit_constants()

        # Buffers
        self._emit_buffers()

        # Global state (var declarations)
        self._emit_global_state(prog)

        # Struct definitions (type → struct)
        for stmt in prog.statements:
            if isinstance(stmt, ast.TypeDecl):
                self._gen_struct(stmt)

        # Helper functions (pure)
        self._emit_helper_functions()

        # Drawing helpers
        self._emit_drawing_helpers()

        # User-defined functions
        for stmt in prog.statements:
            if isinstance(stmt, ast.FuncDef):
                self._gen_func_def(stmt)

        # OnInit
        self._emit_on_init()

        # OnDeinit
        self._emit_on_deinit()

        # OnCalculate
        self._emit_on_calculate(prog)

        return "\n".join(self.lines) + "\n"

    # ─── Metadata collection ─────────────────────────────────────────────
    def _collect_metadata(self, prog: ast.Program) -> None:
        """Primera pasada para recoger types, funcs, vars, inputs."""
        for stmt in prog.statements:
            if isinstance(stmt, ast.TypeDecl):
                self._type_names.add(stmt.name)
            elif isinstance(stmt, ast.FuncDef):
                self._func_names.add(stmt.name)
            elif isinstance(stmt, ast.VarDecl):
                if stmt.is_var:
                    self._var_names.add(stmt.name)
                self._toplevel_names.add(stmt.name)
                # Detectar inputs
                if stmt.value and self._is_input_call(stmt.value):
                    self._inputs.append(stmt)
                    if isinstance(stmt.value, ast.MethodCall):
                        self._input_method_calls[stmt.name] = stmt.value
            elif isinstance(stmt, ast.Assignment) and isinstance(stmt.target, ast.Identifier):
                self._toplevel_names.add(stmt.target.name)
            elif isinstance(stmt, ast.IndicatorDecl):
                self._extract_indicator_name(stmt)

            # Detectar MA500 plot
            if isinstance(stmt, ast.PlotCall):
                title = self._extract_plot_title(stmt)
                if title and "ma" in title.lower():
                    self._has_ma500 = True

    def _is_input_call(self, node: ast.Node) -> bool:
        """Detecta input.int(), input.float(), etc."""
        if isinstance(node, ast.MethodCall):
            if isinstance(node.obj, ast.Identifier) and node.obj.name == "input":
                return True
            if isinstance(node.obj, ast.DotAccess):
                obj_str = self._expr_to_str(node.obj.obj) if hasattr(node.obj, 'obj') else ""
                return obj_str == "input"
        if isinstance(node, ast.FuncCall):
            func_str = self._expr_to_str(node.func)
            return func_str.startswith("input.")
        return False

    def _extract_indicator_name(self, node: ast.IndicatorDecl) -> None:
        if node.args and isinstance(node.args[0], ast.StringLit):
            self._indicator_name = node.args[0].value
        elif "title" in node.kwargs and isinstance(node.kwargs["title"], ast.StringLit):
            self._indicator_name = node.kwargs["title"].value

    def _extract_plot_title(self, node: ast.PlotCall) -> str | None:
        if "title" in node.kwargs and isinstance(node.kwargs["title"], ast.StringLit):
            return node.kwargs["title"].value
        if len(node.args) >= 2 and isinstance(node.args[1], ast.StringLit):
            return node.args[1].value
        return None

    # ─── Header ──────────────────────────────────────────────────────────
    def _emit_header(self) -> None:
        self._emit_raw("//+------------------------------------------------------------------+")
        self._emit_raw(f"//| {self._indicator_name}")
        self._emit_raw("//| Auto-generated by pine2mq5 from Pine Script v5")
        self._emit_raw("//| ArpaBox — https://github.com/xarpa")
        self._emit_raw("//+------------------------------------------------------------------+")
        self._emit_raw(f'#property copyright "ArpaBox"')
        self._emit_raw(f'#property link      ""')
        self._emit_raw(f'#property version   "1.00"')
        self._emit()

    # ─── Properties ──────────────────────────────────────────────────────
    def _emit_properties(self) -> None:
        self._emit_raw("#property indicator_chart_window")
        # Calculamos buffers necesarios (mínimo 1 para MA500 si existe)
        buf_count = 2 if self._has_ma500 else 0
        plot_count = 1 if self._has_ma500 else 0
        self._buffer_count = buf_count
        self._plot_count = plot_count
        self._emit_raw(f"#property indicator_buffers {buf_count}")
        self._emit_raw(f"#property indicator_plots   {plot_count}")
        if self._has_ma500:
            self._emit()
            self._emit_raw('#property indicator_label1  "MA500"')
            self._emit_raw("#property indicator_type1   DRAW_LINE")
            self._emit_raw("#property indicator_color1  clrWhite")
            self._emit_raw("#property indicator_style1  STYLE_SOLID")
            self._emit_raw("#property indicator_width1  2")
        self._emit()

    # ─── Inputs ──────────────────────────────────────────────────────────
    def _emit_inputs(self, prog: ast.Program) -> None:
        self._emit("// " + "=" * 70)
        self._emit("// INPUTS")
        self._emit("// " + "=" * 70)
        self._emit()

        current_group = ""
        for stmt in prog.statements:
            if not isinstance(stmt, ast.VarDecl):
                continue
            if not stmt.value or not self._is_input_call(stmt.value):
                continue

            mc = self._input_method_calls.get(stmt.name)
            if not mc:
                continue

            # Extraer grupo
            group = self._extract_kwarg_str(mc, "group")
            if group and group != current_group:
                current_group = group
                self._emit()
                self._emit(f'input group "{group}"')

            # Tipo MQL5
            mq5_type = self._input_type_to_mql5(mc.method)
            # Nombre MQL5 — convertir i_bxEnabled → InpBxEnabled estilo
            mq5_name = self._pine_input_name_to_mql5(stmt.name)
            # Valor por defecto
            default_val = self._gen_input_default(mc)
            # Tooltip/comment
            title = self._extract_first_arg_str(mc) or stmt.name
            comment = title

            self._emit(f"input {mq5_type} {mq5_name:20s} = {default_val:15s}  // {comment}")

        self._emit()

    def _input_type_to_mql5(self, method: str) -> str:
        mapping = {
            "bool": "bool  ",
            "int": "int   ",
            "float": "double",
            "string": "string",
            "color": "color ",
            "source": "int   ",
            "session": "string",
        }
        return mapping.get(method, "double")

    def _pine_input_name_to_mql5(self, name: str) -> str:
        """Convierte i_bxEnabled → InpBxEnabled."""
        if name.startswith("i_"):
            rest = name[2:]
            return "Inp" + rest[0].upper() + rest[1:]
        return "Inp_" + name

    def _gen_input_default(self, mc: ast.MethodCall) -> str:
        """Genera el valor por defecto de un input."""
        if mc.args:
            return self._gen_expr(mc.args[0])
        if "defval" in mc.kwargs:
            return self._gen_expr(mc.kwargs["defval"])
        return "0"

    def _extract_kwarg_str(self, mc: ast.MethodCall, key: str) -> str | None:
        node = mc.kwargs.get(key)
        if isinstance(node, ast.StringLit):
            return node.value
        if isinstance(node, ast.Identifier):
            return node.name
        return None

    def _extract_first_arg_str(self, mc: ast.MethodCall) -> str | None:
        """Extrae el segundo arg posicional (título) de input.*()."""
        if len(mc.args) >= 2 and isinstance(mc.args[1], ast.StringLit):
            return mc.args[1].value
        if "title" in mc.kwargs and isinstance(mc.kwargs["title"], ast.StringLit):
            return mc.kwargs["title"].value
        return None

    # ─── Constants ───────────────────────────────────────────────────────
    def _emit_constants(self) -> None:
        self._emit("// " + "=" * 70)
        self._emit("// CONSTANTS")
        self._emit("// " + "=" * 70)
        self._emit_raw("#define PHASE_NONE      0")
        self._emit_raw("#define PHASE_BUILDING  1")
        self._emit_raw("#define PHASE_CONFIRMED 2")
        self._emit_raw("#define DIR_UP          1")
        self._emit_raw("#define DIR_DOWN       -1")
        self._emit()

    # ─── Buffers ─────────────────────────────────────────────────────────
    def _emit_buffers(self) -> None:
        if not self._has_ma500:
            return
        self._emit("// " + "=" * 70)
        self._emit("// BUFFERS")
        self._emit("// " + "=" * 70)
        self._emit("double MA500Buffer[];")
        self._emit("double MA500Aux[];")
        self._emit()

    # ─── Global state ────────────────────────────────────────────────────
    def _emit_global_state(self, prog: ast.Program) -> None:
        self._emit("// " + "=" * 70)
        self._emit("// GLOBAL STATE")
        self._emit("// " + "=" * 70)

        # Counters para objetos gráficos
        self._emit(f"int    {self._box_counter_var}   = 0;")
        self._emit(f"int    {self._line_counter_var}  = 0;")
        self._emit(f"int    {self._label_counter_var} = 0;")
        self._emit()

        for stmt in prog.statements:
            if isinstance(stmt, ast.VarDecl) and stmt.is_var:
                if stmt.name in self._type_names:
                    continue
                # No emitir inputs como globals
                if self._is_input_call(stmt.value) if stmt.value else False:
                    continue
                mq5_type = self._infer_mql5_type(stmt)
                mq5_name = self._mql5_name(stmt.name)
                default = self._gen_var_default(stmt)
                self._emit(f"{mq5_type:7s} {mq5_name:20s} = {default};")

        self._emit()

    # ─── Structs (type → struct) ─────────────────────────────────────────
    def _gen_struct(self, node: ast.TypeDecl) -> None:
        self._emit(f"struct {node.name}")
        self._block_open()
        for f in node.fields:
            mq5_type = self._pine_type_to_mql5(f.type_hint)
            default = self._gen_expr(f.value) if f.value else self._mql5_default_for_type(mq5_type)
            self._emit(f"{mq5_type:7s} {f.name:20s};  // default: {default}")
        self._block_close(semicolon=True)
        self._emit()

    # ─── Helper functions ────────────────────────────────────────────────
    def _emit_helper_functions(self) -> None:
        self._emit("// " + "=" * 70)
        self._emit("// PURE FUNCTIONS")
        self._emit("// " + "=" * 70)
        self._emit()

        # AB_IsSwingHigh / AB_IsSwingLow
        self._emit_raw("""bool AB_IsSwingHigh(const double &high[], int idx, int lb, int total)
{
   if(idx - lb < 0 || idx + lb >= total) return false;
   double pivot = high[idx];
   for(int j = idx - lb; j <= idx + lb; j++)
   {
      if(j == idx) continue;
      if(high[j] > pivot) return false;
   }
   return true;
}""")
        self._emit()

        self._emit_raw("""bool AB_IsSwingLow(const double &low[], int idx, int lb, int total)
{
   if(idx - lb < 0 || idx + lb >= total) return false;
   double pivot = low[idx];
   for(int j = idx - lb; j <= idx + lb; j++)
   {
      if(j == idx) continue;
      if(low[j] < pivot) return false;
   }
   return true;
}""")
        self._emit()

        # AB_CalcConfirmLevel
        self._emit_raw("""double AB_CalcConfirmLevel(double bTop, double bBottom, int dir, double ratio)
{
   double h = bTop - bBottom;
   if(dir == DIR_UP)
      return bTop - h * ratio;
   else
      return bBottom + h * ratio;
}""")
        self._emit()

        # ApplyAlpha
        self._emit_raw("""color AB_ApplyAlpha(color clr, int alpha)
{
   int r = (int)((clr & 0xFF)        * (255 - alpha) / 255);
   int g = (int)(((clr >> 8) & 0xFF)  * (255 - alpha) / 255);
   int b = (int)(((clr >> 16) & 0xFF) * (255 - alpha) / 255);
   return (color)((b << 16) | (g << 8) | r);
}""")
        self._emit()

        # nz equivalente
        self._emit_raw("""double AB_nz(double val, double fallback = 0.0)
{
   return (val == EMPTY_VALUE || val == DBL_MAX) ? fallback : val;
}""")
        self._emit()

    # ─── Drawing helpers ─────────────────────────────────────────────────
    def _emit_drawing_helpers(self) -> None:
        self._emit("// " + "=" * 70)
        self._emit("// DRAWING HELPERS")
        self._emit("// " + "=" * 70)
        self._emit()

        self._emit_raw("""void AB_CreateBox(string name, datetime t1, double price1,
                   datetime t2, double price2,
                   color bgCol, color brdCol, int width = 1)
{
   if(ObjectFind(0, name) < 0)
   {
      ObjectCreate(0, name, OBJ_RECTANGLE, 0, t1, price1, t2, price2);
      ObjectSetInteger(0, name, OBJPROP_FILL, true);
      ObjectSetInteger(0, name, OBJPROP_BACK, true);
      ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
      ObjectSetInteger(0, name, OBJPROP_STYLE, STYLE_SOLID);
      ObjectSetInteger(0, name, OBJPROP_WIDTH, width);
      ObjectSetInteger(0, name, OBJPROP_COLOR, brdCol);
      ObjectSetInteger(0, name, OBJPROP_BGCOLOR, bgCol);
      return;
   }
   ObjectSetInteger(0, name, OBJPROP_TIME, 0, t1);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 0, price1);
   ObjectSetInteger(0, name, OBJPROP_TIME, 1, t2);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 1, price2);
   ObjectSetInteger(0, name, OBJPROP_COLOR, brdCol);
   ObjectSetInteger(0, name, OBJPROP_BGCOLOR, bgCol);
}""")
        self._emit()

        self._emit_raw("""void AB_CreateLine(string name, datetime t1, double price1,
                    datetime t2, double price2,
                    color clr, ENUM_LINE_STYLE style = STYLE_DASH, int width = 1)
{
   if(ObjectFind(0, name) < 0)
   {
      ObjectCreate(0, name, OBJ_TREND, 0, t1, price1, t2, price2);
      ObjectSetInteger(0, name, OBJPROP_RAY_RIGHT, false);
      ObjectSetInteger(0, name, OBJPROP_RAY_LEFT, false);
      ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
      ObjectSetInteger(0, name, OBJPROP_BACK, true);
   }
   ObjectSetInteger(0, name, OBJPROP_TIME, 0, t1);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 0, price1);
   ObjectSetInteger(0, name, OBJPROP_TIME, 1, t2);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 1, price2);
   ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
   ObjectSetInteger(0, name, OBJPROP_STYLE, style);
   ObjectSetInteger(0, name, OBJPROP_WIDTH, width);
}""")
        self._emit()

        self._emit_raw("""void AB_CreateLabel(string name, datetime t, double price, string text,
                     color clr, ENUM_ANCHOR_POINT anchor = ANCHOR_LOWER)
{
   if(ObjectFind(0, name) >= 0) ObjectDelete(0, name);
   ObjectCreate(0, name, OBJ_TEXT, 0, t, price);
   ObjectSetString(0, name, OBJPROP_TEXT, text);
   ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
   ObjectSetInteger(0, name, OBJPROP_FONTSIZE, 7);
   ObjectSetInteger(0, name, OBJPROP_ANCHOR, anchor);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
}""")
        self._emit()

        self._emit_raw("""void AB_DeleteObject(string name)
{
   if(ObjectFind(0, name) >= 0)
      ObjectDelete(0, name);
}""")
        self._emit()

    # ─── User-defined functions ──────────────────────────────────────────
    def _gen_func_def(self, node: ast.FuncDef) -> None:
        # Inferir tipo de retorno — por ahora void o double si tiene return
        ret_type = self._infer_func_return_type(node)
        params_str = self._gen_func_params(node.params)
        self._emit(f"{ret_type} {node.name}({params_str})")
        self._block_open()

        for s in node.body:
            self._gen_stmt(s)

        # Si la última línea es una expresión, convertirla a return
        if node.body and isinstance(node.body[-1], ast.ExprStmt):
            last = self.lines.pop()
            self._emit(f"return {last.strip().rstrip(';')};")

        self._block_close()
        self._emit()

    def _gen_func_params(self, params: list[tuple[str, str | None]]) -> str:
        parts = []
        for name, type_hint in params:
            mq5_type = self._pine_type_to_mql5(type_hint) if type_hint else "double"
            parts.append(f"{mq5_type} {self._mql5_name(name)}")
        return ", ".join(parts)

    def _infer_func_return_type(self, node: ast.FuncDef) -> str:
        """Heurística simple: si el body termina en ExprStmt o tiene return, es double."""
        if node.body and isinstance(node.body[-1], ast.ExprStmt):
            return "double"
        for stmt in node.body:
            if isinstance(stmt, ast.ExprStmt):
                continue
            # Buscar returns en if blocks, etc. — simplificado
        return "void"

    # ─── OnInit ──────────────────────────────────────────────────────────
    def _emit_on_init(self) -> None:
        self._emit("// " + "=" * 70)
        self._emit("// INITIALIZATION")
        self._emit("// " + "=" * 70)
        self._emit("int OnInit()")
        self._block_open()

        if self._has_ma500:
            self._emit("SetIndexBuffer(0, MA500Buffer, INDICATOR_DATA);")
            self._emit("SetIndexBuffer(1, MA500Aux,    INDICATOR_CALCULATIONS);")
            self._emit()
            self._emit('PlotIndexSetString(0, PLOT_LABEL, "MA500");')
            self._emit("PlotIndexSetInteger(0, PLOT_DRAW_BEGIN, 500);")
            self._emit()

        self._emit(f'IndicatorSetString(INDICATOR_SHORTNAME, "{self._indicator_name}");')
        self._emit("IndicatorSetInteger(INDICATOR_DIGITS, _Digits);")
        self._emit()
        self._emit("return(INIT_SUCCEEDED);")

        self._block_close()
        self._emit()

    # ─── OnDeinit ────────────────────────────────────────────────────────
    def _emit_on_deinit(self) -> None:
        self._emit("//+------------------------------------------------------------------+")
        self._emit("void OnDeinit(const int reason)")
        self._block_open()
        self._emit('ObjectsDeleteAll(0, "AB_");')
        self._block_close()
        self._emit()

    # ─── OnCalculate ─────────────────────────────────────────────────────
    def _emit_on_calculate(self, prog: ast.Program) -> None:
        self._emit("// " + "=" * 70)
        self._emit("// MAIN CALCULATION")
        self._emit("// " + "=" * 70)
        self._emit_raw("""int OnCalculate(const int rates_total,
                const int prev_calculated,
                const datetime &time[],
                const double &open[],
                const double &high[],
                const double &low[],
                const double &close[],
                const long &tick_volume[],
                const long &volume[],
                const int &spread[])""")
        self._block_open()

        # Límite de barras
        self._emit("if(rates_total < 2) return(0);")
        self._emit()
        self._emit("int limit = (prev_calculated == 0) ? 0 : prev_calculated - 1;")
        self._emit()

        # MA500
        if self._has_ma500:
            self._emit("// ── MA 500 ─────────────────────────────────────")
            self._emit("for(int i = limit; i < rates_total; i++)")
            self._block_open()
            self._emit("if(i >= 499)")
            self._block_open()
            self._emit("double sum = 0;")
            self._emit("for(int j = i - 499; j <= i; j++) sum += close[j];")
            self._emit("MA500Buffer[i] = sum / 500.0;")
            self._block_close()
            self._emit("else")
            self._block_open()
            self._emit("MA500Buffer[i] = EMPTY_VALUE;")
            self._block_close()
            self._block_close()
            self._emit()

        # Main loop — traducir la lógica del indicador
        self._emit("// ── Main bar loop ──────────────────────────────")
        self._emit("for(int i = limit; i < rates_total; i++)")
        self._block_open()

        # Generar el cuerpo: todo lo que no es type, funcdef, indicator, input, plot
        for stmt in prog.statements:
            if isinstance(stmt, (ast.TypeDecl, ast.FuncDef, ast.IndicatorDecl)):
                continue
            if isinstance(stmt, ast.PlotCall):
                continue  # Plots se manejan vía buffers
            if isinstance(stmt, ast.PlotShapeCall):
                continue
            if isinstance(stmt, ast.VarDecl):
                if self._is_input_call(stmt.value) if stmt.value else False:
                    continue
                if stmt.is_var:
                    continue  # Ya declaradas como globals
                # Constantes de grupo (strings) — emitir como comentario
                if self._is_string_constant(stmt):
                    continue
                # Declaración local
                self._gen_stmt(stmt)
            elif isinstance(stmt, ast.Assignment):
                self._gen_stmt(stmt)
            elif isinstance(stmt, (ast.IfStmt, ast.ForStmt, ast.WhileStmt, ast.SwitchStmt)):
                self._gen_stmt(stmt)
            elif isinstance(stmt, ast.ExprStmt):
                self._gen_stmt(stmt)

        self._block_close()  # for loop
        self._emit()
        self._emit("return(rates_total);")

        self._block_close()  # OnCalculate
        self._emit()

    # ─── Statement generation ────────────────────────────────────────────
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
            expr = self._gen_expr(node.expr)
            self._emit(f"{expr};")
        elif isinstance(node, ast.TupleUnpack):
            self._gen_tuple_unpack(node)

    def _gen_var_decl(self, node: ast.VarDecl) -> None:
        mq5_type = self._infer_mql5_type(node)
        name = self._mql5_name(node.name)
        if node.value:
            val = self._gen_expr(node.value)
            self._emit(f"{mq5_type} {name} = {val};")
        else:
            default = self._mql5_default_for_type(mq5_type)
            self._emit(f"{mq5_type} {name} = {default};")

    def _gen_assignment(self, node: ast.Assignment) -> None:
        target = self._gen_expr(node.target)
        value = self._gen_expr(node.value)
        op = "=" if node.op == ":=" else node.op
        self._emit(f"{target} {op} {value};")

    def _gen_if(self, node: ast.IfStmt) -> None:
        cond = self._gen_expr(node.cond)
        self._emit(f"if({cond})")
        self._block_open()
        if node.body:
            for s in node.body:
                self._gen_stmt(s)
        self._block_close()

        for ei_cond, ei_body in node.elseif_clauses:
            self._emit(f"else if({self._gen_expr(ei_cond)})")
            self._block_open()
            if ei_body:
                for s in ei_body:
                    self._gen_stmt(s)
            self._block_close()

        if node.else_body:
            self._emit("else")
            self._block_open()
            for s in node.else_body:
                self._gen_stmt(s)
            self._block_close()

    def _gen_for(self, node: ast.ForStmt) -> None:
        var = self._mql5_name(node.var)
        start = self._gen_expr(node.start)
        end = self._gen_expr(node.end)
        step = self._gen_expr(node.step) if node.step else "1"
        self._emit(f"for(int {var} = {start}; {var} <= {end}; {var} += {step})")
        self._block_open()
        for s in node.body:
            self._gen_stmt(s)
        self._block_close()

    def _gen_while(self, node: ast.WhileStmt) -> None:
        cond = self._gen_expr(node.cond)
        self._emit(f"while({cond})")
        self._block_open()
        for s in node.body:
            self._gen_stmt(s)
        self._block_close()

    def _gen_switch(self, node: ast.SwitchStmt) -> None:
        # MQL5 switch solo soporta int/long, así que usamos if/elif chain
        if node.expr:
            tmp = "_sw_val"
            self._emit(f"auto {tmp} = {self._gen_expr(node.expr)};")
            first = True
            for cond, body in node.cases:
                if cond is None:
                    self._emit("else")
                elif first:
                    self._emit(f"if({tmp} == {self._gen_expr(cond)})")
                    first = False
                else:
                    self._emit(f"else if({tmp} == {self._gen_expr(cond)})")
                self._block_open()
                for s in body:
                    self._gen_stmt(s)
                self._block_close()
        else:
            first = True
            for cond, body in node.cases:
                if cond is None:
                    self._emit("else")
                elif first:
                    self._emit(f"if({self._gen_expr(cond)})")
                    first = False
                else:
                    self._emit(f"else if({self._gen_expr(cond)})")
                self._block_open()
                for s in body:
                    self._gen_stmt(s)
                self._block_close()

    def _gen_tuple_unpack(self, node: ast.TupleUnpack) -> None:
        # MQL5 no tiene tuple unpack — emitir variables individuales con comentario
        val = self._gen_expr(node.value)
        self._emit(f"// TODO: tuple unpack — {', '.join(node.names)} = {val}")
        for i, name in enumerate(node.names):
            mq5_name = self._mql5_name(name)
            self._emit(f"// double {mq5_name} = ???;  // element [{i}]")

    # ─── Expression generation ───────────────────────────────────────────
    def _gen_expr(self, node: ast.Node) -> str:
        if isinstance(node, ast.NumberLit):
            if node.is_int:
                return str(int(node.value))
            return str(node.value)

        if isinstance(node, ast.StringLit):
            return f'"{node.value}"'

        if isinstance(node, ast.BoolLit):
            return "true" if node.value else "false"

        if isinstance(node, ast.NaLit):
            return "EMPTY_VALUE"

        if isinstance(node, ast.ArrayLit):
            # MQL5 no tiene array literals — emitir como comentario
            elements = ", ".join(self._gen_expr(e) for e in node.elements)
            return f"/* [{elements}] */"

        if isinstance(node, ast.Identifier):
            return self._mql5_name(node.name)

        if isinstance(node, ast.DotAccess):
            return self._translate_dot_access(node)

        if isinstance(node, ast.IndexAccess):
            obj = self._gen_expr(node.obj)
            idx = self._gen_expr(node.index)
            # Pine series[n] = n barras atrás → array[i - n] en MQL5
            return f"{obj}[i - ({idx})]"

        if isinstance(node, ast.FuncCall):
            return self._gen_func_call(node)

        if isinstance(node, ast.MethodCall):
            return self._gen_method_call(node)

        if isinstance(node, ast.UnaryOp):
            operand = self._gen_expr(node.operand)
            if node.op == "not":
                return f"!{operand}"
            return f"({node.op}{operand})"

        if isinstance(node, ast.BinOp):
            left = self._gen_expr(node.left)
            right = self._gen_expr(node.right)
            op = node.op
            if op == "and":
                op = "&&"
            elif op == "or":
                op = "||"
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

        return f"/* UNKNOWN: {type(node).__name__} */"

    # ─── Dot access translation ──────────────────────────────────────────
    def _translate_dot_access(self, node: ast.DotAccess) -> str:
        obj = self._expr_to_str(node.obj)
        member = node.member

        # color.new → AB_ApplyAlpha (transparencia)
        # color.purple → clrPurple, etc.
        if obj == "color":
            color_map = {
                "purple": "C'128,0,128'",
                "blue": "clrBlue",
                "gray": "clrGray",
                "red": "clrRed",
                "green": "clrGreen",
                "yellow": "clrYellow",
                "white": "clrWhite",
                "black": "clrBlack",
                "orange": "clrOrange",
                "aqua": "clrAqua",
                "lime": "clrLime",
                "silver": "clrSilver",
                "teal": "clrTeal",
                "navy": "clrNavy",
                "maroon": "clrMaroon",
                "fuchsia": "clrMagenta",
            }
            if member in color_map:
                return color_map[member]
            if member == "new":
                return "AB_ApplyAlpha"
            return f"clr{member.capitalize()}"

        # line.style_dashed → STYLE_DASH
        if obj == "line":
            style_map = {
                "style_solid": "STYLE_SOLID",
                "style_dashed": "STYLE_DASH",
                "style_dotted": "STYLE_DOT",
            }
            if member in style_map:
                return style_map[member]

        # label.style_label_up → ...
        if obj == "label":
            return f"/* label.{member} */"

        # barstate.*
        if obj == "barstate":
            barstate_map = {
                "islast": "(i == rates_total - 1)",
                "isfirst": "(i == 0)",
                "isconfirmed": "true",
                "isnew": "(i > prev_calculated - 1)",
                "isrealtime": "false",
            }
            return barstate_map.get(member, f"/* barstate.{member} */")

        # math.*
        if obj == "math":
            math_map = {
                "abs": "MathAbs",
                "max": "MathMax",
                "min": "MathMin",
                "round": "MathRound",
                "floor": "MathFloor",
                "ceil": "MathCeil",
                "sqrt": "MathSqrt",
                "pow": "MathPow",
                "log": "MathLog",
                "log10": "MathLog10",
            }
            return math_map.get(member, f"Math{member.capitalize()}")

        # strategy.* — no aplicable a indicadores
        if obj == "strategy":
            return f"/* strategy.{member} */"

        # UDT field access
        return f"{self._mql5_name(obj)}.{member}"

    # ─── Function call translation ───────────────────────────────────────
    def _gen_func_call(self, node: ast.FuncCall) -> str:
        func_str = self._expr_to_str(node.func)
        args = [self._gen_expr(a) for a in node.args]
        kwargs = {k: self._gen_expr(v) for k, v in node.kwargs.items()}

        # ta.sma → manual sum / iMA
        if func_str == "ta.sma":
            src = args[0] if args else "close[i]"
            length = args[1] if len(args) > 1 else "14"
            return f"/* ta.sma({src}, {length}) — implementar con iMA o bucle */"

        if func_str == "ta.pivothigh":
            return f'AB_IsSwingHigh(high, i, {args[1] if len(args) > 1 else "1"}, rates_total)'

        if func_str == "ta.pivotlow":
            return f'AB_IsSwingLow(low, i, {args[1] if len(args) > 1 else "1"}, rates_total)'

        if func_str == "ta.change":
            src = args[0] if args else "close[i]"
            return f"({src} - {src.replace('[i]', '[i-1]')})"

        # nz
        if func_str == "nz":
            val = args[0] if args else "0"
            fallback = args[1] if len(args) > 1 else "0.0"
            return f"AB_nz({val}, {fallback})"

        # na — check si es na
        if func_str == "na":
            val = args[0] if args else "0"
            return f"({val} == EMPTY_VALUE)"

        # math functions
        if func_str.startswith("math."):
            fname = func_str.split(".")[-1]
            mq5_func = f"Math{fname.capitalize()}"
            return f'{mq5_func}({", ".join(args)})'

        # color.new(base, transparency)
        if func_str == "color.new":
            base = args[0] if args else "clrWhite"
            alpha = args[1] if len(args) > 1 else "0"
            return f"AB_ApplyAlpha({base}, {alpha})"

        # box.new → AB_CreateBox
        if func_str in ("box.new", "box_mod.new"):
            return self._gen_box_new(args, kwargs)

        # box.set_right, box.set_top, etc.
        if func_str.startswith("box.set_") or func_str.startswith("box_mod.set_"):
            prop = func_str.split("set_")[-1]
            return self._gen_box_set(args, kwargs, prop)

        # box.delete
        if func_str in ("box.delete", "box_mod.delete"):
            return f'AB_DeleteObject({args[0] if args else ""})'

        # line.new → AB_CreateLine
        if func_str in ("line.new", "line_mod.new"):
            return self._gen_line_new(args, kwargs)

        # line.set_* 
        if func_str.startswith("line.set_") or func_str.startswith("line_mod.set_"):
            prop = func_str.split("set_")[-1]
            return self._gen_line_set(args, kwargs, prop)

        # line.delete
        if func_str in ("line.delete", "line_mod.delete"):
            return f'AB_DeleteObject({args[0] if args else ""})'

        # label.new → AB_CreateLabel
        if func_str in ("label.new", "label_mod.new"):
            return self._gen_label_new(args, kwargs)

        # label.delete
        if func_str in ("label.delete", "label_mod.delete"):
            return f'AB_DeleteObject({args[0] if args else ""})'

        # array operations → MQL5 arrays
        if func_str.startswith("array.") or func_str.startswith("array_mod."):
            return self._gen_array_call(func_str, args, kwargs)

        # str.tostring
        if func_str in ("str.tostring", "str_mod.tostring"):
            return f'(string)({args[0] if args else "0"})'

        # User-defined function
        base_name = func_str.split(".")[-1]
        if base_name in self._func_names:
            return f'{base_name}({", ".join(args)})'

        # Fallback
        all_args = ", ".join(args)
        return f"/* {func_str}({all_args}) */"

    def _gen_method_call(self, node: ast.MethodCall) -> str:
        obj = self._gen_expr(node.obj)
        args = [self._gen_expr(a) for a in node.args]
        kwargs = {k: self._gen_expr(v) for k, v in node.kwargs.items()}

        # input.* — ya se maneja en inputs, skip
        if self._is_input_method(node):
            return f"/* input.{node.method}() — see inputs section */"

        # UDT.new() → struct init
        obj_str = self._expr_to_str(node.obj)
        if node.method == "new" and obj_str in self._type_names:
            # Struct initialization
            all_args = ", ".join(args)
            return f"/* {obj_str}::new({all_args}) */"

        # box/line/label methods
        if node.method in ("new", "delete", "set_right", "set_top", "set_bottom",
                           "set_left", "set_bgcolor", "set_border_color",
                           "set_xy1", "set_xy2", "set_x2", "set_color", "set_style"):
            func_str = f"{obj_str}.{node.method}"
            return self._gen_func_call(ast.FuncCall(
                func=ast.Identifier(name=func_str),
                args=node.args,
                kwargs=node.kwargs,
            ))

        # array methods
        if node.method in ("push", "get", "set", "remove", "size", "clear"):
            return self._gen_array_method(obj, node.method, args)

        return f"{obj}.{node.method}({', '.join(args)})"

    def _is_input_method(self, node: ast.MethodCall) -> bool:
        obj_str = self._expr_to_str(node.obj)
        return obj_str == "input" and node.method in (
            "bool", "int", "float", "string", "color", "source", "session"
        )

    # ─── Box/Line/Label helpers ──────────────────────────────────────────
    def _gen_box_new(self, args: list[str], kwargs: dict[str, str]) -> str:
        """Genera AB_CreateBox con nombre auto-generado."""
        # box.new(left, top, right, bottom, border_color, bgcolor, ...)
        left = kwargs.get("left", args[0] if args else "time[i]")
        top = kwargs.get("top", args[1] if len(args) > 1 else "0")
        right = kwargs.get("right", args[2] if len(args) > 2 else "time[i]")
        bottom = kwargs.get("bottom", args[3] if len(args) > 3 else "0")
        border_color = kwargs.get("border_color", args[4] if len(args) > 4 else "clrGray")
        bgcolor = kwargs.get("bgcolor", args[5] if len(args) > 5 else "clrGray")
        return (
            f'AB_CreateBox(StringFormat("AB_box_%d", {self._box_counter_var}++), '
            f"{left}, {top}, {right}, {bottom}, {bgcolor}, {border_color})"
        )

    def _gen_box_set(self, args: list[str], kwargs: dict[str, str], prop: str) -> str:
        obj_name = args[0] if args else '""'
        val = args[1] if len(args) > 1 else "0"
        prop_map = {
            "right": "OBJPROP_TIME",
            "top": "OBJPROP_PRICE",
            "bottom": "OBJPROP_PRICE",
            "left": "OBJPROP_TIME",
            "bgcolor": "OBJPROP_BGCOLOR",
            "border_color": "OBJPROP_COLOR",
        }
        mq5_prop = prop_map.get(prop, f"/* {prop} */")
        if prop in ("right", "left"):
            return f"ObjectSetInteger(0, {obj_name}, {mq5_prop}, 1, {val})"
        if prop in ("top", "bottom"):
            idx = "0" if prop == "top" else "1"
            return f"ObjectSetDouble(0, {obj_name}, {mq5_prop}, {idx}, {val})"
        return f"ObjectSetInteger(0, {obj_name}, {mq5_prop}, {val})"

    def _gen_line_new(self, args: list[str], kwargs: dict[str, str]) -> str:
        x1 = kwargs.get("x1", args[0] if args else "time[i]")
        y1 = kwargs.get("y1", args[1] if len(args) > 1 else "0")
        x2 = kwargs.get("x2", args[2] if len(args) > 2 else "time[i]")
        y2 = kwargs.get("y2", args[3] if len(args) > 3 else "0")
        clr = kwargs.get("color", args[4] if len(args) > 4 else "clrGray")
        style = kwargs.get("style", args[5] if len(args) > 5 else "STYLE_DASH")
        width = kwargs.get("width", args[6] if len(args) > 6 else "1")
        return (
            f'AB_CreateLine(StringFormat("AB_line_%d", {self._line_counter_var}++), '
            f"{x1}, {y1}, {x2}, {y2}, {clr}, {style}, {width})"
        )

    def _gen_line_set(self, args: list[str], kwargs: dict[str, str], prop: str) -> str:
        obj_name = args[0] if args else '""'
        if prop == "xy1":
            x = args[1] if len(args) > 1 else "time[i]"
            y = args[2] if len(args) > 2 else "0"
            return (f"ObjectSetInteger(0, {obj_name}, OBJPROP_TIME, 0, {x}); "
                    f"ObjectSetDouble(0, {obj_name}, OBJPROP_PRICE, 0, {y})")
        if prop == "xy2":
            x = args[1] if len(args) > 1 else "time[i]"
            y = args[2] if len(args) > 2 else "0"
            return (f"ObjectSetInteger(0, {obj_name}, OBJPROP_TIME, 1, {x}); "
                    f"ObjectSetDouble(0, {obj_name}, OBJPROP_PRICE, 1, {y})")
        if prop == "x2":
            val = args[1] if len(args) > 1 else "time[i]"
            return f"ObjectSetInteger(0, {obj_name}, OBJPROP_TIME, 1, {val})"
        if prop == "color":
            val = args[1] if len(args) > 1 else "clrGray"
            return f"ObjectSetInteger(0, {obj_name}, OBJPROP_COLOR, {val})"
        if prop == "style":
            val = args[1] if len(args) > 1 else "STYLE_DASH"
            return f"ObjectSetInteger(0, {obj_name}, OBJPROP_STYLE, {val})"
        return f"/* line.set_{prop} */"

    def _gen_label_new(self, args: list[str], kwargs: dict[str, str]) -> str:
        x = kwargs.get("x", args[0] if args else "time[i]")
        y = kwargs.get("y", args[1] if len(args) > 1 else "0")
        text = kwargs.get("text", args[2] if len(args) > 2 else '""')
        clr = kwargs.get("color", kwargs.get("textcolor", "clrWhite"))
        return (
            f'AB_CreateLabel(StringFormat("AB_lbl_%d", {self._label_counter_var}++), '
            f"{x}, {y}, {text}, {clr})"
        )

    # ─── Array helpers ───────────────────────────────────────────────────
    def _gen_array_call(self, func_str: str, args: list[str], kwargs: dict[str, str]) -> str:
        method = func_str.split(".")[-1]
        if method.startswith("new_"):
            return f"/* {func_str} — use MQL5 dynamic array */"
        if method == "push":
            arr = args[0] if args else "arr"
            val = args[1] if len(args) > 1 else "0"
            return f"ArrayResize({arr}, ArraySize({arr}) + 1); {arr}[ArraySize({arr}) - 1] = {val}"
        if method == "get":
            arr = args[0] if args else "arr"
            idx = args[1] if len(args) > 1 else "0"
            return f"{arr}[{idx}]"
        if method == "remove":
            arr = args[0] if args else "arr"
            idx = args[1] if len(args) > 1 else "0"
            return f"ArrayRemove({arr}, {idx}, 1)"
        if method == "size":
            arr = args[0] if args else "arr"
            return f"ArraySize({arr})"
        return f'/* {func_str}({", ".join(args)}) */'

    def _gen_array_method(self, obj: str, method: str, args: list[str]) -> str:
        if method == "push":
            val = args[0] if args else "0"
            return f"ArrayResize({obj}, ArraySize({obj}) + 1); {obj}[ArraySize({obj}) - 1] = {val}"
        if method == "get":
            idx = args[0] if args else "0"
            return f"{obj}[{idx}]"
        if method == "remove":
            idx = args[0] if args else "0"
            return f"ArrayRemove({obj}, {idx}, 1)"
        if method == "size":
            return f"ArraySize({obj})"
        if method == "clear":
            return f"ArrayResize({obj}, 0)"
        if method == "set":
            idx = args[0] if args else "0"
            val = args[1] if len(args) > 1 else "0"
            return f"{obj}[{idx}] = {val}"
        return f"{obj}.{method}({', '.join(args)})"

    # ─── Switch/If como expresión ────────────────────────────────────────
    def _gen_switch_expr(self, node: ast.SwitchStmt) -> str:
        """Switch como expresión → ternarios encadenados."""
        if not node.cases:
            return "0"

        def case_expr(idx: int) -> str:
            if idx >= len(node.cases):
                return "0"
            cond, body = node.cases[idx]
            val = "0"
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
                cond_str = f"{self._gen_expr(node.expr)} == {self._gen_expr(cond)}"
            else:
                cond_str = self._gen_expr(cond)
            return f"({cond_str} ? {val} : {rest})"

        return case_expr(0)

    def _gen_if_expr(self, node: ast.IfStmt) -> str:
        cond = self._gen_expr(node.cond)
        then_val = "0"
        if node.body:
            last = node.body[-1]
            then_val = self._gen_expr(last.expr) if isinstance(last, ast.ExprStmt) else "0"
        else_val = "0"
        if node.else_body:
            last = node.else_body[-1]
            else_val = self._gen_expr(last.expr) if isinstance(last, ast.ExprStmt) else "0"
        return f"({cond} ? {then_val} : {else_val})"

    # ─── Utilidades ──────────────────────────────────────────────────────
    def _mql5_name(self, name: str) -> str:
        """Convierte un nombre Pine a uno válido en MQL5."""
        # Los inputs ya se transformaron con _pine_input_name_to_mql5
        if name in self._input_method_calls:
            return self._pine_input_name_to_mql5(name)
        # Palabras reservadas MQL5
        reserved = {"input", "type", "color", "string", "datetime", "void",
                     "int", "double", "float", "bool", "long", "short",
                     "class", "struct", "enum", "return", "break", "continue"}
        if name in reserved:
            return f"_{name}"
        return name

    def _pine_type_to_mql5(self, pine_type: str | None) -> str:
        if not pine_type:
            return "double"
        mapping = {
            "int": "int",
            "float": "double",
            "bool": "bool",
            "string": "string",
            "color": "color",
            "line": "string",    # Nombres de objetos gráficos
            "box": "string",
            "label": "string",
        }
        return mapping.get(pine_type, "double")

    def _infer_mql5_type(self, node: ast.VarDecl) -> str:
        """Infiere el tipo MQL5 de una declaración."""
        if node.type_hint:
            return self._pine_type_to_mql5(node.type_hint)
        # Inferir del valor
        if node.value:
            return self._infer_type_from_expr(node.value)
        return "double"

    def _infer_type_from_expr(self, node: ast.Node) -> str:
        if isinstance(node, ast.NumberLit):
            return "int" if node.is_int else "double"
        if isinstance(node, ast.StringLit):
            return "string"
        if isinstance(node, ast.BoolLit):
            return "bool"
        if isinstance(node, ast.NaLit):
            return "double"
        if isinstance(node, ast.FuncCall):
            func_str = self._expr_to_str(node.func)
            if "color" in func_str:
                return "color"
            if func_str.startswith(("box.", "line.", "label.")):
                return "string"
        if isinstance(node, ast.MethodCall):
            if self._is_input_method(node):
                type_map = {"bool": "bool", "int": "int", "float": "double",
                            "string": "string", "color": "color"}
                return type_map.get(node.method, "double")
        return "double"

    def _mql5_default_for_type(self, mq5_type: str) -> str:
        defaults = {
            "int": "0",
            "double": "0.0",
            "bool": "false",
            "string": '""',
            "color": "clrNONE",
            "datetime": "0",
        }
        return defaults.get(mq5_type.strip(), "0")

    def _gen_var_default(self, node: ast.VarDecl) -> str:
        if node.value:
            if isinstance(node.value, ast.NaLit):
                mq5_type = self._infer_mql5_type(node)
                return self._mql5_default_for_type(mq5_type)
            return self._gen_expr(node.value)
        mq5_type = self._infer_mql5_type(node)
        return self._mql5_default_for_type(mq5_type)

    def _is_string_constant(self, node: ast.VarDecl) -> bool:
        """Detecta constantes tipo GRP_BOX = 'string'."""
        return (node.value is not None
                and isinstance(node.value, ast.StringLit)
                and not node.is_var)

    def _expr_to_str(self, node: ast.Node) -> str:
        """Convierte un nodo AST a su representación textual Pine (para lookups)."""
        if isinstance(node, ast.Identifier):
            return node.name
        if isinstance(node, ast.DotAccess):
            return f"{self._expr_to_str(node.obj)}.{node.member}"
        return ""


def generate(prog: ast.Program, settings: dict[str, Any] | None = None) -> str:
    """Convenience function."""
    return MQ5Generator().generate(prog, settings)

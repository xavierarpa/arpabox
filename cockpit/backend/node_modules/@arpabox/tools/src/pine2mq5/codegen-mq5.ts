/** Codegen MQ5 — generates MQL5 indicator code from a Pine Script AST.
 *
 * Produces an .mq5 file using native MQL5 API: ObjectCreate, buffers, etc.
 * Conventions: AB_ prefix on helpers, MAGIC_NUMBER = 202604.
 */

import type {
  Node, Program, NumberLit, StringLit, BoolLit, NaLit, ArrayLit,
  Identifier, DotAccess, IndexAccess, FuncCall, UnaryOp, BinOp,
  TernaryOp, MethodCall, VarDecl, Assignment, TypeDecl, IfStmt,
  ForStmt, WhileStmt, SwitchStmt, FuncDef, TupleUnpack,
  IndicatorDecl, PlotCall, PlotShapeCall, ExprStmt,
} from '../pine-lib/ast.js';

// ─── Helpers ────────────────────────────────────────────────────────────────

function exprToStr(node: Node): string {
  if (node.kind === 'Identifier') return (node as Identifier).name;
  if (node.kind === 'DotAccess') {
    const da = node as DotAccess;
    return `${exprToStr(da.obj)}.${da.member}`;
  }
  return '';
}

// ─── Generator ──────────────────────────────────────────────────────────────

export class MQ5Generator {
  private lines: string[] = [];
  private _indent = 0;

  // Metadata
  private _varNames = new Set<string>();
  private _toplevelNames = new Set<string>();
  private _typeNames = new Set<string>();
  private _funcNames = new Set<string>();
  private _inputs: VarDecl[] = [];
  private _inputMethodCalls = new Map<string, MethodCall>();
  private _indicatorName = 'PineIndicator';
  private _hasMa500 = false;
  private _bufferCount = 0;
  private _plotCount = 0;
  private _boxCounterVar = 'g_boxCount';
  private _lineCounterVar = 'g_lineCount';
  private _labelCounterVar = 'g_labelCount';

  // ─── Emit helpers ───────────────────────────────────────────────────

  private emit(line = ''): void {
    if (!line) { this.lines.push(''); return; }
    this.lines.push('   '.repeat(this._indent) + line); // 3-space MQL5 indent
  }

  private emitRaw(line: string): void { this.lines.push(line); }

  private blockOpen(): void { this.emit('{'); this._indent++; }

  private blockClose(semi = false): void {
    this._indent--;
    this.emit(semi ? '};' : '}');
  }

  // ─── Main entry ─────────────────────────────────────────────────────

  generate(prog: Program, _settings?: Record<string, unknown>): string {
    this.lines = [];
    this.collectMetadata(prog);
    this.emitHeader();
    this.emitProperties();
    this.emitInputs(prog);
    this.emitConstants();
    this.emitBuffers();
    this.emitGlobalState(prog);

    for (const s of prog.statements) {
      if (s.kind === 'TypeDecl') this.genStruct(s as TypeDecl);
    }

    this.emitHelperFunctions();
    this.emitDrawingHelpers();

    for (const s of prog.statements) {
      if (s.kind === 'FuncDef') this.genFuncDef(s as FuncDef);
    }

    this.emitOnInit();
    this.emitOnDeinit();
    this.emitOnCalculate(prog);

    return this.lines.join('\n') + '\n';
  }

  // ─── Metadata collection ────────────────────────────────────────────

  private collectMetadata(prog: Program): void {
    for (const stmt of prog.statements) {
      if (stmt.kind === 'TypeDecl') this._typeNames.add((stmt as TypeDecl).name);
      else if (stmt.kind === 'FuncDef') this._funcNames.add((stmt as FuncDef).name);
      else if (stmt.kind === 'VarDecl') {
        const d = stmt as VarDecl;
        if (d.isVar) this._varNames.add(d.name);
        this._toplevelNames.add(d.name);
        if (d.value && this.isInputCall(d.value)) {
          this._inputs.push(d);
          if (d.value.kind === 'MethodCall')
            this._inputMethodCalls.set(d.name, d.value as MethodCall);
        }
      } else if (stmt.kind === 'Assignment' && (stmt as Assignment).target.kind === 'Identifier') {
        this._toplevelNames.add(((stmt as Assignment).target as Identifier).name);
      } else if (stmt.kind === 'IndicatorDecl') {
        this.extractIndicatorName(stmt as IndicatorDecl);
      }

      if (stmt.kind === 'PlotCall') {
        const title = this.extractPlotTitle(stmt as PlotCall);
        if (title && title.toLowerCase().includes('ma')) this._hasMa500 = true;
      }
    }
  }

  private isInputCall(node: Node): boolean {
    if (node.kind === 'MethodCall') {
      const mc = node as MethodCall;
      if (mc.obj.kind === 'Identifier' && (mc.obj as Identifier).name === 'input') return true;
    }
    if (node.kind === 'FuncCall') {
      const fc = node as FuncCall;
      return exprToStr(fc.func).startsWith('input.');
    }
    return false;
  }

  private extractIndicatorName(node: IndicatorDecl): void {
    if (node.args.length && node.args[0].kind === 'StringLit')
      this._indicatorName = (node.args[0] as StringLit).value;
    else if (node.kwargs['title']?.kind === 'StringLit')
      this._indicatorName = (node.kwargs['title'] as StringLit).value;
  }

  private extractPlotTitle(node: PlotCall): string | null {
    if (node.kwargs['title']?.kind === 'StringLit') return (node.kwargs['title'] as StringLit).value;
    if (node.args.length >= 2 && node.args[1].kind === 'StringLit') return (node.args[1] as StringLit).value;
    return null;
  }

  // ─── Header ─────────────────────────────────────────────────────────

  private emitHeader(): void {
    this.emitRaw('//+------------------------------------------------------------------+');
    this.emitRaw(`//| ${this._indicatorName}`);
    this.emitRaw('//| Auto-generated by pine2mq5 from Pine Script v5');
    this.emitRaw('//+------------------------------------------------------------------+');
    this.emitRaw(`#property copyright "${this._indicatorName}"`);
    this.emitRaw('#property link      ""');
    this.emitRaw('#property version   "1.00"');
    this.emit();
  }

  // ─── Properties ─────────────────────────────────────────────────────

  private emitProperties(): void {
    this.emitRaw('#property indicator_chart_window');
    const bufCount = this._hasMa500 ? 2 : 0;
    const plotCount = this._hasMa500 ? 1 : 0;
    this._bufferCount = bufCount;
    this._plotCount = plotCount;
    this.emitRaw(`#property indicator_buffers ${bufCount}`);
    this.emitRaw(`#property indicator_plots   ${plotCount}`);
    if (this._hasMa500) {
      this.emit();
      this.emitRaw('#property indicator_label1  "MA500"');
      this.emitRaw('#property indicator_type1   DRAW_LINE');
      this.emitRaw('#property indicator_color1  clrWhite');
      this.emitRaw('#property indicator_style1  STYLE_SOLID');
      this.emitRaw('#property indicator_width1  2');
    }
    this.emit();
  }

  // ─── Inputs ─────────────────────────────────────────────────────────

  private emitInputs(prog: Program): void {
    this.emit('// ' + '='.repeat(70));
    this.emit('// INPUTS');
    this.emit('// ' + '='.repeat(70));
    this.emit();

    let currentGroup = '';
    for (const stmt of prog.statements) {
      if (stmt.kind !== 'VarDecl') continue;
      const d = stmt as VarDecl;
      if (!d.value || !this.isInputCall(d.value)) continue;
      const mc = this._inputMethodCalls.get(d.name);
      if (!mc) continue;

      const group = this.extractKwargStr(mc, 'group');
      if (group && group !== currentGroup) {
        currentGroup = group;
        this.emit();
        this.emit(`input group "${group}"`);
      }

      const mq5Type = this.inputTypeToMql5(mc.method);
      const mq5Name = this.pineInputNameToMql5(d.name);
      const defaultVal = this.genInputDefault(mc);
      const title = this.extractFirstArgStr(mc) ?? d.name;
      this.emit(`input ${mq5Type} ${mq5Name.padEnd(20)} = ${defaultVal.padEnd(15)}  // ${title}`);
    }
    this.emit();
  }

  private inputTypeToMql5(method: string): string {
    const m: Record<string, string> = {
      bool: 'bool  ', int: 'int   ', float: 'double', string: 'string',
      color: 'color ', source: 'int   ', session: 'string',
    };
    return m[method] ?? 'double';
  }

  private pineInputNameToMql5(name: string): string {
    if (name.startsWith('i_')) {
      const rest = name.slice(2);
      return 'Inp' + rest.charAt(0).toUpperCase() + rest.slice(1);
    }
    return 'Inp_' + name;
  }

  private genInputDefault(mc: MethodCall): string {
    if (mc.args.length) return this.genExpr(mc.args[0]);
    if (mc.kwargs['defval']) return this.genExpr(mc.kwargs['defval']);
    return '0';
  }

  private extractKwargStr(mc: MethodCall, key: string): string | null {
    const node = mc.kwargs[key];
    if (node?.kind === 'StringLit') return (node as StringLit).value;
    if (node?.kind === 'Identifier') return (node as Identifier).name;
    return null;
  }

  private extractFirstArgStr(mc: MethodCall): string | null {
    if (mc.args.length >= 2 && mc.args[1].kind === 'StringLit') return (mc.args[1] as StringLit).value;
    if (mc.kwargs['title']?.kind === 'StringLit') return (mc.kwargs['title'] as StringLit).value;
    return null;
  }

  // ─── Constants ──────────────────────────────────────────────────────

  private emitConstants(): void {
    this.emit('// ' + '='.repeat(70));
    this.emit('// CONSTANTS');
    this.emit('// ' + '='.repeat(70));
    this.emitRaw('#define PHASE_NONE      0');
    this.emitRaw('#define PHASE_BUILDING  1');
    this.emitRaw('#define PHASE_CONFIRMED 2');
    this.emitRaw('#define DIR_UP          1');
    this.emitRaw('#define DIR_DOWN       -1');
    this.emit();
  }

  // ─── Buffers ────────────────────────────────────────────────────────

  private emitBuffers(): void {
    if (!this._hasMa500) return;
    this.emit('// ' + '='.repeat(70));
    this.emit('// BUFFERS');
    this.emit('// ' + '='.repeat(70));
    this.emit('double MA500Buffer[];');
    this.emit('double MA500Aux[];');
    this.emit();
  }

  // ─── Global state ──────────────────────────────────────────────────

  private emitGlobalState(prog: Program): void {
    this.emit('// ' + '='.repeat(70));
    this.emit('// GLOBAL STATE');
    this.emit('// ' + '='.repeat(70));
    this.emit(`int    ${this._boxCounterVar}   = 0;`);
    this.emit(`int    ${this._lineCounterVar}  = 0;`);
    this.emit(`int    ${this._labelCounterVar} = 0;`);
    this.emit();

    for (const stmt of prog.statements) {
      if (stmt.kind !== 'VarDecl') continue;
      const d = stmt as VarDecl;
      if (!d.isVar) continue;
      if (this._typeNames.has(d.name)) continue;
      if (d.value && this.isInputCall(d.value)) continue;

      const mq5Type = this.inferMql5Type(d);
      const mq5Name = this.mql5Name(d.name);
      const def = this.genVarDefault(d);
      this.emit(`${mq5Type.padEnd(7)} ${mq5Name.padEnd(20)} = ${def};`);
    }
    this.emit();
  }

  // ─── Structs ────────────────────────────────────────────────────────

  private genStruct(node: TypeDecl): void {
    this.emit(`struct ${node.name}`);
    this.blockOpen();
    for (const f of node.fields) {
      const mq5Type = this.pineTypeToMql5(f.typeHint);
      const def = f.value ? this.genExpr(f.value) : this.mql5DefaultForType(mq5Type);
      this.emit(`${mq5Type.padEnd(7)} ${f.name.padEnd(20)};  // default: ${def}`);
    }
    this.blockClose(true);
    this.emit();
  }

  // ─── Helper functions ───────────────────────────────────────────────

  private emitHelperFunctions(): void {
    this.emit('// ' + '='.repeat(70));
    this.emit('// PURE FUNCTIONS');
    this.emit('// ' + '='.repeat(70));
    this.emit();

    this.emitRaw(`bool AB_IsSwingHigh(const double &high[], int idx, int lb, int total)
{
   if(idx - lb < 0 || idx + lb >= total) return false;
   double pivot = high[idx];
   for(int j = idx - lb; j <= idx + lb; j++)
   {
      if(j == idx) continue;
      if(high[j] > pivot) return false;
   }
   return true;
}`);
    this.emit();

    this.emitRaw(`bool AB_IsSwingLow(const double &low[], int idx, int lb, int total)
{
   if(idx - lb < 0 || idx + lb >= total) return false;
   double pivot = low[idx];
   for(int j = idx - lb; j <= idx + lb; j++)
   {
      if(j == idx) continue;
      if(low[j] < pivot) return false;
   }
   return true;
}`);
    this.emit();

    this.emitRaw(`double AB_CalcConfirmLevel(double bTop, double bBottom, int dir, double ratio)
{
   double h = bTop - bBottom;
   if(dir == DIR_UP)
      return bTop - h * ratio;
   else
      return bBottom + h * ratio;
}`);
    this.emit();

    this.emitRaw(`color AB_ApplyAlpha(color clr, int alpha)
{
   int r = (int)((clr & 0xFF)        * (255 - alpha) / 255);
   int g = (int)(((clr >> 8) & 0xFF)  * (255 - alpha) / 255);
   int b = (int)(((clr >> 16) & 0xFF) * (255 - alpha) / 255);
   return (color)((b << 16) | (g << 8) | r);
}`);
    this.emit();

    this.emitRaw(`double AB_nz(double val, double fallback = 0.0)
{
   return (val == EMPTY_VALUE || val == DBL_MAX) ? fallback : val;
}`);
    this.emit();
  }

  // ─── Drawing helpers ────────────────────────────────────────────────

  private emitDrawingHelpers(): void {
    this.emit('// ' + '='.repeat(70));
    this.emit('// DRAWING HELPERS');
    this.emit('// ' + '='.repeat(70));
    this.emit();

    this.emitRaw(`void AB_CreateBox(string name, datetime t1, double price1,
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
}`);
    this.emit();

    this.emitRaw(`void AB_CreateLine(string name, datetime t1, double price1,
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
}`);
    this.emit();

    this.emitRaw(`void AB_CreateLabel(string name, datetime t, double price, string text,
                     color clr, ENUM_ANCHOR_POINT anchor = ANCHOR_LOWER)
{
   if(ObjectFind(0, name) >= 0) ObjectDelete(0, name);
   ObjectCreate(0, name, OBJ_TEXT, 0, t, price);
   ObjectSetString(0, name, OBJPROP_TEXT, text);
   ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
   ObjectSetInteger(0, name, OBJPROP_FONTSIZE, 7);
   ObjectSetInteger(0, name, OBJPROP_ANCHOR, anchor);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
}`);
    this.emit();

    this.emitRaw(`void AB_DeleteObject(string name)
{
   if(ObjectFind(0, name) >= 0)
      ObjectDelete(0, name);
}`);
    this.emit();
  }

  // ─── User functions ─────────────────────────────────────────────────

  private genFuncDef(node: FuncDef): void {
    const retType = this.inferFuncReturnType(node);
    const params = node.params.map(([name, hint]) => {
      const t = hint ? this.pineTypeToMql5(hint) : 'double';
      return `${t} ${this.mql5Name(name)}`;
    }).join(', ');

    this.emit(`${retType} ${node.name}(${params})`);
    this.blockOpen();

    for (const s of node.body) this.genStmt(s);

    // Convert last ExprStmt → return
    if (node.body.length && node.body[node.body.length - 1].kind === 'ExprStmt') {
      const last = this.lines.pop()!;
      this.emit(`return ${last.trim().replace(/;$/, '')};`);
    }

    this.blockClose();
    this.emit();
  }

  private inferFuncReturnType(node: FuncDef): string {
    if (node.body.length && node.body[node.body.length - 1].kind === 'ExprStmt') return 'double';
    return 'void';
  }

  // ─── OnInit ─────────────────────────────────────────────────────────

  private emitOnInit(): void {
    this.emit('// ' + '='.repeat(70));
    this.emit('// INITIALIZATION');
    this.emit('// ' + '='.repeat(70));
    this.emit('int OnInit()');
    this.blockOpen();

    if (this._hasMa500) {
      this.emit('SetIndexBuffer(0, MA500Buffer, INDICATOR_DATA);');
      this.emit('SetIndexBuffer(1, MA500Aux,    INDICATOR_CALCULATIONS);');
      this.emit();
      this.emit('PlotIndexSetString(0, PLOT_LABEL, "MA500");');
      this.emit('PlotIndexSetInteger(0, PLOT_DRAW_BEGIN, 500);');
      this.emit();
    }

    this.emit(`IndicatorSetString(INDICATOR_SHORTNAME, "${this._indicatorName}");`);
    this.emit('IndicatorSetInteger(INDICATOR_DIGITS, _Digits);');
    this.emit();
    this.emit('return(INIT_SUCCEEDED);');
    this.blockClose();
    this.emit();
  }

  // ─── OnDeinit ───────────────────────────────────────────────────────

  private emitOnDeinit(): void {
    this.emit('//+------------------------------------------------------------------+');
    this.emit('void OnDeinit(const int reason)');
    this.blockOpen();
    this.emit('ObjectsDeleteAll(0, "AB_");');
    this.blockClose();
    this.emit();
  }

  // ─── OnCalculate ────────────────────────────────────────────────────

  private emitOnCalculate(prog: Program): void {
    this.emit('// ' + '='.repeat(70));
    this.emit('// MAIN CALCULATION');
    this.emit('// ' + '='.repeat(70));
    this.emitRaw(`int OnCalculate(const int rates_total,
                const int prev_calculated,
                const datetime &time[],
                const double &open[],
                const double &high[],
                const double &low[],
                const double &close[],
                const long &tick_volume[],
                const long &volume[],
                const int &spread[])`);
    this.blockOpen();

    this.emit('if(rates_total < 2) return(0);');
    this.emit();
    this.emit('int limit = (prev_calculated == 0) ? 0 : prev_calculated - 1;');
    this.emit();

    if (this._hasMa500) {
      this.emit('// ── MA 500 ─────────────────────────────────────');
      this.emit('for(int i = limit; i < rates_total; i++)');
      this.blockOpen();
      this.emit('if(i >= 499)');
      this.blockOpen();
      this.emit('double sum = 0;');
      this.emit('for(int j = i - 499; j <= i; j++) sum += close[j];');
      this.emit('MA500Buffer[i] = sum / 500.0;');
      this.blockClose();
      this.emit('else');
      this.blockOpen();
      this.emit('MA500Buffer[i] = EMPTY_VALUE;');
      this.blockClose();
      this.blockClose();
      this.emit();
    }

    // Main bar loop
    this.emit('// ── Main bar loop ──────────────────────────────');
    this.emit('for(int i = limit; i < rates_total; i++)');
    this.blockOpen();

    for (const stmt of prog.statements) {
      if (['TypeDecl', 'FuncDef', 'IndicatorDecl', 'PlotCall', 'PlotShapeCall'].includes(stmt.kind)) continue;
      if (stmt.kind === 'VarDecl') {
        const d = stmt as VarDecl;
        if (d.value && this.isInputCall(d.value)) continue;
        if (d.isVar) continue;
        if (this.isStringConstant(d)) continue;
      }
      this.genStmt(stmt);
    }

    this.blockClose(); // for
    this.emit();
    this.emit('return(rates_total);');
    this.blockClose(); // OnCalculate
    this.emit();
  }

  // ─── Statements ─────────────────────────────────────────────────────

  private genStmt(node: Node): void {
    switch (node.kind) {
      case 'VarDecl': return this.genVarDecl(node as VarDecl);
      case 'Assignment': return this.genAssignment(node as Assignment);
      case 'IfStmt': return this.genIf(node as IfStmt);
      case 'ForStmt': return this.genFor(node as ForStmt);
      case 'WhileStmt': return this.genWhile(node as WhileStmt);
      case 'SwitchStmt': return this.genSwitch(node as SwitchStmt);
      case 'BreakStmt': return this.emit('break;');
      case 'ContinueStmt': return this.emit('continue;');
      case 'ExprStmt': return this.emit(`${this.genExpr((node as ExprStmt).expr)};`);
      case 'TupleUnpack': return this.genTupleUnpack(node as TupleUnpack);
    }
  }

  private genVarDecl(node: VarDecl): void {
    const mq5Type = this.inferMql5Type(node);
    const name = this.mql5Name(node.name);
    const val = node.value ? this.genExpr(node.value) : this.mql5DefaultForType(mq5Type);
    this.emit(`${mq5Type} ${name} = ${val};`);
  }

  private genAssignment(node: Assignment): void {
    const target = this.genExpr(node.target);
    const value = this.genExpr(node.value);
    const op = node.op === ':=' ? '=' : node.op;
    this.emit(`${target} ${op} ${value};`);
  }

  private genIf(node: IfStmt): void {
    this.emit(`if(${this.genExpr(node.cond)})`);
    this.blockOpen();
    for (const s of node.body) this.genStmt(s);
    this.blockClose();
    for (const [c, b] of node.elseifClauses) {
      this.emit(`else if(${this.genExpr(c)})`);
      this.blockOpen();
      for (const s of b) this.genStmt(s);
      this.blockClose();
    }
    if (node.elseBody.length) {
      this.emit('else');
      this.blockOpen();
      for (const s of node.elseBody) this.genStmt(s);
      this.blockClose();
    }
  }

  private genFor(node: ForStmt): void {
    const v = this.mql5Name(node.var);
    const start = this.genExpr(node.start);
    const end = this.genExpr(node.end);
    const step = node.step ? this.genExpr(node.step) : '1';
    this.emit(`for(int ${v} = ${start}; ${v} <= ${end}; ${v} += ${step})`);
    this.blockOpen();
    for (const s of node.body) this.genStmt(s);
    this.blockClose();
  }

  private genWhile(node: WhileStmt): void {
    this.emit(`while(${this.genExpr(node.cond)})`);
    this.blockOpen();
    for (const s of node.body) this.genStmt(s);
    this.blockClose();
  }

  private genSwitch(node: SwitchStmt): void {
    if (node.expr) {
      this.emit(`auto _sw_val = ${this.genExpr(node.expr)};`);
    }
    let first = true;
    for (const [cond, body] of node.cases) {
      if (cond === null) {
        this.emit('else');
      } else if (node.expr) {
        this.emit(first ? `if(_sw_val == ${this.genExpr(cond)})` : `else if(_sw_val == ${this.genExpr(cond)})`);
        first = false;
      } else {
        this.emit(first ? `if(${this.genExpr(cond)})` : `else if(${this.genExpr(cond)})`);
        first = false;
      }
      this.blockOpen();
      for (const s of body) this.genStmt(s);
      this.blockClose();
    }
  }

  private genTupleUnpack(node: TupleUnpack): void {
    const val = this.genExpr(node.value);
    this.emit(`// TODO: tuple unpack — ${node.names.join(', ')} = ${val}`);
    for (let i = 0; i < node.names.length; i++) {
      this.emit(`// double ${this.mql5Name(node.names[i])} = ???;  // element [${i}]`);
    }
  }

  // ─── Expressions ────────────────────────────────────────────────────

  genExpr(node: Node): string {
    switch (node.kind) {
      case 'NumberLit': {
        const n = node as NumberLit;
        return n.isInt ? String(Math.trunc(n.value)) : String(n.value);
      }
      case 'StringLit': return `"${(node as StringLit).value}"`;
      case 'BoolLit': return (node as BoolLit).value ? 'true' : 'false';
      case 'NaLit': return 'EMPTY_VALUE';
      case 'ArrayLit': {
        const els = (node as ArrayLit).elements.map(e => this.genExpr(e)).join(', ');
        return `/* [${els}] */`;
      }
      case 'Identifier': return this.mql5Name((node as Identifier).name);
      case 'DotAccess': return this.translateDotAccess(node as DotAccess);
      case 'IndexAccess': {
        const ia = node as IndexAccess;
        return `${this.genExpr(ia.obj)}[i - (${this.genExpr(ia.index)})]`;
      }
      case 'FuncCall': return this.genFuncCall(node as FuncCall);
      case 'MethodCall': return this.genMethodCall(node as MethodCall);
      case 'UnaryOp': {
        const u = node as UnaryOp;
        const op = this.genExpr(u.operand);
        return u.op === 'not' ? `!${op}` : `(${u.op}${op})`;
      }
      case 'BinOp': {
        const b = node as BinOp;
        const left = this.genExpr(b.left);
        const right = this.genExpr(b.right);
        let op = b.op;
        if (op === 'and') op = '&&';
        else if (op === 'or') op = '||';
        return `(${left} ${op} ${right})`;
      }
      case 'TernaryOp': {
        const t = node as TernaryOp;
        return `(${this.genExpr(t.cond)} ? ${this.genExpr(t.thenVal)} : ${this.genExpr(t.elseVal)})`;
      }
      case 'SwitchStmt': return this.genSwitchExpr(node as SwitchStmt);
      case 'IfStmt': return this.genIfExpr(node as IfStmt);
      default: return `/* UNKNOWN: ${node.kind} */`;
    }
  }

  // ─── Dot access translation ─────────────────────────────────────────

  private translateDotAccess(node: DotAccess): string {
    const obj = exprToStr(node.obj);
    const member = node.member;

    if (obj === 'color') {
      const colorMap: Record<string, string> = {
        purple: "C'128,0,128'", blue: 'clrBlue', gray: 'clrGray', red: 'clrRed',
        green: 'clrGreen', yellow: 'clrYellow', white: 'clrWhite', black: 'clrBlack',
        orange: 'clrOrange', aqua: 'clrAqua', lime: 'clrLime', silver: 'clrSilver',
        teal: 'clrTeal', navy: 'clrNavy', maroon: 'clrMaroon', fuchsia: 'clrMagenta',
      };
      if (colorMap[member]) return colorMap[member];
      if (member === 'new') return 'AB_ApplyAlpha';
      return `clr${member.charAt(0).toUpperCase()}${member.slice(1)}`;
    }

    if (obj === 'line') {
      const styleMap: Record<string, string> = {
        style_solid: 'STYLE_SOLID', style_dashed: 'STYLE_DASH', style_dotted: 'STYLE_DOT',
      };
      if (styleMap[member]) return styleMap[member];
    }

    if (obj === 'label') return `/* label.${member} */`;

    if (obj === 'barstate') {
      const bm: Record<string, string> = {
        islast: '(i == rates_total - 1)', isfirst: '(i == 0)',
        isconfirmed: 'true', isnew: '(i > prev_calculated - 1)', isrealtime: 'false',
      };
      return bm[member] ?? `/* barstate.${member} */`;
    }

    if (obj === 'math') {
      const mm: Record<string, string> = {
        abs: 'MathAbs', max: 'MathMax', min: 'MathMin', round: 'MathRound',
        floor: 'MathFloor', ceil: 'MathCeil', sqrt: 'MathSqrt', pow: 'MathPow',
        log: 'MathLog', log10: 'MathLog10',
      };
      return mm[member] ?? `Math${member.charAt(0).toUpperCase()}${member.slice(1)}`;
    }

    if (obj === 'strategy') return `/* strategy.${member} */`;

    return `${this.mql5Name(obj)}.${member}`;
  }

  // ─── Function calls ─────────────────────────────────────────────────

  private genFuncCall(node: FuncCall): string {
    const funcStr = exprToStr(node.func);
    const args = node.args.map(a => this.genExpr(a));
    const kwargs = Object.fromEntries(Object.entries(node.kwargs).map(([k, v]) => [k, this.genExpr(v)]));

    if (funcStr === 'ta.sma') {
      const src = args[0] ?? 'close[i]';
      const len = args[1] ?? '14';
      return `/* ta.sma(${src}, ${len}) — implement with iMA or loop */`;
    }
    if (funcStr === 'ta.pivothigh') return `AB_IsSwingHigh(high, i, ${args[1] ?? '1'}, rates_total)`;
    if (funcStr === 'ta.pivotlow') return `AB_IsSwingLow(low, i, ${args[1] ?? '1'}, rates_total)`;
    if (funcStr === 'ta.change') {
      const src = args[0] ?? 'close[i]';
      return `(${src} - ${src.replace('[i]', '[i-1]')})`;
    }
    if (funcStr === 'nz') return `AB_nz(${args[0] ?? '0'}, ${args[1] ?? '0.0'})`;
    if (funcStr === 'na') return `(${args[0] ?? '0'} == EMPTY_VALUE)`;
    if (funcStr.startsWith('math.')) {
      const fname = funcStr.split('.').pop()!;
      return `Math${fname.charAt(0).toUpperCase()}${fname.slice(1)}(${args.join(', ')})`;
    }
    if (funcStr === 'color.new') return `AB_ApplyAlpha(${args[0] ?? 'clrWhite'}, ${args[1] ?? '0'})`;
    if (['box.new', 'box_mod.new'].includes(funcStr)) return this.genBoxNew(args, kwargs);
    if (funcStr.startsWith('box.set_') || funcStr.startsWith('box_mod.set_'))
      return this.genBoxSet(args, kwargs, funcStr.split('set_').pop()!);
    if (['box.delete', 'box_mod.delete'].includes(funcStr)) return `AB_DeleteObject(${args[0] ?? ''})`;
    if (['line.new', 'line_mod.new'].includes(funcStr)) return this.genLineNew(args, kwargs);
    if (funcStr.startsWith('line.set_') || funcStr.startsWith('line_mod.set_'))
      return this.genLineSet(args, kwargs, funcStr.split('set_').pop()!);
    if (['line.delete', 'line_mod.delete'].includes(funcStr)) return `AB_DeleteObject(${args[0] ?? ''})`;
    if (['label.new', 'label_mod.new'].includes(funcStr)) return this.genLabelNew(args, kwargs);
    if (['label.delete', 'label_mod.delete'].includes(funcStr)) return `AB_DeleteObject(${args[0] ?? ''})`;
    if (funcStr.startsWith('array.') || funcStr.startsWith('array_mod.'))
      return this.genArrayCall(funcStr, args);
    if (['str.tostring', 'str_mod.tostring'].includes(funcStr)) return `(string)(${args[0] ?? '0'})`;

    const baseName = funcStr.split('.').pop()!;
    if (this._funcNames.has(baseName)) return `${baseName}(${args.join(', ')})`;

    return `/* ${funcStr}(${args.join(', ')}) */`;
  }

  private genMethodCall(node: MethodCall): string {
    const obj = this.genExpr(node.obj);
    const objStr = exprToStr(node.obj);
    const args = node.args.map(a => this.genExpr(a));

    if (objStr === 'input' && ['bool', 'int', 'float', 'string', 'color', 'source', 'session'].includes(node.method))
      return `/* input.${node.method}() — see inputs section */`;

    if (node.method === 'new' && this._typeNames.has(objStr))
      return `/* ${objStr}::new(${args.join(', ')}) */`;

    // Drawing methods → delegate to func call
    if (['new', 'delete', 'set_right', 'set_top', 'set_bottom', 'set_left',
         'set_bgcolor', 'set_border_color', 'set_xy1', 'set_xy2', 'set_x2',
         'set_color', 'set_style'].includes(node.method)) {
      const funcStr = `${objStr}.${node.method}`;
      return this.genFuncCall({
        kind: 'FuncCall', func: { kind: 'Identifier', name: funcStr, line: 0, col: 0 } as Identifier,
        args: node.args, kwargs: node.kwargs, line: 0, col: 0,
      } as FuncCall);
    }

    if (['push', 'get', 'set', 'remove', 'size', 'clear'].includes(node.method))
      return this.genArrayMethod(obj, node.method, args);

    return `${obj}.${node.method}(${args.join(', ')})`;
  }

  // ─── Box / Line / Label helpers ─────────────────────────────────────

  private genBoxNew(args: string[], kwargs: Record<string, string>): string {
    const left = kwargs['left'] ?? args[0] ?? 'time[i]';
    const top = kwargs['top'] ?? args[1] ?? '0';
    const right = kwargs['right'] ?? args[2] ?? 'time[i]';
    const bottom = kwargs['bottom'] ?? args[3] ?? '0';
    const borderColor = kwargs['border_color'] ?? args[4] ?? 'clrGray';
    const bgcolor = kwargs['bgcolor'] ?? args[5] ?? 'clrGray';
    return `AB_CreateBox(StringFormat("AB_box_%d", ${this._boxCounterVar}++), ${left}, ${top}, ${right}, ${bottom}, ${bgcolor}, ${borderColor})`;
  }

  private genBoxSet(args: string[], _kwargs: Record<string, string>, prop: string): string {
    const objName = args[0] ?? '""';
    const val = args[1] ?? '0';
    const propMap: Record<string, string> = {
      right: 'OBJPROP_TIME', top: 'OBJPROP_PRICE', bottom: 'OBJPROP_PRICE',
      left: 'OBJPROP_TIME', bgcolor: 'OBJPROP_BGCOLOR', border_color: 'OBJPROP_COLOR',
    };
    const mq5Prop = propMap[prop] ?? `/* ${prop} */`;
    if (prop === 'right' || prop === 'left') return `ObjectSetInteger(0, ${objName}, ${mq5Prop}, 1, ${val})`;
    if (prop === 'top') return `ObjectSetDouble(0, ${objName}, ${mq5Prop}, 0, ${val})`;
    if (prop === 'bottom') return `ObjectSetDouble(0, ${objName}, ${mq5Prop}, 1, ${val})`;
    return `ObjectSetInteger(0, ${objName}, ${mq5Prop}, ${val})`;
  }

  private genLineNew(args: string[], kwargs: Record<string, string>): string {
    const x1 = kwargs['x1'] ?? args[0] ?? 'time[i]';
    const y1 = kwargs['y1'] ?? args[1] ?? '0';
    const x2 = kwargs['x2'] ?? args[2] ?? 'time[i]';
    const y2 = kwargs['y2'] ?? args[3] ?? '0';
    const clr = kwargs['color'] ?? args[4] ?? 'clrGray';
    const style = kwargs['style'] ?? args[5] ?? 'STYLE_DASH';
    const width = kwargs['width'] ?? args[6] ?? '1';
    return `AB_CreateLine(StringFormat("AB_line_%d", ${this._lineCounterVar}++), ${x1}, ${y1}, ${x2}, ${y2}, ${clr}, ${style}, ${width})`;
  }

  private genLineSet(args: string[], _kwargs: Record<string, string>, prop: string): string {
    const objName = args[0] ?? '""';
    if (prop === 'xy1') {
      const x = args[1] ?? 'time[i]', y = args[2] ?? '0';
      return `ObjectSetInteger(0, ${objName}, OBJPROP_TIME, 0, ${x}); ObjectSetDouble(0, ${objName}, OBJPROP_PRICE, 0, ${y})`;
    }
    if (prop === 'xy2') {
      const x = args[1] ?? 'time[i]', y = args[2] ?? '0';
      return `ObjectSetInteger(0, ${objName}, OBJPROP_TIME, 1, ${x}); ObjectSetDouble(0, ${objName}, OBJPROP_PRICE, 1, ${y})`;
    }
    if (prop === 'x2') return `ObjectSetInteger(0, ${objName}, OBJPROP_TIME, 1, ${args[1] ?? 'time[i]'})`;
    if (prop === 'color') return `ObjectSetInteger(0, ${objName}, OBJPROP_COLOR, ${args[1] ?? 'clrGray'})`;
    if (prop === 'style') return `ObjectSetInteger(0, ${objName}, OBJPROP_STYLE, ${args[1] ?? 'STYLE_DASH'})`;
    return `/* line.set_${prop} */`;
  }

  private genLabelNew(args: string[], kwargs: Record<string, string>): string {
    const x = kwargs['x'] ?? args[0] ?? 'time[i]';
    const y = kwargs['y'] ?? args[1] ?? '0';
    const text = kwargs['text'] ?? args[2] ?? '""';
    const clr = kwargs['color'] ?? kwargs['textcolor'] ?? 'clrWhite';
    return `AB_CreateLabel(StringFormat("AB_lbl_%d", ${this._labelCounterVar}++), ${x}, ${y}, ${text}, ${clr})`;
  }

  // ─── Array helpers ──────────────────────────────────────────────────

  private genArrayCall(funcStr: string, args: string[]): string {
    const method = funcStr.split('.').pop()!;
    if (method.startsWith('new_')) return `/* ${funcStr} — use MQL5 dynamic array */`;
    if (method === 'push') return `ArrayResize(${args[0] ?? 'arr'}, ArraySize(${args[0] ?? 'arr'}) + 1); ${args[0] ?? 'arr'}[ArraySize(${args[0] ?? 'arr'}) - 1] = ${args[1] ?? '0'}`;
    if (method === 'get') return `${args[0] ?? 'arr'}[${args[1] ?? '0'}]`;
    if (method === 'remove') return `ArrayRemove(${args[0] ?? 'arr'}, ${args[1] ?? '0'}, 1)`;
    if (method === 'size') return `ArraySize(${args[0] ?? 'arr'})`;
    return `/* ${funcStr}(${args.join(', ')}) */`;
  }

  private genArrayMethod(obj: string, method: string, args: string[]): string {
    if (method === 'push') return `ArrayResize(${obj}, ArraySize(${obj}) + 1); ${obj}[ArraySize(${obj}) - 1] = ${args[0] ?? '0'}`;
    if (method === 'get') return `${obj}[${args[0] ?? '0'}]`;
    if (method === 'remove') return `ArrayRemove(${obj}, ${args[0] ?? '0'}, 1)`;
    if (method === 'size') return `ArraySize(${obj})`;
    if (method === 'clear') return `ArrayResize(${obj}, 0)`;
    if (method === 'set') return `${obj}[${args[0] ?? '0'}] = ${args[1] ?? '0'}`;
    return `${obj}.${method}(${args.join(', ')})`;
  }

  // ─── Switch/If as expression ────────────────────────────────────────

  private genSwitchExpr(node: SwitchStmt): string {
    if (!node.cases.length) return '0';
    const caseExpr = (idx: number): string => {
      if (idx >= node.cases.length) return '0';
      const [cond, body] = node.cases[idx];
      let val = '0';
      if (body.length) {
        const last = body[body.length - 1];
        val = last.kind === 'ExprStmt' ? this.genExpr((last as ExprStmt).expr) : '0';
      }
      if (cond === null) return val;
      const rest = caseExpr(idx + 1);
      const condStr = node.expr
        ? `${this.genExpr(node.expr)} == ${this.genExpr(cond)}`
        : this.genExpr(cond);
      return `(${condStr} ? ${val} : ${rest})`;
    };
    return caseExpr(0);
  }

  private genIfExpr(node: IfStmt): string {
    const cond = this.genExpr(node.cond);
    let thenVal = '0';
    if (node.body.length) {
      const last = node.body[node.body.length - 1];
      thenVal = last.kind === 'ExprStmt' ? this.genExpr((last as ExprStmt).expr) : '0';
    }
    let elseVal = '0';
    if (node.elseBody.length) {
      const last = node.elseBody[node.elseBody.length - 1];
      elseVal = last.kind === 'ExprStmt' ? this.genExpr((last as ExprStmt).expr) : '0';
    }
    return `(${cond} ? ${thenVal} : ${elseVal})`;
  }

  // ─── Utilities ──────────────────────────────────────────────────────

  private mql5Name(name: string): string {
    if (this._inputMethodCalls.has(name)) return this.pineInputNameToMql5(name);
    const reserved = new Set([
      'input', 'type', 'color', 'string', 'datetime', 'void',
      'int', 'double', 'float', 'bool', 'long', 'short',
      'class', 'struct', 'enum', 'return', 'break', 'continue',
    ]);
    return reserved.has(name) ? `_${name}` : name;
  }

  private pineTypeToMql5(pineType: string | null): string {
    if (!pineType) return 'double';
    const m: Record<string, string> = {
      int: 'int', float: 'double', bool: 'bool', string: 'string',
      color: 'color', line: 'string', box: 'string', label: 'string',
    };
    return m[pineType] ?? 'double';
  }

  private inferMql5Type(node: VarDecl): string {
    if (node.typeHint) return this.pineTypeToMql5(node.typeHint);
    if (node.value) return this.inferTypeFromExpr(node.value);
    return 'double';
  }

  private inferTypeFromExpr(node: Node): string {
    if (node.kind === 'NumberLit') return (node as NumberLit).isInt ? 'int' : 'double';
    if (node.kind === 'StringLit') return 'string';
    if (node.kind === 'BoolLit') return 'bool';
    if (node.kind === 'NaLit') return 'double';
    if (node.kind === 'FuncCall') {
      const f = exprToStr((node as FuncCall).func);
      if (f.includes('color')) return 'color';
      if (f.startsWith('box.') || f.startsWith('line.') || f.startsWith('label.')) return 'string';
    }
    if (node.kind === 'MethodCall') {
      const mc = node as MethodCall;
      if (exprToStr(mc.obj) === 'input') {
        const tm: Record<string, string> = { bool: 'bool', int: 'int', float: 'double', string: 'string', color: 'color' };
        return tm[mc.method] ?? 'double';
      }
    }
    return 'double';
  }

  private mql5DefaultForType(mq5Type: string): string {
    const d: Record<string, string> = {
      int: '0', double: '0.0', bool: 'false', string: '""', color: 'clrNONE', datetime: '0',
    };
    return d[mq5Type.trim()] ?? '0';
  }

  private genVarDefault(node: VarDecl): string {
    if (node.value) {
      if (node.value.kind === 'NaLit') return this.mql5DefaultForType(this.inferMql5Type(node));
      return this.genExpr(node.value);
    }
    return this.mql5DefaultForType(this.inferMql5Type(node));
  }

  private isStringConstant(node: VarDecl): boolean {
    return node.value !== null && node.value?.kind === 'StringLit' && !node.isVar;
  }
}

/** Public entry: generate MQL5 source from a Pine AST. */
export function generate(prog: Program, settings?: Record<string, unknown>): string {
  return new MQ5Generator().generate(prog, settings);
}

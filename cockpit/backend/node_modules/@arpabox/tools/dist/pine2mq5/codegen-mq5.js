/** Codegen MQ5 — generates MQL5 indicator code from a Pine Script AST.
 *
 * Produces an .mq5 file using native MQL5 API: ObjectCreate, buffers, etc.
 * Conventions: AB_ prefix on helpers, MAGIC_NUMBER = 202604.
 */
const SERIES_BUILTINS = new Set(['high', 'low', 'open', 'close', 'volume', 'time']);
/** Pine calls whose MQL5 emission yields no value (void). Used to avoid `return <void>`. */
function isVoidExpr(node) {
    if (node.kind === 'FuncCall') {
        const f = exprToStr(node.func);
        if (/^array\.(push|set|clear|remove|unshift|shift|pop|insert|fill|sort|reverse|concat|copy_to)$/.test(f))
            return true;
        if (/^(box|line|label)\.(delete|set_.+)$/.test(f))
            return true;
        if (/^(plot|plotshape|plotchar|plotbar|plotcandle|hline|bgcolor|barcolor|fill|alert|alertcondition|log\.\w+)$/.test(f))
            return true;
        if (f === 'strategy.entry' || f === 'strategy.exit' || f === 'strategy.close' || f === 'strategy.cancel')
            return true;
    }
    if (node.kind === 'MethodCall') {
        const mc = node;
        const obj = exprToStr(mc.obj);
        if ((obj === 'array' || obj === 'array_mod') && /^(push|set|clear|remove|unshift|shift|pop|insert|fill|sort|reverse|concat|copy_to)$/.test(mc.method))
            return true;
        if ((obj === 'box' || obj === 'line' || obj === 'label') && (mc.method === 'delete' || mc.method.startsWith('set_')))
            return true;
    }
    return false;
}
function terminalExpr(stmts) {
    if (!stmts.length)
        return null;
    const last = stmts[stmts.length - 1];
    if (last.kind === 'ExprStmt') {
        const e = last.expr;
        if (isVoidExpr(e))
            return null;
        return e;
    }
    if (last.kind === 'IfStmt') {
        const ifs = last;
        return terminalExpr(ifs.body) ?? terminalExpr(ifs.elseBody);
    }
    if (last.kind === 'SwitchStmt') {
        const sw = last;
        for (const [, body] of sw.cases) {
            const t = terminalExpr(body);
            if (t)
                return t;
        }
    }
    return null;
}
function allBranchesTerminateWithExpr(stmts) {
    if (!stmts.length)
        return false;
    const last = stmts[stmts.length - 1];
    if (last.kind === 'ExprStmt')
        return !isVoidExpr(last.expr);
    if (last.kind === 'IfStmt') {
        const ifs = last;
        if (!allBranchesTerminateWithExpr(ifs.body))
            return false;
        for (const [, body] of ifs.elseifClauses) {
            if (!allBranchesTerminateWithExpr(body))
                return false;
        }
        if (ifs.elseBody.length === 0)
            return false;
        return allBranchesTerminateWithExpr(ifs.elseBody);
    }
    if (last.kind === 'SwitchStmt') {
        const sw = last;
        let hasDefault = false;
        for (const [cond, body] of sw.cases) {
            if (cond === null)
                hasDefault = true;
            if (!allBranchesTerminateWithExpr(body))
                return false;
        }
        return hasDefault;
    }
    return false;
}
function inferExprMql5Type(node) {
    if (node.kind === 'BoolLit')
        return 'bool';
    if (node.kind === 'NumberLit')
        return node.isInt ? 'int' : 'double';
    if (node.kind === 'StringLit')
        return 'string';
    if (node.kind === 'BinOp') {
        const b = node;
        if (['==', '!=', '<', '>', '<=', '>=', 'and', 'or'].includes(b.op))
            return 'bool';
        return 'double';
    }
    if (node.kind === 'UnaryOp') {
        const u = node;
        if (u.op === 'not')
            return 'bool';
        return 'double';
    }
    if (node.kind === 'TernaryOp')
        return inferExprMql5Type(node.thenVal);
    return 'double';
}
// ─── Helpers ────────────────────────────────────────────────────────────────
function exprToStr(node) {
    if (node.kind === 'Identifier')
        return node.name;
    if (node.kind === 'DotAccess') {
        const da = node;
        return `${exprToStr(da.obj)}.${da.member}`;
    }
    return '';
}
// ─── Generator ──────────────────────────────────────────────────────────────
export class MQ5Generator {
    lines = [];
    _indent = 0;
    // Metadata
    _varNames = new Set();
    _toplevelNames = new Set();
    _typeNames = new Set();
    _funcNames = new Set();
    _inputs = [];
    _inputMethodCalls = new Map();
    _indicatorName = 'PineIndicator';
    _isStrategy = false;
    _hasMa500 = false;
    _bufferCount = 0;
    _plotCount = 0;
    _boxCounterVar = 'g_boxCount';
    _lineCounterVar = 'g_lineCount';
    _labelCounterVar = 'g_labelCount';
    // Function-scope tracking (Phase-5 codegen fixes)
    _inFuncDef = false;
    _currentFuncParams = new Set();
    /** Map from func name -> tuple arity (for funcs whose body terminates with ArrayLit). */
    _tupleReturnFuncs = new Map();
    /** Funcs whose body terminates in a returnable expression (incl. via if/else). */
    _returnableFuncs = new Map();
    /** Element MQL5 type for declared Pine arrays (e.g. ab_lines -> string). */
    _arrayElemTypes = new Map();
    // ─── Emit helpers ───────────────────────────────────────────────────
    emit(line = '') {
        if (!line) {
            this.lines.push('');
            return;
        }
        this.lines.push('   '.repeat(this._indent) + line); // 3-space MQL5 indent
    }
    emitRaw(line) { this.lines.push(line); }
    blockOpen() { this.emit('{'); this._indent++; }
    blockClose(semi = false) {
        this._indent--;
        this.emit(semi ? '};' : '}');
    }
    // ─── Main entry ─────────────────────────────────────────────────────
    generate(prog, _settings) {
        this.lines = [];
        this.collectMetadata(prog);
        if (this._isStrategy)
            return this.generateEA(prog);
        return this.generateIndicator(prog);
    }
    generateIndicator(prog) {
        this.emitHeader();
        this.emitProperties();
        this.emitInputs(prog);
        this.emitConstants();
        this.emitBuffers();
        this.emitGlobalState(prog);
        for (const s of prog.statements) {
            if (s.kind === 'TypeDecl')
                this.genStruct(s);
        }
        this.emitHelperFunctions();
        this.emitDrawingHelpers();
        this.emitTupleStructs();
        for (const s of prog.statements) {
            if (s.kind === 'FuncDef')
                this.genFuncDef(s);
        }
        this.emitOnInit();
        this.emitOnDeinit();
        this.emitOnCalculate(prog);
        return this.lines.join('\n') + '\n';
    }
    generateEA(prog) {
        this.emitHeader();
        this.emitEAProperties();
        this.emitInputs(prog);
        this.emitConstants();
        this.emitGlobalState(prog);
        this.emit('datetime g_lastBarTime = 0;');
        this.emit();
        for (const s of prog.statements) {
            if (s.kind === 'TypeDecl')
                this.genStruct(s);
        }
        this.emitHelperFunctions();
        this.emitDrawingHelpers();
        this.emitStrategyHelpers();
        this.emitTupleStructs();
        for (const s of prog.statements) {
            if (s.kind === 'FuncDef')
                this.genFuncDef(s);
        }
        this.emitEAOnInit();
        this.emitEAOnDeinit();
        this.emitEAOnTick(prog);
        return this.lines.join('\n') + '\n';
    }
    // ─── EA-only emitters ───────────────────────────────────────────────
    emitEAProperties() {
        this.emitRaw('#property strict');
        this.emit();
        this.emitRaw('#include <Trade/Trade.mqh>');
        this.emit();
        this.emitRaw('#define MAGIC_NUMBER 202604');
        this.emit();
        this.emitRaw('CTrade trade;');
        this.emit();
    }
    emitEAOnInit() {
        this.emit('// ' + '='.repeat(70));
        this.emit('// LIFECYCLE');
        this.emit('// ' + '='.repeat(70));
        this.emit('int OnInit()');
        this.blockOpen();
        this.emit('trade.SetExpertMagicNumber(MAGIC_NUMBER);');
        this.emit('trade.SetTypeFillingBySymbol(_Symbol);');
        this.emit('g_lastBarTime = 0;');
        this.emit('return(INIT_SUCCEEDED);');
        this.blockClose();
        this.emit();
    }
    emitEAOnDeinit() {
        this.emit('void OnDeinit(const int reason)');
        this.blockOpen();
        this.emit('// TODO Phase 4: clean up chart objects we own');
        this.blockClose();
        this.emit();
    }
    emitEAOnTick(prog) {
        this.emit('void OnTick()');
        this.blockOpen();
        this.emit('// New-bar guard — Pine evaluates once per closed bar.');
        this.emit('datetime barTime = iTime(_Symbol, _Period, 0);');
        this.emit('if(barTime == g_lastBarTime) return;');
        this.emit('g_lastBarTime = barTime;');
        this.emit();
        for (const stmt of prog.statements) {
            if (['TypeDecl', 'FuncDef', 'IndicatorDecl', 'PlotCall', 'PlotShapeCall'].includes(stmt.kind))
                continue;
            if (stmt.kind === 'VarDecl') {
                const d = stmt;
                if (d.value && this.isInputCall(d.value))
                    continue;
                if (d.isVar)
                    continue;
                if (this.isStringConstant(d))
                    continue;
            }
            this.genStmt(stmt);
        }
        this.blockClose();
        this.emit();
    }
    // ─── Strategy helpers (CTrade) ──────────────────────────────────────
    emitStrategyHelpers() {
        this.emit('// ' + '='.repeat(70));
        this.emit('// STRATEGY HELPERS (CTrade)');
        this.emit('// ' + '='.repeat(70));
        this.emitRaw(`double AB_NormalizeLot(double lot)
{
   double minLot  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN);
   double maxLot  = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MAX);
   double stepLot = SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_STEP);
   if(lot <= 0.0) return 0.0;
   if(stepLot > 0) lot = MathFloor(lot / stepLot) * stepLot;
   if(minLot  > 0 && lot < minLot) lot = minLot;
   if(maxLot  > 0 && lot > maxLot) lot = maxLot;
   return NormalizeDouble(lot, 2);
}

double AB_LotForRisk(double riskPct, double entryPrice, double stopPrice)
{
   double dist = MathAbs(entryPrice - stopPrice);
   if(dist <= 0.0) return 0.0;
   double equity     = AccountInfoDouble(ACCOUNT_EQUITY);
   double riskAmount = equity * riskPct / 100.0;
   double tickValue  = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_VALUE);
   double tickSize   = SymbolInfoDouble(_Symbol, SYMBOL_TRADE_TICK_SIZE);
   if(tickValue <= 0.0 || tickSize <= 0.0) return 0.0;
   double lossPerLot = (dist / tickSize) * tickValue;
   if(lossPerLot <= 0.0) return 0.0;
   return AB_NormalizeLot(riskAmount / lossPerLot);
}

ulong AB_FindPosition(string id)
{
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong ticket = PositionGetTicket(i);
      if(ticket == 0) continue;
      if(PositionGetInteger(POSITION_MAGIC) != MAGIC_NUMBER) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      if(id == "" || PositionGetString(POSITION_COMMENT) == id) return ticket;
   }
   return 0;
}

double AB_PositionSize()
{
   double net = 0.0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong t = PositionGetTicket(i);
      if(t == 0) continue;
      if(PositionGetInteger(POSITION_MAGIC) != MAGIC_NUMBER) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      double v = PositionGetDouble(POSITION_VOLUME);
      net += (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY) ? v : -v;
   }
   return net;
}

int AB_OpenTradesCount()
{
   int n = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong t = PositionGetTicket(i);
      if(t == 0) continue;
      if(PositionGetInteger(POSITION_MAGIC) != MAGIC_NUMBER) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      n++;
   }
   return n;
}

bool AB_SelectOurPositionByIndex(int idx)
{
   int seen = 0;
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong t = PositionGetTicket(i);
      if(t == 0) continue;
      if(PositionGetInteger(POSITION_MAGIC) != MAGIC_NUMBER) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      if(seen == idx) return PositionSelectByTicket(t);
      seen++;
   }
   return false;
}

string AB_OpenTradeEntryId(int idx)
{
   return AB_SelectOurPositionByIndex(idx) ? PositionGetString(POSITION_COMMENT) : "";
}

double AB_OpenTradeEntryPrice(int idx)
{
   return AB_SelectOurPositionByIndex(idx) ? PositionGetDouble(POSITION_PRICE_OPEN) : 0.0;
}

double AB_OpenTradeSize(int idx)
{
   if(!AB_SelectOurPositionByIndex(idx)) return 0.0;
   double v = PositionGetDouble(POSITION_VOLUME);
   return (PositionGetInteger(POSITION_TYPE) == POSITION_TYPE_BUY) ? v : -v;
}

void AB_StrategyEntry(string id, int dir, double qty, double limit, double stop)
{
   double rawPrice = (limit > 0)
      ? limit
      : ((dir == ORDER_TYPE_BUY) ? SymbolInfoDouble(_Symbol, SYMBOL_ASK)
                                  : SymbolInfoDouble(_Symbol, SYMBOL_BID));
   double price = NormalizeDouble(rawPrice, _Digits);
   double sl    = (stop > 0) ? NormalizeDouble(stop, _Digits) : 0.0;
   double lot   = AB_NormalizeLot((qty > 0) ? qty : SymbolInfoDouble(_Symbol, SYMBOL_VOLUME_MIN));
   if(lot <= 0.0) return;

   bool useLimit = (limit > 0);
   if(useLimit)
   {
      if(dir == ORDER_TYPE_BUY)  trade.BuyLimit (lot, price, _Symbol, sl, 0.0, ORDER_TIME_GTC, 0, id);
      else                        trade.SellLimit(lot, price, _Symbol, sl, 0.0, ORDER_TIME_GTC, 0, id);
   }
   else
   {
      if(dir == ORDER_TYPE_BUY)  trade.Buy (lot, _Symbol, price, sl, 0.0, id);
      else                        trade.Sell(lot, _Symbol, price, sl, 0.0, id);
   }
}

void AB_StrategyExit(string id, string fromEntry, double stop, double limit)
{
   ulong ticket = AB_FindPosition(fromEntry);
   if(ticket == 0) return;
   if(!PositionSelectByTicket(ticket)) return;

   double curSL = PositionGetDouble(POSITION_SL);
   double curTP = PositionGetDouble(POSITION_TP);
   double sl = (stop  > 0) ? NormalizeDouble(stop,  _Digits) : curSL;
   double tp = (limit > 0) ? NormalizeDouble(limit, _Digits) : curTP;

   // Skip no-op modifications (broker rejects them with "no changes" error).
   if(MathAbs(sl - curSL) < _Point && MathAbs(tp - curTP) < _Point) return;
   trade.PositionModify(ticket, sl, tp);
}

void AB_StrategyClose(string id, double qtyPercent, string comment)
{
   ulong ticket = AB_FindPosition(id);
   if(ticket == 0) return;
   if(qtyPercent <= 0.0 || qtyPercent >= 100.0) { trade.PositionClose(ticket); return; }
   if(!PositionSelectByTicket(ticket)) return;
   double v = AB_NormalizeLot(PositionGetDouble(POSITION_VOLUME) * qtyPercent / 100.0);
   if(v <= 0.0) return;
   trade.PositionClosePartial(ticket, v);
}

void AB_StrategyCloseAll()
{
   for(int i = PositionsTotal() - 1; i >= 0; i--)
   {
      ulong t = PositionGetTicket(i);
      if(t == 0) continue;
      if(PositionGetInteger(POSITION_MAGIC) != MAGIC_NUMBER) continue;
      if(PositionGetString(POSITION_SYMBOL) != _Symbol) continue;
      trade.PositionClose(t);
   }
}`);
        this.emit();
    }
    // ─── Metadata collection ────────────────────────────────────────────
    collectMetadata(prog) {
        for (const stmt of prog.statements) {
            if (stmt.kind === 'TypeDecl')
                this._typeNames.add(stmt.name);
            else if (stmt.kind === 'FuncDef') {
                const fd = stmt;
                this._funcNames.add(fd.name);
                // Detect tuple-returning funcs: body terminates with ExprStmt whose expr is ArrayLit.
                if (fd.body.length) {
                    const last = fd.body[fd.body.length - 1];
                    if (last.kind === 'ExprStmt' && last.expr.kind === 'ArrayLit') {
                        const arr = last.expr;
                        this._tupleReturnFuncs.set(fd.name, arr.elements.length);
                    }
                }
            }
            else if (stmt.kind === 'VarDecl') {
                const d = stmt;
                if (d.isVar)
                    this._varNames.add(d.name);
                this._toplevelNames.add(d.name);
                if (d.value && this.isInputCall(d.value)) {
                    this._inputs.push(d);
                    if (d.value.kind === 'MethodCall')
                        this._inputMethodCalls.set(d.name, d.value);
                }
            }
            else if (stmt.kind === 'Assignment' && stmt.target.kind === 'Identifier') {
                this._toplevelNames.add(stmt.target.name);
            }
            else if (stmt.kind === 'IndicatorDecl') {
                const decl = stmt;
                this.extractIndicatorName(decl);
                if (decl.declKind === 'strategy')
                    this._isStrategy = true;
            }
            if (stmt.kind === 'PlotCall') {
                const title = this.extractPlotTitle(stmt);
                if (title && title.toLowerCase().includes('ma'))
                    this._hasMa500 = true;
            }
        }
    }
    isInputCall(node) {
        if (node.kind === 'MethodCall') {
            const mc = node;
            if (mc.obj.kind === 'Identifier' && mc.obj.name === 'input')
                return true;
        }
        if (node.kind === 'FuncCall') {
            const fc = node;
            return exprToStr(fc.func).startsWith('input.');
        }
        return false;
    }
    extractIndicatorName(node) {
        if (node.args.length && node.args[0].kind === 'StringLit')
            this._indicatorName = node.args[0].value;
        else if (node.kwargs['title']?.kind === 'StringLit')
            this._indicatorName = node.kwargs['title'].value;
    }
    extractPlotTitle(node) {
        if (node.kwargs['title']?.kind === 'StringLit')
            return node.kwargs['title'].value;
        if (node.args.length >= 2 && node.args[1].kind === 'StringLit')
            return node.args[1].value;
        return null;
    }
    // ─── Header ─────────────────────────────────────────────────────────
    emitHeader() {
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
    emitProperties() {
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
    emitInputs(prog) {
        this.emit('// ' + '='.repeat(70));
        this.emit('// INPUTS');
        this.emit('// ' + '='.repeat(70));
        this.emit();
        let currentGroup = '';
        for (const stmt of prog.statements) {
            if (stmt.kind !== 'VarDecl')
                continue;
            const d = stmt;
            if (!d.value || !this.isInputCall(d.value))
                continue;
            const mc = this._inputMethodCalls.get(d.name);
            if (!mc)
                continue;
            const group = this.extractKwargStr(mc, 'group');
            if (group && group !== currentGroup) {
                currentGroup = group;
                this.emit();
                this.emit(`input group "${group}"`);
            }
            const mq5Type = this.inputTypeToMql5(mc.method);
            const mq5Name = this.pineInputNameToMql5(d.name);
            const defaultVal = this.sanitizeInputDefault(this.genInputDefault(mc), mc.method);
            const title = this.extractFirstArgStr(mc) ?? d.name;
            this.emit(`input ${mq5Type} ${mq5Name.padEnd(20)} = ${defaultVal.padEnd(15)};  // ${title}`);
        }
        this.emit();
    }
    inputTypeToMql5(method) {
        const m = {
            bool: 'bool  ', int: 'int   ', float: 'double', string: 'string',
            color: 'color ', source: 'int   ', session: 'string',
        };
        return m[method] ?? 'double';
    }
    pineInputNameToMql5(name) {
        if (name.startsWith('i_')) {
            const rest = name.slice(2);
            return 'Inp' + rest.charAt(0).toUpperCase() + rest.slice(1);
        }
        return 'Inp_' + name;
    }
    genInputDefault(mc) {
        if (mc.args.length)
            return this.genExpr(mc.args[0]);
        if (mc.kwargs['defval'])
            return this.genExpr(mc.kwargs['defval']);
        return '0';
    }
    /** MQL5 `input` defaults must be compile-time constants. Replace function calls
     * and hex literals with safe fallbacks so the file at least parses. */
    sanitizeInputDefault(val, method) {
        const trimmed = val.trim();
        // Hex color literal "#rrggbb" → MQL5 C'r,g,b'
        const hexMatch = trimmed.match(/^"#([0-9a-fA-F]{6})"$/);
        if (hexMatch) {
            const r = parseInt(hexMatch[1].slice(0, 2), 16);
            const g = parseInt(hexMatch[1].slice(2, 4), 16);
            const b = parseInt(hexMatch[1].slice(4, 6), 16);
            return `C'${r},${g},${b}'`;
        }
        // Function call (e.g. AB_ApplyAlpha(...)) is not a compile-time constant.
        if (/[A-Za-z_]\w*\s*\(/.test(trimmed)) {
            if (method === 'color')
                return 'clrGray';
            if (method === 'string' || method === 'session')
                return '""';
            if (method === 'bool')
                return 'false';
            return '0';
        }
        return trimmed;
    }
    extractKwargStr(mc, key) {
        const node = mc.kwargs[key];
        if (node?.kind === 'StringLit')
            return node.value;
        if (node?.kind === 'Identifier')
            return node.name;
        return null;
    }
    extractFirstArgStr(mc) {
        if (mc.args.length >= 2 && mc.args[1].kind === 'StringLit')
            return mc.args[1].value;
        if (mc.kwargs['title']?.kind === 'StringLit')
            return mc.kwargs['title'].value;
        return null;
    }
    // ─── Constants ──────────────────────────────────────────────────────
    emitConstants() {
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
    emitBuffers() {
        if (!this._hasMa500)
            return;
        this.emit('// ' + '='.repeat(70));
        this.emit('// BUFFERS');
        this.emit('// ' + '='.repeat(70));
        this.emit('double MA500Buffer[];');
        this.emit('double MA500Aux[];');
        this.emit();
    }
    // ─── Global state ──────────────────────────────────────────────────
    emitGlobalState(prog) {
        this.emit('// ' + '='.repeat(70));
        this.emit('// GLOBAL STATE');
        this.emit('// ' + '='.repeat(70));
        this.emit(`int    ${this._boxCounterVar}   = 0;`);
        this.emit(`int    ${this._lineCounterVar}  = 0;`);
        this.emit(`int    ${this._labelCounterVar} = 0;`);
        this.emit();
        for (const stmt of prog.statements) {
            if (stmt.kind !== 'VarDecl')
                continue;
            const d = stmt;
            if (!d.isVar)
                continue;
            if (this._typeNames.has(d.name))
                continue;
            if (d.value && this.isInputCall(d.value))
                continue;
            // Skip duplicates of predefined #define constants emitted by emitConstants.
            if (['PHASE_NONE', 'PHASE_BUILDING', 'PHASE_CONFIRMED', 'DIR_UP', 'DIR_DOWN'].includes(d.name))
                continue;
            const mq5Type = this.inferMql5Type(d);
            const mq5Name = this.mql5Name(d.name);
            // Pine native array declaration: `var float[] xs = array.new_float()` or `array.from(...)`
            const arrInfo = this.arrayDeclInfo(d);
            if (arrInfo) {
                this._arrayElemTypes.set(d.name, arrInfo.elem);
                const init = this.arrayInitializerLiteral(d.value);
                const decl = init
                    ? `${arrInfo.elem} ${mq5Name}[] = ${init};`
                    : `${arrInfo.elem} ${mq5Name}[];`;
                this.emit(decl);
                continue;
            }
            const def = this.genVarDefault(d);
            this.emit(`${mq5Type.padEnd(7)} ${mq5Name.padEnd(20)} = ${def};`);
        }
        this.emit();
    }
    // ─── Structs ────────────────────────────────────────────────────────
    genStruct(node) {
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
    emitHelperFunctions() {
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
        this.emitRaw(`// Cached iMA-handle SMA on close. Reuses a single handle per length.
double AB_SMA(int len)
{
   static int handles[];
   static int keys[];
   if(len <= 0) return 0.0;
   int idx = -1;
   int n = ArraySize(keys);
   for(int k = 0; k < n; k++) if(keys[k] == len) { idx = k; break; }
   if(idx < 0)
   {
      int h = iMA(_Symbol, _Period, len, 0, MODE_SMA, PRICE_CLOSE);
      if(h == INVALID_HANDLE) return 0.0;
      ArrayResize(handles, n + 1);
      ArrayResize(keys, n + 1);
      handles[n] = h;
      keys[n] = len;
      idx = n;
   }
   double buf[1];
   if(CopyBuffer(handles[idx], 0, 0, 1, buf) <= 0) return 0.0;
   return buf[0];
}`);
        this.emit();
        this.emitRaw(`// Cached iMA-handle EMA on close.
double AB_EMA(int len)
{
   static int handles[];
   static int keys[];
   if(len <= 0) return 0.0;
   int idx = -1; int n = ArraySize(keys);
   for(int k = 0; k < n; k++) if(keys[k] == len) { idx = k; break; }
   if(idx < 0) {
      int h = iMA(_Symbol, _Period, len, 0, MODE_EMA, PRICE_CLOSE);
      if(h == INVALID_HANDLE) return 0.0;
      ArrayResize(handles, n + 1); ArrayResize(keys, n + 1);
      handles[n] = h; keys[n] = len; idx = n;
   }
   double buf[1];
   if(CopyBuffer(handles[idx], 0, 0, 1, buf) <= 0) return 0.0;
   return buf[0];
}`);
        this.emit();
        this.emitRaw(`// Cached iMA-handle RMA (Wilder's smoothing) on close.
double AB_RMA(int len)
{
   static int handles[];
   static int keys[];
   if(len <= 0) return 0.0;
   int idx = -1; int n = ArraySize(keys);
   for(int k = 0; k < n; k++) if(keys[k] == len) { idx = k; break; }
   if(idx < 0) {
      int h = iMA(_Symbol, _Period, len, 0, MODE_SMMA, PRICE_CLOSE);
      if(h == INVALID_HANDLE) return 0.0;
      ArrayResize(handles, n + 1); ArrayResize(keys, n + 1);
      handles[n] = h; keys[n] = len; idx = n;
   }
   double buf[1];
   if(CopyBuffer(handles[idx], 0, 0, 1, buf) <= 0) return 0.0;
   return buf[0];
}`);
        this.emit();
        this.emitRaw(`// Cached iATR handle.
double AB_ATR(int len)
{
   static int handles[];
   static int keys[];
   if(len <= 0) return 0.0;
   int idx = -1; int n = ArraySize(keys);
   for(int k = 0; k < n; k++) if(keys[k] == len) { idx = k; break; }
   if(idx < 0) {
      int h = iATR(_Symbol, _Period, len);
      if(h == INVALID_HANDLE) return 0.0;
      ArrayResize(handles, n + 1); ArrayResize(keys, n + 1);
      handles[n] = h; keys[n] = len; idx = n;
   }
   double buf[1];
   if(CopyBuffer(handles[idx], 0, 0, 1, buf) <= 0) return 0.0;
   return buf[0];
}`);
        this.emit();
        this.emitRaw(`// ta.crossover/crossunder using close[0] and close[1] approximation.
bool AB_Crossover(double a, double b)
{
   static double prevA = EMPTY_VALUE; static double prevB = EMPTY_VALUE;
   bool res = (prevA != EMPTY_VALUE) && (prevA <= prevB) && (a > b);
   prevA = a; prevB = b;
   return res;
}

bool AB_Crossunder(double a, double b)
{
   static double prevA = EMPTY_VALUE; static double prevB = EMPTY_VALUE;
   bool res = (prevA != EMPTY_VALUE) && (prevA >= prevB) && (a < b);
   prevA = a; prevB = b;
   return res;
}`);
        this.emit();
        this.emitRaw(`// Generic dynamic-array helpers for Pine array.push / array.remove / array.pop.
template<typename T>
void AB_ArrayPush(T &arr[], T val)
{
   int n = ArraySize(arr);
   ArrayResize(arr, n + 1);
   arr[n] = val;
}

template<typename T>
void AB_ArrayRemoveAt(T &arr[], int idx)
{
   int n = ArraySize(arr);
   if(idx < 0 || idx >= n) return;
   for(int k = idx; k < n - 1; k++) arr[k] = arr[k + 1];
   ArrayResize(arr, n - 1);
}

template<typename T>
T AB_ArrayPop(T &arr[])
{
   int n = ArraySize(arr);
   T val;
   if(n <= 0) return val;
   val = arr[n - 1];
   ArrayResize(arr, n - 1);
   return val;
}`);
        this.emit();
        this.emit();
        this.emitRaw(`bool AB_InSession(string sess, string tz)
{
   // sess format: "HHMM-HHMM" (e.g. "0900-1000"). 'tz' is informational only.
   if(StringLen(sess) < 9) return false;
   int startH = (int)StringToInteger(StringSubstr(sess, 0, 2));
   int startM = (int)StringToInteger(StringSubstr(sess, 2, 2));
   int endH   = (int)StringToInteger(StringSubstr(sess, 5, 2));
   int endM   = (int)StringToInteger(StringSubstr(sess, 7, 2));
   MqlDateTime dt;
   TimeToStruct(TimeCurrent(), dt);
   int now    = dt.hour * 60 + dt.min;
   int startV = startH * 60 + startM;
   int endV   = endH   * 60 + endM;
   if(startV <= endV) return (now >= startV && now < endV);
   // session crosses midnight
   return (now >= startV || now < endV);
}`);
        this.emit();
    }
    // ─── Drawing helpers ────────────────────────────────────────────────
    emitDrawingHelpers() {
        this.emit('// ' + '='.repeat(70));
        this.emit('// DRAWING HELPERS');
        this.emit('// ' + '='.repeat(70));
        this.emit();
        this.emitRaw(`string AB_CreateBox(string name, datetime t1, double price1,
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
      return name;
   }
   ObjectSetInteger(0, name, OBJPROP_TIME, 0, t1);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 0, price1);
   ObjectSetInteger(0, name, OBJPROP_TIME, 1, t2);
   ObjectSetDouble(0, name, OBJPROP_PRICE, 1, price2);
   ObjectSetInteger(0, name, OBJPROP_COLOR, brdCol);
   ObjectSetInteger(0, name, OBJPROP_BGCOLOR, bgCol);
   return name;
}`);
        this.emit();
        this.emitRaw(`string AB_CreateLine(string name, datetime t1, double price1,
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
   return name;
}`);
        this.emit();
        this.emitRaw(`string AB_CreateLabel(string name, datetime t, double price, string text,
                     color clr, ENUM_ANCHOR_POINT anchor = ANCHOR_LOWER)
{
   if(ObjectFind(0, name) >= 0) ObjectDelete(0, name);
   ObjectCreate(0, name, OBJ_TEXT, 0, t, price);
   ObjectSetString(0, name, OBJPROP_TEXT, text);
   ObjectSetInteger(0, name, OBJPROP_COLOR, clr);
   ObjectSetInteger(0, name, OBJPROP_FONTSIZE, 7);
   ObjectSetInteger(0, name, OBJPROP_ANCHOR, anchor);
   ObjectSetInteger(0, name, OBJPROP_SELECTABLE, false);
   return name;
}`);
        this.emit();
        this.emitRaw(`void AB_DeleteObject(string name)
{
   if(ObjectFind(0, name) >= 0)
      ObjectDelete(0, name);
}`);
        this.emit();
    }
    // ─── Tuple-return structs ────────────────────────────────────────────────
    emitTupleStructs() {
        if (this._tupleReturnFuncs.size === 0)
            return;
        this.emit('// ' + '='.repeat(70));
        this.emit('// TUPLE-RETURN STRUCTS');
        this.emit('// ' + '='.repeat(70));
        for (const [name, arity] of this._tupleReturnFuncs) {
            this.emit(`struct AB_T_${name}`);
            this.blockOpen();
            for (let i = 0; i < arity; i++)
                this.emit(`double e${i};`);
            this.blockClose(true);
        }
        this.emit();
    }
    // ─── User functions ─────────────────────────────────────────────────
    genFuncDef(node) {
        const retType = this.inferFuncReturnType(node);
        const tupleArity = this._tupleReturnFuncs.get(node.name);
        const params = node.params.map(([name, hint]) => {
            const t = hint ? this.pineTypeToMql5(hint) : 'double';
            return `${t} ${this.mql5Name(name)}`;
        }).join(', ');
        // Set scope flags so genExpr routes series builtins through iHigh/iLow/...
        const savedInFunc = this._inFuncDef;
        const savedParams = this._currentFuncParams;
        this._inFuncDef = true;
        this._currentFuncParams = new Set(node.params.map(([n]) => n));
        this.emit(`${retType} ${node.name}(${params})`);
        this.blockOpen();
        if (tupleArity) {
            // Body without the trailing ArrayLit ExprStmt; we'll emit it as a struct return.
            const bodyMinus = node.body.slice(0, -1);
            for (const s of bodyMinus)
                this.genStmt(s);
            const last = node.body[node.body.length - 1];
            const arr = last.expr;
            this.emit(`${retType} _r;`);
            arr.elements.forEach((el, i) => {
                this.emit(`_r.e${i} = ${this.genExpr(el)};`);
            });
            this.emit('return _r;');
        }
        else if (this._returnableFuncs.has(node.name)) {
            this.emitFuncBodyAsReturning(node.body);
        }
        else {
            for (const s of node.body)
                this.genStmt(s);
            // Legacy: if last stmt was simple ExprStmt convert to return.
            if (retType !== 'void' && node.body.length && node.body[node.body.length - 1].kind === 'ExprStmt') {
                const lastLine = this.lines.pop();
                this.emit(`return ${lastLine.trim().replace(/;$/, '')};`);
            }
        }
        this.blockClose();
        this.emit();
        this._inFuncDef = savedInFunc;
        this._currentFuncParams = savedParams;
    }
    /** Emit a function body where the terminal expression of every branch becomes a return. */
    emitFuncBodyAsReturning(stmts) {
        if (!stmts.length)
            return;
        for (let i = 0; i < stmts.length - 1; i++)
            this.genStmt(stmts[i]);
        const last = stmts[stmts.length - 1];
        if (last.kind === 'ExprStmt') {
            this.emit(`return ${this.genExpr(last.expr)};`);
        }
        else if (last.kind === 'IfStmt') {
            this.emitIfStmtReturning(last);
        }
        else if (last.kind === 'SwitchStmt') {
            this.emitSwitchReturning(last);
        }
        else {
            this.genStmt(last);
        }
    }
    emitSwitchReturning(node) {
        if (node.expr) {
            const valType = this.inferTypeFromExpr(node.expr);
            this.emit(`${valType} _sw_val = ${this.genExpr(node.expr)};`);
        }
        let first = true;
        for (const [cond, body] of node.cases) {
            if (cond === null) {
                this.emit('else');
            }
            else if (node.expr) {
                this.emit(first ? `if(_sw_val == ${this.genExpr(cond)})` : `else if(_sw_val == ${this.genExpr(cond)})`);
                first = false;
            }
            else {
                this.emit(first ? `if(${this.genExpr(cond)})` : `else if(${this.genExpr(cond)})`);
                first = false;
            }
            this.blockOpen();
            this.emitFuncBodyAsReturning(body);
            this.blockClose();
        }
    }
    emitIfStmtReturning(node) {
        this.emit(`if(${this.genExpr(node.cond)})`);
        this.blockOpen();
        this.emitFuncBodyAsReturning(node.body);
        this.blockClose();
        for (const [c, b] of node.elseifClauses) {
            this.emit(`else if(${this.genExpr(c)})`);
            this.blockOpen();
            this.emitFuncBodyAsReturning(b);
            this.blockClose();
        }
        if (node.elseBody.length) {
            this.emit('else');
            this.blockOpen();
            this.emitFuncBodyAsReturning(node.elseBody);
            this.blockClose();
        }
    }
    inferFuncReturnType(node) {
        if (this._tupleReturnFuncs.has(node.name))
            return `AB_T_${node.name}`;
        const cached = this._returnableFuncs.get(node.name);
        if (cached)
            return cached;
        if (!node.body.length)
            return 'void';
        const last = node.body[node.body.length - 1];
        if (last.kind === 'ExprStmt') {
            const e = last.expr;
            if (isVoidExpr(e))
                return 'void';
            const t = inferExprMql5Type(e);
            this._returnableFuncs.set(node.name, t);
            return t;
        }
        if (last.kind === 'IfStmt' && allBranchesTerminateWithExpr([last])) {
            const term = terminalExpr([last]);
            const t = term ? inferExprMql5Type(term) : 'double';
            this._returnableFuncs.set(node.name, t);
            return t;
        }
        if (last.kind === 'SwitchStmt' && allBranchesTerminateWithExpr([last])) {
            const term = terminalExpr([last]);
            const t = term ? inferExprMql5Type(term) : 'double';
            this._returnableFuncs.set(node.name, t);
            return t;
        }
        return 'void';
    }
    // ─── OnInit ─────────────────────────────────────────────────────────
    emitOnInit() {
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
    emitOnDeinit() {
        this.emit('//+------------------------------------------------------------------+');
        this.emit('void OnDeinit(const int reason)');
        this.blockOpen();
        this.emit('ObjectsDeleteAll(0, "AB_");');
        this.blockClose();
        this.emit();
    }
    // ─── OnCalculate ────────────────────────────────────────────────────
    emitOnCalculate(prog) {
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
            if (['TypeDecl', 'FuncDef', 'IndicatorDecl', 'PlotCall', 'PlotShapeCall'].includes(stmt.kind))
                continue;
            if (stmt.kind === 'VarDecl') {
                const d = stmt;
                if (d.value && this.isInputCall(d.value))
                    continue;
                if (d.isVar)
                    continue;
                if (this.isStringConstant(d))
                    continue;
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
    genStmt(node) {
        switch (node.kind) {
            case 'VarDecl': return this.genVarDecl(node);
            case 'Assignment': return this.genAssignment(node);
            case 'IfStmt': return this.genIf(node);
            case 'ForStmt': return this.genFor(node);
            case 'WhileStmt': return this.genWhile(node);
            case 'SwitchStmt': return this.genSwitch(node);
            case 'BreakStmt': return this.emit('break;');
            case 'ContinueStmt': return this.emit('continue;');
            case 'ExprStmt': return this.emit(`${this.genExpr(node.expr)};`);
            case 'TupleUnpack': return this.genTupleUnpack(node);
        }
    }
    genVarDecl(node) {
        const mq5Type = this.inferMql5Type(node);
        const name = this.mql5Name(node.name);
        const val = node.value ? this.genExpr(node.value) : this.mql5DefaultForType(mq5Type);
        this.emit(`${mq5Type} ${name} = ${val};`);
    }
    genAssignment(node) {
        const target = this.genExpr(node.target);
        const value = this.genExpr(node.value);
        const op = node.op === ':=' ? '=' : node.op;
        this.emit(`${target} ${op} ${value};`);
    }
    genIf(node) {
        this.emit(`if(${this.genExpr(node.cond)})`);
        this.blockOpen();
        for (const s of node.body)
            this.genStmt(s);
        this.blockClose();
        for (const [c, b] of node.elseifClauses) {
            this.emit(`else if(${this.genExpr(c)})`);
            this.blockOpen();
            for (const s of b)
                this.genStmt(s);
            this.blockClose();
        }
        if (node.elseBody.length) {
            this.emit('else');
            this.blockOpen();
            for (const s of node.elseBody)
                this.genStmt(s);
            this.blockClose();
        }
    }
    genFor(node) {
        const v = this.mql5Name(node.var);
        const start = this.genExpr(node.start);
        const end = this.genExpr(node.end);
        const step = node.step ? this.genExpr(node.step) : '1';
        this.emit(`for(int ${v} = ${start}; ${v} <= ${end}; ${v} += ${step})`);
        this.blockOpen();
        for (const s of node.body)
            this.genStmt(s);
        this.blockClose();
    }
    genWhile(node) {
        this.emit(`while(${this.genExpr(node.cond)})`);
        this.blockOpen();
        for (const s of node.body)
            this.genStmt(s);
        this.blockClose();
    }
    genSwitch(node) {
        if (node.expr) {
            const valType = this.inferTypeFromExpr(node.expr);
            this.emit(`${valType} _sw_val = ${this.genExpr(node.expr)};`);
        }
        let first = true;
        for (const [cond, body] of node.cases) {
            if (cond === null) {
                this.emit('else');
            }
            else if (node.expr) {
                this.emit(first ? `if(_sw_val == ${this.genExpr(cond)})` : `else if(_sw_val == ${this.genExpr(cond)})`);
                first = false;
            }
            else {
                this.emit(first ? `if(${this.genExpr(cond)})` : `else if(${this.genExpr(cond)})`);
                first = false;
            }
            this.blockOpen();
            for (const s of body)
                this.genStmt(s);
            this.blockClose();
        }
    }
    genTupleUnpack(node) {
        // If RHS is a call to a function (known tuple func or external), expand via struct.
        if (node.value.kind === 'FuncCall') {
            const fc = node.value;
            const fname = exprToStr(fc.func);
            const isKnown = this._tupleReturnFuncs.has(fname);
            // For unknown funcs (declared in another translation unit), assume `AB_T_<fname>` struct exists.
            if (isKnown || /^[A-Za-z_][A-Za-z0-9_]*$/.test(fname)) {
                const callExpr = this.genExpr(node.value);
                const tmp = `_tup_${this._tupleCounter++}`;
                this.emit(`AB_T_${fname} ${tmp} = ${callExpr};`);
                node.names.forEach((n, i) => {
                    this.emit(`double ${this.mql5Name(n)} = ${tmp}.e${i};`);
                });
                return;
            }
        }
        const val = this.genExpr(node.value);
        this.emit(`// TODO: tuple unpack \u2014 ${node.names.join(', ')} = ${val}`);
        for (let i = 0; i < node.names.length; i++) {
            this.emit(`// double ${this.mql5Name(node.names[i])} = ???;  // element [${i}]`);
        }
    }
    _tupleCounter = 0;
    // ─── Expressions ────────────────────────────────────────────────────
    genExpr(node) {
        switch (node.kind) {
            case 'NumberLit': {
                const n = node;
                return n.isInt ? String(Math.trunc(n.value)) : String(n.value);
            }
            case 'StringLit': return `"${node.value}"`;
            case 'BoolLit': return node.value ? 'true' : 'false';
            case 'NaLit': return 'EMPTY_VALUE';
            case 'ArrayLit': {
                const els = node.elements.map(e => this.genExpr(e)).join(', ');
                return `/* [${els}] */`;
            }
            case 'Identifier': {
                const name = node.name;
                // Strategy/EA mode: no &high[] arrays in OnTick scope.
                if (this._isStrategy) {
                    const fn = this._eaSeriesFn(name);
                    if (fn)
                        return `${fn}(_Symbol, _Period, 0)`;
                    if (name === 'bar_index')
                        return 'Bars(_Symbol, _Period) - 1';
                }
                // Inside user FuncDef bodies (indicator or EA): no `i` and no array params.
                if (this._inFuncDef && SERIES_BUILTINS.has(name) && !this._currentFuncParams.has(name)) {
                    const fn = this._eaSeriesFn(name);
                    if (fn)
                        return `${fn}(_Symbol, _Period, 0)`;
                }
                if (this._inFuncDef && name === 'bar_index' && !this._currentFuncParams.has(name)) {
                    return 'Bars(_Symbol, _Period) - 1';
                }
                // Indicator OnCalculate scope: naked series builtin -> `high[i]` etc.
                if (!this._isStrategy && !this._inFuncDef && SERIES_BUILTINS.has(name)) {
                    return `${name}[i]`;
                }
                if (!this._isStrategy && !this._inFuncDef && name === 'bar_index') {
                    return 'i';
                }
                if (!this._isStrategy && !this._inFuncDef && name === 'last_bar_index') {
                    return '(rates_total - 1)';
                }
                return this.mql5Name(name);
            }
            case 'DotAccess': return this.translateDotAccess(node);
            case 'IndexAccess': {
                const ia = node;
                const objName = exprToStr(ia.obj);
                // Pine `bar_index[N]` -> bar_index minus N.
                if (objName === 'bar_index') {
                    if (this._isStrategy || this._inFuncDef) {
                        return `(Bars(_Symbol, _Period) - 1 - (${this.genExpr(ia.index)}))`;
                    }
                    return `(i - (${this.genExpr(ia.index)}))`;
                }
                // Pine native arrays declared at module scope: `arr[i]` -> `arr[i]` (direct).
                if (this._arrayElemTypes.has(objName)) {
                    return `${objName}[${this.genExpr(ia.index)}]`;
                }
                if (this._isStrategy) {
                    const fn = this._eaSeriesFn(objName);
                    if (fn)
                        return `${fn}(_Symbol, _Period, ${this.genExpr(ia.index)})`;
                }
                // Inside user FuncDef bodies: route series builtins to iHigh/iLow/...
                if (this._inFuncDef && SERIES_BUILTINS.has(objName) && !this._currentFuncParams.has(objName)) {
                    const fn = this._eaSeriesFn(objName);
                    if (fn)
                        return `${fn}(_Symbol, _Period, ${this.genExpr(ia.index)})`;
                }
                // Indicator OnCalculate scope: `low[N]` -> `low[i - (N)]` directly (no nested [i]).
                if (!this._isStrategy && !this._inFuncDef && SERIES_BUILTINS.has(objName)) {
                    return `${objName}[i - (${this.genExpr(ia.index)})]`;
                }
                return `${this.genExpr(ia.obj)}[i - (${this.genExpr(ia.index)})]`;
            }
            case 'FuncCall': return this.genFuncCall(node);
            case 'MethodCall': return this.genMethodCall(node);
            case 'UnaryOp': {
                const u = node;
                const op = this.genExpr(u.operand);
                return u.op === 'not' ? `!${op}` : `(${u.op}${op})`;
            }
            case 'BinOp': {
                const b = node;
                const left = this.genExpr(b.left);
                const right = this.genExpr(b.right);
                let op = b.op;
                if (op === 'and')
                    op = '&&';
                else if (op === 'or')
                    op = '||';
                return `(${left} ${op} ${right})`;
            }
            case 'TernaryOp': {
                const t = node;
                return `(${this.genExpr(t.cond)} ? ${this.genExpr(t.thenVal)} : ${this.genExpr(t.elseVal)})`;
            }
            case 'SwitchStmt': return this.genSwitchExpr(node);
            case 'IfStmt': return this.genIfExpr(node);
            default: return `/* UNKNOWN: ${node.kind} */`;
        }
    }
    // ─── Dot access translation ─────────────────────────────────────────
    translateDotAccess(node) {
        const obj = exprToStr(node.obj);
        const member = node.member;
        if (obj === 'color') {
            const colorMap = {
                purple: "C'128,0,128'", blue: 'clrBlue', gray: 'clrGray', red: 'clrRed',
                green: 'clrGreen', yellow: 'clrYellow', white: 'clrWhite', black: 'clrBlack',
                orange: 'clrOrange', aqua: 'clrAqua', lime: 'clrLime', silver: 'clrSilver',
                teal: 'clrTeal', navy: 'clrNavy', maroon: 'clrMaroon', fuchsia: 'clrMagenta',
            };
            if (colorMap[member])
                return colorMap[member];
            if (member === 'new')
                return 'AB_ApplyAlpha';
            return `clr${member.charAt(0).toUpperCase()}${member.slice(1)}`;
        }
        if (obj === 'line') {
            const styleMap = {
                style_solid: 'STYLE_SOLID', style_dashed: 'STYLE_DASH', style_dotted: 'STYLE_DOT',
            };
            if (styleMap[member])
                return styleMap[member];
        }
        if (obj === 'label')
            return `/* label.${member} */`;
        if (obj === 'barstate') {
            if (this._isStrategy) {
                const bm = {
                    islast: 'true', isfirst: 'false', isconfirmed: 'true',
                    isnew: 'true', isrealtime: 'true',
                };
                return bm[member] ?? `/* barstate.${member} */`;
            }
            const bm = {
                islast: '(i == rates_total - 1)', isfirst: '(i == 0)',
                isconfirmed: 'true', isnew: '(i > prev_calculated - 1)', isrealtime: 'false',
            };
            return bm[member] ?? `/* barstate.${member} */`;
        }
        if (obj === 'math') {
            const mm = {
                abs: 'MathAbs', max: 'MathMax', min: 'MathMin', round: 'MathRound',
                floor: 'MathFloor', ceil: 'MathCeil', sqrt: 'MathSqrt', pow: 'MathPow',
                log: 'MathLog', log10: 'MathLog10',
            };
            return mm[member] ?? `Math${member.charAt(0).toUpperCase()}${member.slice(1)}`;
        }
        if (obj === 'strategy') {
            const sm = {
                long: 'ORDER_TYPE_BUY',
                short: 'ORDER_TYPE_SELL',
                position_size: 'AB_PositionSize()',
                opentrades: 'AB_OpenTradesCount()',
                equity: 'AccountInfoDouble(ACCOUNT_EQUITY)',
                initial_capital: 'AccountInfoDouble(ACCOUNT_BALANCE)',
                netprofit: '(AccountInfoDouble(ACCOUNT_EQUITY) - AccountInfoDouble(ACCOUNT_BALANCE))',
            };
            return sm[member] ?? `/* strategy.${member} */`;
        }
        return `${this.mql5Name(obj)}.${member}`;
    }
    // ─── Function calls ─────────────────────────────────────────────────
    genFuncCall(node) {
        const funcStr = exprToStr(node.func);
        const args = node.args.map(a => this.genExpr(a));
        const kwargs = Object.fromEntries(Object.entries(node.kwargs).map(([k, v]) => [k, this.genExpr(v)]));
        if (funcStr === 'ta.sma') {
            const len = args[1] ?? '14';
            return `AB_SMA((int)(${len}))`;
        }
        if (funcStr === 'ta.ema') {
            const len = args[1] ?? '14';
            return `AB_EMA((int)(${len}))`;
        }
        if (funcStr === 'ta.rma') {
            const len = args[1] ?? '14';
            return `AB_RMA((int)(${len}))`;
        }
        if (funcStr === 'ta.atr') {
            const len = args[0] ?? '14';
            return `AB_ATR((int)(${len}))`;
        }
        if (funcStr === 'ta.crossover')
            return `AB_Crossover(${args[0] ?? '0'}, ${args[1] ?? '0'})`;
        if (funcStr === 'ta.crossunder')
            return `AB_Crossunder(${args[0] ?? '0'}, ${args[1] ?? '0'})`;
        if (funcStr === 'ta.pivothigh')
            return `AB_IsSwingHigh(high, i, ${args[1] ?? '1'}, rates_total)`;
        if (funcStr === 'ta.pivotlow')
            return `AB_IsSwingLow(low, i, ${args[1] ?? '1'}, rates_total)`;
        if (funcStr === 'ta.change') {
            const src = args[0] ?? 'close[i]';
            return `(${src} - ${src.replace('[i]', '[i-1]')})`;
        }
        if (funcStr === 'nz')
            return `AB_nz(${args[0] ?? '0'}, ${args[1] ?? '0.0'})`;
        if (funcStr === 'na')
            return `(${args[0] ?? '0'} == EMPTY_VALUE)`;
        if (funcStr === 'time') {
            // Pine `time(timeframe.period, sess, tz)` → bool session test.
            // Pine `time("D")` or `time(timeframe.period)` → datetime of current bar.
            if (args.length >= 2) {
                const sess = args[1] ?? '""';
                const tz = args[2] ?? '"UTC"';
                return `AB_InSession(${sess}, ${tz})`;
            }
            return 'iTime(_Symbol, _Period, 0)';
        }
        if (funcStr.startsWith('math.')) {
            const fname = funcStr.split('.').pop();
            return `Math${fname.charAt(0).toUpperCase()}${fname.slice(1)}(${args.join(', ')})`;
        }
        if (funcStr === 'color.new')
            return `AB_ApplyAlpha(${args[0] ?? 'clrWhite'}, ${args[1] ?? '0'})`;
        // ── strategy.* → CTrade-backed helpers ──────────────────────────
        if (funcStr === 'strategy.entry') {
            const id = args[0] ?? '""';
            const dir = args[1] ?? 'ORDER_TYPE_BUY';
            const qty = kwargs['xc_qty'] ?? kwargs['qty'] ?? args[2] ?? '0';
            const limit = kwargs['limit'] ?? '0';
            const stop = kwargs['stop'] ?? '0';
            return `AB_StrategyEntry(${id}, ${dir}, ${qty}, ${limit}, ${stop})`;
        }
        if (funcStr === 'strategy.exit') {
            const id = args[0] ?? '""';
            const fromEntry = kwargs['from_entry'] ?? '""';
            const stop = kwargs['stop'] ?? '0';
            const limit = kwargs['limit'] ?? '0';
            return `AB_StrategyExit(${id}, ${fromEntry}, ${stop}, ${limit})`;
        }
        if (funcStr === 'strategy.close') {
            const id = args[0] ?? '""';
            const qtyPct = kwargs['qty_percent'] ?? '100.0';
            const comment = kwargs['comment'] ?? '""';
            return `AB_StrategyClose(${id}, ${qtyPct}, ${comment})`;
        }
        if (funcStr === 'strategy.close_all')
            return 'AB_StrategyCloseAll()';
        if (funcStr === 'strategy.cancel')
            return `/* strategy.cancel(${args[0] ?? ''}) — pending orders not yet supported */`;
        if (funcStr === 'strategy.opentrades.entry_id')
            return `AB_OpenTradeEntryId(${args[0] ?? '0'})`;
        if (funcStr === 'strategy.opentrades.entry_price')
            return `AB_OpenTradeEntryPrice(${args[0] ?? '0'})`;
        if (funcStr === 'strategy.opentrades.size')
            return `AB_OpenTradeSize(${args[0] ?? '0'})`;
        if (['box.new', 'box_mod.new'].includes(funcStr))
            return this.genBoxNew(args, kwargs);
        if (funcStr.startsWith('box.set_') || funcStr.startsWith('box_mod.set_'))
            return this.genBoxSet(args, kwargs, funcStr.split('set_').pop());
        if (['box.delete', 'box_mod.delete'].includes(funcStr))
            return `AB_DeleteObject(${args[0] ?? ''})`;
        if (['line.new', 'line_mod.new'].includes(funcStr))
            return this.genLineNew(args, kwargs);
        if (funcStr.startsWith('line.set_') || funcStr.startsWith('line_mod.set_'))
            return this.genLineSet(args, kwargs, funcStr.split('set_').pop());
        if (['line.delete', 'line_mod.delete'].includes(funcStr))
            return `AB_DeleteObject(${args[0] ?? ''})`;
        if (['label.new', 'label_mod.new'].includes(funcStr))
            return this.genLabelNew(args, kwargs);
        if (['label.delete', 'label_mod.delete'].includes(funcStr))
            return `AB_DeleteObject(${args[0] ?? ''})`;
        if (funcStr.startsWith('array.') || funcStr.startsWith('array_mod.'))
            return this.genArrayCall(funcStr, args);
        if (['str.tostring', 'str_mod.tostring'].includes(funcStr))
            return `(string)(${args[0] ?? '0'})`;
        const baseName = funcStr.split('.').pop();
        if (this._funcNames.has(baseName))
            return `${baseName}(${args.join(', ')})`;
        return `/* ${funcStr}(${args.join(', ')}) */`;
    }
    genMethodCall(node) {
        const obj = this.genExpr(node.obj);
        const objStr = exprToStr(node.obj);
        const args = node.args.map(a => this.genExpr(a));
        if (objStr === 'input' && ['bool', 'int', 'float', 'string', 'color', 'source', 'session'].includes(node.method))
            return `/* input.${node.method}() — see inputs section */`;
        if (node.method === 'new' && this._typeNames.has(objStr))
            return `/* ${objStr}::new(${args.join(', ')}) */`;
        // Pine `array.X(arr, ...)` MethodCall form → delegate to genArrayCall.
        if (objStr === 'array' || objStr === 'array_mod') {
            return this.genArrayCall(`${objStr}.${node.method}`, args);
        }
        // Drawing methods → delegate to func call
        if (['new', 'delete', 'set_right', 'set_top', 'set_bottom', 'set_left',
            'set_bgcolor', 'set_border_color', 'set_xy1', 'set_xy2', 'set_x2',
            'set_x1', 'set_y1', 'set_y2',
            'set_color', 'set_style'].includes(node.method)) {
            const funcStr = `${objStr}.${node.method}`;
            return this.genFuncCall({
                kind: 'FuncCall', func: { kind: 'Identifier', name: funcStr, line: 0, col: 0 },
                args: node.args, kwargs: node.kwargs, line: 0, col: 0,
            });
        }
        // Namespaced calls (strategy.*, ta.*, math.*, color.*, str.*) → route through genFuncCall
        if (['strategy', 'ta', 'math', 'color', 'str'].includes(objStr)) {
            const funcStr = `${objStr}.${node.method}`;
            return this.genFuncCall({
                kind: 'FuncCall', func: { kind: 'Identifier', name: funcStr, line: 0, col: 0 },
                args: node.args, kwargs: node.kwargs, line: 0, col: 0,
            });
        }
        if (['push', 'get', 'set', 'remove', 'size', 'clear'].includes(node.method))
            return this.genArrayMethod(obj, node.method, args);
        return `${obj}.${node.method}(${args.join(', ')})`;
    }
    // ─── Box / Line / Label helpers ─────────────────────────────────────
    genBoxNew(args, kwargs) {
        const left = kwargs['left'] ?? args[0] ?? 'time[i]';
        const top = kwargs['top'] ?? args[1] ?? '0';
        const right = kwargs['right'] ?? args[2] ?? 'time[i]';
        const bottom = kwargs['bottom'] ?? args[3] ?? '0';
        const borderColor = kwargs['border_color'] ?? args[4] ?? 'clrGray';
        const bgcolor = kwargs['bgcolor'] ?? args[5] ?? 'clrGray';
        return `AB_CreateBox(StringFormat("AB_box_%d", ${this._boxCounterVar}++), ${left}, ${top}, ${right}, ${bottom}, ${bgcolor}, ${borderColor})`;
    }
    genBoxSet(args, _kwargs, prop) {
        const objName = args[0] ?? '""';
        const val = args[1] ?? '0';
        const propMap = {
            right: 'OBJPROP_TIME', top: 'OBJPROP_PRICE', bottom: 'OBJPROP_PRICE',
            left: 'OBJPROP_TIME', bgcolor: 'OBJPROP_BGCOLOR', border_color: 'OBJPROP_COLOR',
        };
        const mq5Prop = propMap[prop] ?? `/* ${prop} */`;
        if (prop === 'right' || prop === 'left')
            return `ObjectSetInteger(0, ${objName}, ${mq5Prop}, 1, ${val})`;
        if (prop === 'top')
            return `ObjectSetDouble(0, ${objName}, ${mq5Prop}, 0, ${val})`;
        if (prop === 'bottom')
            return `ObjectSetDouble(0, ${objName}, ${mq5Prop}, 1, ${val})`;
        return `ObjectSetInteger(0, ${objName}, ${mq5Prop}, ${val})`;
    }
    genLineNew(args, kwargs) {
        const x1 = kwargs['x1'] ?? args[0] ?? 'time[i]';
        const y1 = kwargs['y1'] ?? args[1] ?? '0';
        const x2 = kwargs['x2'] ?? args[2] ?? 'time[i]';
        const y2 = kwargs['y2'] ?? args[3] ?? '0';
        const clr = kwargs['color'] ?? args[4] ?? 'clrGray';
        const style = kwargs['style'] ?? args[5] ?? 'STYLE_DASH';
        const width = kwargs['width'] ?? args[6] ?? '1';
        return `AB_CreateLine(StringFormat("AB_line_%d", ${this._lineCounterVar}++), ${x1}, ${y1}, ${x2}, ${y2}, ${clr}, ${style}, ${width})`;
    }
    genLineSet(args, _kwargs, prop) {
        const objName = args[0] ?? '""';
        if (prop === 'xy1') {
            const x = args[1] ?? 'time[i]', y = args[2] ?? '0';
            return `ObjectSetInteger(0, ${objName}, OBJPROP_TIME, 0, ${x}); ObjectSetDouble(0, ${objName}, OBJPROP_PRICE, 0, ${y})`;
        }
        if (prop === 'xy2') {
            const x = args[1] ?? 'time[i]', y = args[2] ?? '0';
            return `ObjectSetInteger(0, ${objName}, OBJPROP_TIME, 1, ${x}); ObjectSetDouble(0, ${objName}, OBJPROP_PRICE, 1, ${y})`;
        }
        if (prop === 'x2')
            return `ObjectSetInteger(0, ${objName}, OBJPROP_TIME, 1, ${args[1] ?? 'time[i]'})`;
        if (prop === 'color')
            return `ObjectSetInteger(0, ${objName}, OBJPROP_COLOR, ${args[1] ?? 'clrGray'})`;
        if (prop === 'style')
            return `ObjectSetInteger(0, ${objName}, OBJPROP_STYLE, ${args[1] ?? 'STYLE_DASH'})`;
        return `/* line.set_${prop} */`;
    }
    genLabelNew(args, kwargs) {
        const x = kwargs['x'] ?? args[0] ?? 'time[i]';
        const y = kwargs['y'] ?? args[1] ?? '0';
        const text = kwargs['text'] ?? args[2] ?? '""';
        const clr = kwargs['color'] ?? kwargs['textcolor'] ?? 'clrWhite';
        return `AB_CreateLabel(StringFormat("AB_lbl_%d", ${this._labelCounterVar}++), ${x}, ${y}, ${text}, ${clr})`;
    }
    // ─── Array helpers ──────────────────────────────────────────────────
    genArrayCall(funcStr, args) {
        const method = funcStr.split('.').pop();
        const a = args[0] ?? 'arr';
        if (method.startsWith('new_'))
            return `/* ${funcStr}() — array initialised in declaration */`;
        if (method === 'from')
            return `{ ${args.join(', ')} }`;
        if (method === 'push')
            return `AB_ArrayPush(${a}, ${args[1] ?? '0'})`;
        if (method === 'remove')
            return `AB_ArrayRemoveAt(${a}, ${args[1] ?? '0'})`;
        if (method === 'get')
            return `${a}[${args[1] ?? '0'}]`;
        if (method === 'set')
            return `${a}[${args[1] ?? '0'}] = ${args[2] ?? '0'}`;
        if (method === 'size')
            return `ArraySize(${a})`;
        if (method === 'last')
            return `${a}[ArraySize(${a}) - 1]`;
        if (method === 'first')
            return `${a}[0]`;
        if (method === 'clear')
            return `ArrayResize(${a}, 0)`;
        if (method === 'pop')
            return `AB_ArrayPop(${a})`;
        return `/* ${funcStr}(${args.join(', ')}) */`;
    }
    genArrayMethod(obj, method, args) {
        if (method === 'push')
            return `AB_ArrayPush(${obj}, ${args[0] ?? '0'})`;
        if (method === 'remove')
            return `AB_ArrayRemoveAt(${obj}, ${args[0] ?? '0'})`;
        if (method === 'get')
            return `${obj}[${args[0] ?? '0'}]`;
        if (method === 'set')
            return `${obj}[${args[0] ?? '0'}] = ${args[1] ?? '0'}`;
        if (method === 'size')
            return `ArraySize(${obj})`;
        if (method === 'last')
            return `${obj}[ArraySize(${obj}) - 1]`;
        if (method === 'first')
            return `${obj}[0]`;
        if (method === 'clear')
            return `ArrayResize(${obj}, 0)`;
        return `${obj}.${method}(${args.join(', ')})`;
    }
    // ─── Switch/If as expression ────────────────────────────────────────
    genSwitchExpr(node) {
        if (!node.cases.length)
            return '0';
        const caseExpr = (idx) => {
            if (idx >= node.cases.length)
                return '0';
            const [cond, body] = node.cases[idx];
            let val = '0';
            if (body.length) {
                const last = body[body.length - 1];
                val = last.kind === 'ExprStmt' ? this.genExpr(last.expr) : '0';
            }
            if (cond === null)
                return val;
            const rest = caseExpr(idx + 1);
            const condStr = node.expr
                ? `${this.genExpr(node.expr)} == ${this.genExpr(cond)}`
                : this.genExpr(cond);
            return `(${condStr} ? ${val} : ${rest})`;
        };
        return caseExpr(0);
    }
    genIfExpr(node) {
        const cond = this.genExpr(node.cond);
        let thenVal = '0';
        if (node.body.length) {
            const last = node.body[node.body.length - 1];
            thenVal = last.kind === 'ExprStmt' ? this.genExpr(last.expr) : '0';
        }
        let elseVal = '0';
        if (node.elseBody.length) {
            const last = node.elseBody[node.elseBody.length - 1];
            elseVal = last.kind === 'ExprStmt' ? this.genExpr(last.expr) : '0';
        }
        return `(${cond} ? ${thenVal} : ${elseVal})`;
    }
    // ─── Utilities ──────────────────────────────────────────────────────
    mql5Name(name) {
        if (this._inputMethodCalls.has(name))
            return this.pineInputNameToMql5(name);
        const reserved = new Set([
            'input', 'type', 'color', 'string', 'datetime', 'void',
            'int', 'double', 'float', 'bool', 'long', 'short',
            'class', 'struct', 'enum', 'return', 'break', 'continue',
        ]);
        return reserved.has(name) ? `_${name}` : name;
    }
    /** Pine series builtin → MQL5 series accessor function (EA / OnTick mode). */
    _eaSeriesFn(name) {
        const m = {
            close: 'iClose', open: 'iOpen', high: 'iHigh', low: 'iLow',
            volume: 'iVolume', time: 'iTime',
        };
        return m[name] ?? null;
    }
    pineTypeToMql5(pineType) {
        if (!pineType)
            return 'double';
        const m = {
            int: 'int', float: 'double', bool: 'bool', string: 'string',
            color: 'color', line: 'string', box: 'string', label: 'string',
        };
        return m[pineType] ?? 'double';
    }
    /**
     * If `node` is a Pine array declaration (e.g. `var float[] xs = array.new_float()`
     * or `var int[] ids = array.from(0, 0, 0)`), return the MQL5 element type. Otherwise null.
     */
    arrayDeclInfo(node) {
        if (node.typeHint && node.typeHint.endsWith('[]')) {
            const base = node.typeHint.slice(0, -2);
            return { elem: this.pineTypeToMql5(base) };
        }
        if (node.value && this.isPineArrayInit(node.value)) {
            // Infer element type from constructor name, e.g. `array.new_float()`.
            const fs = node.value.kind === 'FuncCall' ? exprToStr(node.value.func) : '';
            if (fs === 'array.new_int')
                return { elem: 'int' };
            if (fs === 'array.new_float')
                return { elem: 'double' };
            if (fs === 'array.new_bool')
                return { elem: 'bool' };
            if (fs === 'array.new_string')
                return { elem: 'string' };
            if (fs === 'array.new_color')
                return { elem: 'color' };
            if (fs === 'array.new_box' || fs === 'array.new_line' || fs === 'array.new_label')
                return { elem: 'string' };
            if (fs === 'array.from') {
                const fc = node.value;
                const first = fc.args[0];
                if (first)
                    return { elem: this.inferTypeFromExpr(first) };
                return { elem: 'double' };
            }
        }
        return null;
    }
    /**
     * Return MQL5 brace-initialiser literal for `array.from(a, b, c)`, e.g. `{0, 0, 0, 0}`.
     * Returns null for `array.new_*()` (no initial elements) and non-array values.
     */
    arrayInitializerLiteral(value) {
        if (!value || value.kind !== 'FuncCall')
            return null;
        const fc = value;
        const fs = exprToStr(fc.func);
        if (fs !== 'array.from' && fs !== 'array_mod.from')
            return null;
        const elems = fc.args.map(a => this.genExpr(a));
        return `{ ${elems.join(', ')} }`;
    }
    inferMql5Type(node) {
        if (node.typeHint) {
            // Pine `var string FOO = line.style_solid` is actually an enum constant in MQL5.
            if (node.typeHint === 'string' && node.value) {
                const v = exprToStr(node.value);
                if (v.startsWith('line.style_'))
                    return 'ENUM_LINE_STYLE';
                if (v.startsWith('label.style_'))
                    return 'ENUM_OBJECT';
            }
            return this.pineTypeToMql5(node.typeHint);
        }
        if (node.value)
            return this.inferTypeFromExpr(node.value);
        return 'double';
    }
    inferTypeFromExpr(node) {
        if (node.kind === 'NumberLit')
            return node.isInt ? 'int' : 'double';
        if (node.kind === 'StringLit')
            return 'string';
        if (node.kind === 'BoolLit')
            return 'bool';
        if (node.kind === 'NaLit')
            return 'double';
        if (node.kind === 'FuncCall') {
            const fc = node;
            const f = exprToStr(fc.func);
            // Pine `array.get(arr, i)` / `array.last(arr)` / `array.first(arr)` -> arr's element type.
            if ((f === 'array.get' || f === 'array.last' || f === 'array.first' ||
                f === 'array_mod.get' || f === 'array_mod.last' || f === 'array_mod.first') && fc.args[0]) {
                const arrName = exprToStr(fc.args[0]);
                const elem = this._arrayElemTypes.get(arrName);
                if (elem)
                    return elem;
            }
            if (f.includes('color'))
                return 'color';
            if (f.startsWith('box.') || f.startsWith('line.') || f.startsWith('label.'))
                return 'string';
            if (f === 'AB_CreateBox' || f === 'AB_CreateLine' || f === 'AB_CreateLabel')
                return 'string';
        }
        if (node.kind === 'MethodCall') {
            const mc = node;
            const objStr = exprToStr(mc.obj);
            // `array.get(arr, i)` MethodCall form.
            if ((objStr === 'array' || objStr === 'array_mod') &&
                (mc.method === 'get' || mc.method === 'last' || mc.method === 'first') && mc.args[0]) {
                const arrName = exprToStr(mc.args[0]);
                const elem = this._arrayElemTypes.get(arrName);
                if (elem)
                    return elem;
            }
            if ((objStr === 'box' || objStr === 'line' || objStr === 'label') && mc.method === 'new')
                return 'string';
            if (objStr === 'input') {
                const tm = { bool: 'bool', int: 'int', float: 'double', string: 'string', color: 'color' };
                return tm[mc.method] ?? 'double';
            }
        }
        return 'double';
    }
    mql5DefaultForType(mq5Type) {
        const d = {
            int: '0', double: '0.0', bool: 'false', string: '""', color: 'clrNONE', datetime: '0',
        };
        return d[mq5Type.trim()] ?? '0';
    }
    genVarDefault(node) {
        if (node.value) {
            if (node.value.kind === 'NaLit')
                return this.mql5DefaultForType(this.inferMql5Type(node));
            // Pine array constructors cannot initialize MQL5 globals (no `array` namespace).
            if (this.isPineArrayInit(node.value))
                return this.mql5DefaultForType(this.inferMql5Type(node));
            return this.genExpr(node.value);
        }
        return this.mql5DefaultForType(this.inferMql5Type(node));
    }
    isPineArrayInit(node) {
        if (node.kind === 'FuncCall') {
            const fs = exprToStr(node.func);
            return fs.startsWith('array.') || fs.startsWith('array_mod.');
        }
        if (node.kind === 'MethodCall') {
            const obj = exprToStr(node.obj);
            return obj === 'array' || obj === 'array_mod';
        }
        return false;
    }
    isStringConstant(node) {
        return node.value !== null && node.value?.kind === 'StringLit' && !node.isVar;
    }
}
/** Public entry: generate MQL5 source from a Pine AST. */
export function generate(prog, settings) {
    return new MQ5Generator().generate(prog, settings);
}

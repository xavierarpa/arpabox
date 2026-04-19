/** Codegen JS — generates JavaScript code from a Pine Script AST.
 *
 * Produces a .js file that uses the pine2js runtime to emulate
 * bar-by-bar Pine Script execution in the browser.
 */
// ─── Generator ──────────────────────────────────────────────────────────────
export class JavaScriptGenerator {
    lines = [];
    _indent = 0;
    _varNames = new Set();
    _toplevelNames = new Set();
    _typeNames = new Set();
    _funcNames = new Set();
    // ─── Helpers ────────────────────────────────────────────────────────
    emit(line = '') {
        if (!line) {
            this.lines.push('');
            return;
        }
        this.lines.push('  '.repeat(this._indent) + line);
    }
    blockOpen() { this._indent++; }
    blockClose() {
        this._indent--;
        this.emit('}');
    }
    // ─── Main entry ─────────────────────────────────────────────────────
    generate(prog, settings) {
        this.lines = [
            `// Auto-generated from Pine Script v${prog.version} by pine2js.`,
            '// Do not edit — regenerate from the .pine source.',
            '',
            'const {',
            '  PineRuntime, Series,',
            '  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum,',
            '  strTostring, str, format, ta, color, pineMath, array,',
            '  barstate, timeframe, Strategy,',
            '  line: lineStyle, label: labelStyle,',
            "} = require('./pine-runtime');",
            '',
        ];
        // Metadata pass
        for (const stmt of prog.statements) {
            if (stmt.kind === 'TypeDecl')
                this._typeNames.add(stmt.name);
            else if (stmt.kind === 'FuncDef')
                this._funcNames.add(stmt.name);
            else if (stmt.kind === 'VarDecl') {
                const d = stmt;
                if (d.isVar)
                    this._varNames.add(d.name);
                this._toplevelNames.add(d.name);
            }
            else if (stmt.kind === 'Assignment' && stmt.target.kind === 'Identifier') {
                this._toplevelNames.add(stmt.target.name);
            }
            else if (stmt.kind === 'TupleUnpack') {
                for (const n of stmt.names)
                    this._toplevelNames.add(n);
            }
        }
        // UDT factories
        for (const stmt of prog.statements) {
            if (stmt.kind === 'TypeDecl')
                this.genFactory(stmt);
        }
        // User functions
        for (const stmt of prog.statements) {
            if (stmt.kind === 'FuncDef')
                this.genFuncDef(stmt);
        }
        // Main function
        this.emit('function pineMain(rt) {');
        this.blockOpen();
        // Aliases
        for (const a of ['open', 'high', 'low', 'close', 'volume', 'time'])
            this.emit(`const ${a} = rt.${a};`);
        this.emit('const barIndex = rt.barIndex;');
        this.emit('const bar_index = rt.barIndex;');
        this.emit('const lastBarIndex = rt.lastBarIndex;');
        this.emit('const last_bar_index = rt.lastBarIndex;');
        this.emit('');
        // Persistent vars
        for (const stmt of prog.statements) {
            if (stmt.kind === 'VarDecl') {
                const d = stmt;
                if (d.isVar && !this._typeNames.has(d.name))
                    this.genVarInit(d);
            }
        }
        this.emit('');
        // Rest of code
        for (const stmt of prog.statements) {
            if (stmt.kind === 'TypeDecl' || stmt.kind === 'FuncDef' || stmt.kind === 'IndicatorDecl')
                continue;
            if (stmt.kind === 'VarDecl' && stmt.isVar)
                continue;
            this.genStmt(stmt);
            // State sync
            if (stmt.kind === 'VarDecl' && !stmt.isVar) {
                const name = this.jsName(stmt.name);
                this.emit(`rt.state['${stmt.name}'] = ${name};`);
            }
            else if (stmt.kind === 'Assignment' && stmt.target.kind === 'Identifier') {
                const t = stmt.target;
                this.emit(`rt.state['${t.name}'] = ${this.jsName(t.name)};`);
            }
            else if (stmt.kind === 'TupleUnpack') {
                for (const n of stmt.names)
                    this.emit(`rt.state['${n}'] = ${this.jsName(n)};`);
            }
        }
        this.emit('');
        // Save persistent vars back
        for (const stmt of prog.statements) {
            if (stmt.kind === 'VarDecl') {
                const d = stmt;
                if (d.isVar && !this._typeNames.has(d.name))
                    this.emit(`rt.state['${d.name}'] = ${this.jsName(d.name)};`);
            }
        }
        this.blockClose();
        this.emit('');
        if (settings) {
            this.emit(`const PINE_SETTINGS = ${JSON.stringify(settings)};`);
            this.emit('');
        }
        this.emit('module.exports = { pineMain, PINE_SETTINGS };');
        this.emit('');
        return this.lines.join('\n');
    }
    // ─── UDT Factory ────────────────────────────────────────────────────
    genFactory(node) {
        const params = node.fields.map(f => {
            let def = f.value ? this.genExpr(f.value) : 'null';
            if (def === 'na')
                def = 'null';
            return `${f.name} = ${def}`;
        });
        this.emit(`function ${node.name}_new(${params.join(', ')}) {`);
        this.blockOpen();
        const fields = node.fields.map(f => f.name).join(', ');
        this.emit(`return { ${fields} };`);
        this.blockClose();
        this.emit('');
    }
    // ─── Function definitions ───────────────────────────────────────────
    genFuncDef(node) {
        const paramNames = new Set();
        const params = ['rt'];
        for (const [pname] of node.params) {
            params.push(this.jsName(pname));
            paramNames.add(pname);
        }
        this.emit(`function ${node.name}(${params.join(', ')}) {`);
        this.blockOpen();
        this.emit('const open = rt.open, high = rt.high, low = rt.low, close = rt.close;');
        this.emit('const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;');
        // Inject global-scope vars used in body
        const bodyIdents = new Set();
        for (const stmt of node.body)
            this.collectIdents(stmt, bodyIdents);
        const usedVars = [...bodyIdents]
            .filter(n => (this._varNames.has(n) || this._toplevelNames.has(n)) && !paramNames.has(n))
            .sort();
        for (const vname of usedVars) {
            this.emit(`let ${this.jsName(vname)} = rt.state['${vname}'];`);
        }
        // Body
        for (let i = 0; i < node.body.length - 1; i++)
            this.genStmt(node.body[i]);
        if (node.body.length)
            this.genStmtWithReturn(node.body[node.body.length - 1]);
        this.blockClose();
        this.emit('');
    }
    genStmtWithReturn(node) {
        if (node.kind === 'ExprStmt') {
            this.emit(`return ${this.genExpr(node.expr)};`);
        }
        else if (node.kind === 'IfStmt') {
            this.genIfReturn(node);
        }
        else if (node.kind === 'SwitchStmt') {
            this.genSwitchReturn(node);
        }
        else {
            this.genStmt(node);
        }
    }
    genIfReturn(node) {
        this.emit(`if (${this.genExpr(node.cond)}) {`);
        this.blockOpen();
        this.genBranchWithReturn(node.body);
        this.blockClose();
        for (const [eiCond, eiBody] of node.elseifClauses) {
            this.emit(` else if (${this.genExpr(eiCond)}) {`);
            this.blockOpen();
            this.genBranchWithReturn(eiBody);
            this.blockClose();
        }
        if (node.elseBody.length) {
            this.emit(' else {');
            this.blockOpen();
            this.genBranchWithReturn(node.elseBody);
            this.blockClose();
        }
    }
    genSwitchReturn(node) {
        if (node.expr) {
            this.emit(`const _sw = ${this.genExpr(node.expr)};`);
        }
        let first = true;
        for (const [cond, body] of node.cases) {
            if (cond === null) {
                this.emit('} else {');
            }
            else if (node.expr) {
                this.emit(first ? `if (_sw === ${this.genExpr(cond)}) {` : `} else if (_sw === ${this.genExpr(cond)}) {`);
                first = false;
            }
            else {
                this.emit(first ? `if (${this.genExpr(cond)}) {` : `} else if (${this.genExpr(cond)}) {`);
                first = false;
            }
            this.blockOpen();
            this.genBranchWithReturn(body);
            this._indent--;
        }
        this.emit('}');
    }
    genBranchWithReturn(body) {
        if (!body.length) {
            this.emit('// empty');
            return;
        }
        for (let i = 0; i < body.length - 1; i++)
            this.genStmt(body[i]);
        this.genStmtWithReturn(body[body.length - 1]);
    }
    // ─── var init ───────────────────────────────────────────────────────
    genVarInit(node) {
        const name = this.jsName(node.name);
        let def = node.value ? this.genExpr(node.value) : 'null';
        if (def === 'na')
            def = 'null';
        this.emit(`if (rt.state['${node.name}'] === undefined) {`);
        this.blockOpen();
        this.emit(`rt.state['${node.name}'] = ${def};`);
        this.blockClose();
        this.emit(`let ${name} = rt.state['${node.name}'];`);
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
            case 'PlotCall': return this.genPlot(node);
            case 'PlotShapeCall': return this.genPlotshape(node);
            case 'IndicatorDecl': return;
        }
    }
    genVarDecl(node) {
        const name = this.jsName(node.name);
        this.emit(`let ${name} = ${node.value ? this.genExpr(node.value) : 'null'};`);
    }
    genAssignment(node) {
        const target = this.genExpr(node.target);
        const value = this.genExpr(node.value);
        const op = node.op === ':=' ? '=' : node.op;
        this.emit(`${target} ${op} ${value};`);
    }
    genIf(node) {
        this.emit(`if (${this.genExpr(node.cond)}) {`);
        this.blockOpen();
        for (const s of node.body)
            this.genStmt(s);
        this.blockClose();
        for (const [eiCond, eiBody] of node.elseifClauses) {
            this.emit(` else if (${this.genExpr(eiCond)}) {`);
            this.blockOpen();
            for (const s of eiBody)
                this.genStmt(s);
            this.blockClose();
        }
        if (node.elseBody.length) {
            this.emit(' else {');
            this.blockOpen();
            for (const s of node.elseBody)
                this.genStmt(s);
            this.blockClose();
        }
    }
    genFor(node) {
        const v = this.jsName(node.var);
        const start = this.genExpr(node.start);
        const end = this.genExpr(node.end);
        if (node.step) {
            const step = this.genExpr(node.step);
            this.emit(`const _start = _toNum(${start}), _end = _toNum(${end}), _step = _toNum(${step});`);
            this.emit(`for (let ${v} = _start; _step > 0 ? ${v} <= _end : ${v} >= _end; ${v} += _step) {`);
        }
        else {
            this.emit(`const _start = _toNum(${start}), _end = _toNum(${end});`);
            this.emit(`for (let ${v} = _start; _start <= _end ? ${v} <= _end : ${v} >= _end; ${v} += _start <= _end ? 1 : -1) {`);
        }
        this.blockOpen();
        for (const s of node.body)
            this.genStmt(s);
        this.blockClose();
    }
    genWhile(node) {
        this.emit(`while (${this.genExpr(node.cond)}) {`);
        this.blockOpen();
        for (const s of node.body)
            this.genStmt(s);
        this.blockClose();
    }
    genSwitch(node) {
        if (node.expr)
            this.emit(`const _sw = ${this.genExpr(node.expr)};`);
        let first = true;
        for (const [cond, body] of node.cases) {
            if (cond === null) {
                this.emit('} else {');
            }
            else if (node.expr) {
                this.emit(first ? `if (_sw === ${this.genExpr(cond)}) {` : `} else if (_sw === ${this.genExpr(cond)}) {`);
                first = false;
            }
            else {
                this.emit(first ? `if (${this.genExpr(cond)}) {` : `} else if (${this.genExpr(cond)}) {`);
                first = false;
            }
            this.blockOpen();
            for (const s of body)
                this.genStmt(s);
            this._indent--;
        }
        this.emit('}');
    }
    genTupleUnpack(node) {
        const names = node.names.map(n => this.jsName(n)).join(', ');
        this.emit(`const [${names}] = ${this.genExpr(node.value)};`);
    }
    genPlot(node) {
        const args = node.args.map(a => this.genExpr(a)).join(', ');
        const kwargs = Object.entries(node.kwargs).map(([k, v]) => `/*${k}*/ ${this.genExpr(v)}`).join(', ');
        const all = [args, kwargs].filter(Boolean).join(', ');
        this.emit(`rt.plot(${all});`);
    }
    genPlotshape(node) {
        const args = node.args.map(a => this.genExpr(a)).join(', ');
        const kwargs = Object.entries(node.kwargs).map(([k, v]) => `/*${k}*/ ${this.genExpr(v)}`).join(', ');
        const all = [args, kwargs].filter(Boolean).join(', ');
        this.emit(`rt.plotshape(${all});`);
    }
    // ─── Expressions ────────────────────────────────────────────────────
    genExpr(node) {
        switch (node.kind) {
            case 'NumberLit': {
                const n = node;
                return n.isInt ? String(Math.trunc(n.value)) : String(n.value);
            }
            case 'StringLit': {
                const s = node.value
                    .replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n');
                return `'${s}'`;
            }
            case 'BoolLit': return node.value ? 'true' : 'false';
            case 'NaLit': return 'null';
            case 'ArrayLit': {
                const els = node.elements.map(e => this.genExpr(e)).join(', ');
                return `[${els}]`;
            }
            case 'Identifier': return this.jsName(node.name);
            case 'DotAccess': {
                const da = node;
                return this.translateDotAccess(this.genExpr(da.obj), da.member);
            }
            case 'IndexAccess': {
                const ia = node;
                return `rt.seriesGet(${this.genExpr(ia.obj)}, ${this.genExpr(ia.index)})`;
            }
            case 'FuncCall': return this.genFuncCall(node);
            case 'MethodCall': return this.genMethodCall(node);
            case 'UnaryOp': {
                const u = node;
                const operand = this.genExpr(u.operand);
                if (u.op === 'not')
                    return `(!${operand})`;
                if (u.op === '-')
                    return `_neg(${operand})`;
                return `(${u.op}${operand})`;
            }
            case 'BinOp': {
                const b = node;
                const left = this.genExpr(b.left);
                const right = this.genExpr(b.right);
                if (['>', '<', '>=', '<='].includes(b.op))
                    return `_cmp(${left}, ${right}, '${b.op}')`;
                const arith = { '+': '_add', '-': '_sub', '*': '_mul', '/': '_div', '%': '_mod' };
                if (arith[b.op])
                    return `${arith[b.op]}(${left}, ${right})`;
                if (b.op === 'and')
                    return `(${left} && ${right})`;
                if (b.op === 'or')
                    return `(${left} || ${right})`;
                if (b.op === '==')
                    return `(${left} === ${right})`;
                if (b.op === '!=')
                    return `(${left} !== ${right})`;
                return `(${left} ${b.op} ${right})`;
            }
            case 'TernaryOp': {
                const t = node;
                return `(${this.genExpr(t.cond)} ? ${this.genExpr(t.thenVal)} : ${this.genExpr(t.elseVal)})`;
            }
            case 'SwitchStmt': return this.genSwitchExpr(node);
            case 'IfStmt': return this.genIfExpr(node);
            default: return `/* UNKNOWN: ${node.kind} */ null`;
        }
    }
    // ─── Dot access translation ─────────────────────────────────────────
    translateDotAccess(obj, member) {
        const mapping = {
            color: 'color', math: 'pineMath', ta: 'ta', array: 'array',
            str: 'str', barstate: 'barstate', strategy: 'rt.strategy',
            timeframe: 'rt.timeframe', format: 'format', input: 'rt',
            _input: 'rt', size: 'rt.size', shape: 'rt.shape',
            location: 'rt.location', xloc: 'rt.xloc',
        };
        if (mapping[obj])
            return `${mapping[obj]}.${member}`;
        if (obj === 'line') {
            if (member.startsWith('style_'))
                return `lineStyle.${member}`;
            return `rt.${this.toCamel(`line_${member}`)}`;
        }
        if (obj === 'box')
            return `rt.${this.toCamel(`box_${member}`)}`;
        if (obj === 'label') {
            if (member.startsWith('style_'))
                return `labelStyle.${member}`;
            return `rt.${this.toCamel(`label_${member}`)}`;
        }
        return `${obj}.${member}`;
    }
    // ─── Function calls ─────────────────────────────────────────────────
    genFuncCall(node) {
        let func = this.genExpr(node.func);
        const args = node.args.map(a => this.genExpr(a)).join(', ');
        const kwargs = Object.entries(node.kwargs).map(([k, v]) => `/*${k}*/ ${this.genExpr(v)}`).join(', ');
        let allArgs = [args, kwargs].filter(Boolean).join(', ');
        if ((func === 'float' || func === 'int') && allArgs === 'null')
            return 'null';
        func = this.translateFunc(func);
        const baseName = func.split('(')[0].split('.').pop();
        if (this._funcNames.has(baseName)) {
            allArgs = allArgs ? `rt, ${allArgs}` : 'rt';
        }
        return `${func}(${allArgs})`;
    }
    genMethodCall(node) {
        const obj = this.genExpr(node.obj);
        const args = node.args.map(a => this.genExpr(a)).join(', ');
        const kwargs = Object.entries(node.kwargs).map(([k, v]) => `/*${k}*/ ${this.genExpr(v)}`).join(', ');
        const allArgs = [args, kwargs].filter(Boolean).join(', ');
        // input.*
        if ((obj === '_input' || obj === 'input') &&
            ['bool', 'int', 'float', 'string', 'color', 'source', 'session'].includes(node.method)) {
            return `rt.${this.toCamel(`input_${node.method}`)}(${allArgs})`;
        }
        // UDT.new()
        if (node.method === 'new' && this._typeNames.has(obj))
            return `${obj}_new(${allArgs})`;
        // Namespace
        const nsMapped = this.translateDotAccess(obj, node.method);
        const translated = this.translateFunc(nsMapped);
        if (translated !== nsMapped)
            return `${translated}(${allArgs})`;
        if (nsMapped !== `${obj}.${node.method}`)
            return `${nsMapped}(${allArgs})`;
        return `${obj}.${node.method}(${allArgs})`;
    }
    translateFunc(func) {
        return FUNC_MAP[func] ?? func;
    }
    // ─── Switch/If as expression ────────────────────────────────────────
    genSwitchExpr(node) {
        if (!node.cases.length)
            return 'null';
        const caseExpr = (idx) => {
            if (idx >= node.cases.length)
                return 'null';
            const [cond, body] = node.cases[idx];
            let val = 'null';
            if (body.length) {
                const last = body[body.length - 1];
                val = last.kind === 'ExprStmt' ? this.genExpr(last.expr) : 'null';
            }
            if (cond === null)
                return val;
            const rest = caseExpr(idx + 1);
            const condStr = node.expr
                ? `${this.genExpr(node.expr)} === ${this.genExpr(cond)}`
                : this.genExpr(cond);
            return `(${condStr} ? ${val} : ${rest})`;
        };
        return caseExpr(0);
    }
    genIfExpr(node) {
        const cond = this.genExpr(node.cond);
        let thenVal = 'null';
        if (node.body.length) {
            const last = node.body[node.body.length - 1];
            thenVal = last.kind === 'ExprStmt' ? this.genExpr(last.expr) : 'null';
        }
        let elseVal = 'null';
        if (node.elseBody.length) {
            const last = node.elseBody[node.elseBody.length - 1];
            elseVal = last.kind === 'ExprStmt' ? this.genExpr(last.expr) : 'null';
        }
        return `(${cond} ? ${thenVal} : ${elseVal})`;
    }
    // ─── Utilities ──────────────────────────────────────────────────────
    jsName(name) {
        const reserved = new Set([
            'delete', 'new', 'class', 'enum', 'import', 'export',
            'default', 'switch', 'case', 'var', 'let', 'const',
            'typeof', 'instanceof', 'void', 'yield', 'await',
            'with', 'debugger', 'super', 'extends', 'implements',
        ]);
        return reserved.has(name) ? `_${name}` : name;
    }
    toCamel(snake) {
        const parts = snake.split('_');
        return parts[0] + parts.slice(1).map(p => p.charAt(0).toUpperCase() + p.slice(1)).join('');
    }
    collectIdents(node, out) {
        if (node.kind === 'Identifier')
            out.add(node.name);
        const obj = node;
        for (const key of Object.keys(obj)) {
            const val = obj[key];
            if (val && typeof val === 'object' && 'kind' in val) {
                this.collectIdents(val, out);
            }
            else if (Array.isArray(val)) {
                for (const item of val) {
                    if (item && typeof item === 'object' && 'kind' in item)
                        this.collectIdents(item, out);
                    else if (Array.isArray(item)) {
                        for (const sub of item) {
                            if (sub && typeof sub === 'object' && 'kind' in sub)
                                this.collectIdents(sub, out);
                        }
                    }
                }
            }
            else if (val && typeof val === 'object' && !('kind' in val)) {
                for (const v of Object.values(val)) {
                    if (v && typeof v === 'object' && 'kind' in v) {
                        this.collectIdents(v, out);
                    }
                }
            }
        }
    }
}
// ─── Function translation map ─────────────────────────────────────────────
const FUNC_MAP = {
    // ta — stateful
    'ta.ema': 'rt.taEma', 'ta.rma': 'rt.taRma', 'ta.atr': 'rt.taAtr',
    'ta.tr': 'rt.taTr', 'ta.change': 'rt.taChange', 'ta.macd': 'rt.taMacd',
    'ta.mfi': 'rt.taMfi', 'ta.obv': 'rt.taObv', 'ta.cum': 'rt.taCum',
    'ta.supertrend': 'rt.taSupertrend', 'ta.barssince': 'rt.taBarssince',
    // ta — stateless
    'ta.pivothigh': 'ta.pivothigh', 'ta.pivotlow': 'ta.pivotlow',
    'ta.sma': 'ta.sma', 'ta.wma': 'ta.wma', 'ta.vwma': 'ta.vwma',
    'ta.rsi': 'ta.rsi', 'ta.stdev': 'ta.stdev', 'ta.variance': 'ta.variance',
    'ta.highest': 'ta.highest', 'ta.lowest': 'ta.lowest',
    'ta.highestbars': 'ta.highestbars', 'ta.lowestbars': 'ta.lowestbars',
    'ta.crossover': 'ta.crossover', 'ta.crossunder': 'ta.crossunder',
    'ta.rising': 'ta.rising', 'ta.falling': 'ta.falling',
    'ta.cci': 'ta.cci', 'ta.bb': 'ta.bb', 'ta.linreg': 'ta.linreg',
    'ta.percentrank': 'ta.percentrank', 'ta.correlation': 'ta.correlation',
    'ta.valuewhen': 'ta.valuewhen', 'ta.swma': 'ta.swma', 'ta.hma': 'ta.hma',
    // Strategy
    'rt.strategy.entry': 'rt.strategy.entry', 'rt.strategy.exit': 'rt.strategy.exit',
    'rt.strategy.closeRemaining': 'rt.strategy.closeRemaining',
    // Misc
    nz: 'nz', na: 'isNa', time: 'rt.timeFunc',
    // Drawing: box, line, label (keep rt. prefix)
    'rt.boxNew': 'rt.boxNew', 'rt.boxSetLeft': 'rt.boxSetLeft',
    'rt.boxSetRight': 'rt.boxSetRight', 'rt.boxSetTop': 'rt.boxSetTop',
    'rt.boxSetBottom': 'rt.boxSetBottom', 'rt.boxSetLeftTop': 'rt.boxSetLeftTop',
    'rt.boxSetRightBottom': 'rt.boxSetRightBottom', 'rt.boxSetBgcolor': 'rt.boxSetBgcolor',
    'rt.boxSetBorderColor': 'rt.boxSetBorderColor', 'rt.boxSetBorderWidth': 'rt.boxSetBorderWidth',
    'rt.boxSetBorderStyle': 'rt.boxSetBorderStyle', 'rt.boxSetText': 'rt.boxSetText',
    'rt.boxSetTextColor': 'rt.boxSetTextColor', 'rt.boxGetLeft': 'rt.boxGetLeft',
    'rt.boxGetRight': 'rt.boxGetRight', 'rt.boxGetTop': 'rt.boxGetTop',
    'rt.boxGetBottom': 'rt.boxGetBottom', 'rt.boxDelete': 'rt.boxDelete',
    'rt.lineNew': 'rt.lineNew', 'rt.lineSetX1': 'rt.lineSetX1',
    'rt.lineSetY1': 'rt.lineSetY1', 'rt.lineSetX2': 'rt.lineSetX2',
    'rt.lineSetY2': 'rt.lineSetY2', 'rt.lineSetXy1': 'rt.lineSetXy1',
    'rt.lineSetXy2': 'rt.lineSetXy2', 'rt.lineSetColor': 'rt.lineSetColor',
    'rt.lineSetStyle': 'rt.lineSetStyle', 'rt.lineSetWidth': 'rt.lineSetWidth',
    'rt.lineSetExtend': 'rt.lineSetExtend', 'rt.lineGetX1': 'rt.lineGetX1',
    'rt.lineGetY1': 'rt.lineGetY1', 'rt.lineGetX2': 'rt.lineGetX2',
    'rt.lineGetY2': 'rt.lineGetY2', 'rt.lineDelete': 'rt.lineDelete',
    'rt.labelNew': 'rt.labelNew', 'rt.labelSetX': 'rt.labelSetX',
    'rt.labelSetY': 'rt.labelSetY', 'rt.labelSetXy': 'rt.labelSetXy',
    'rt.labelSetText': 'rt.labelSetText', 'rt.labelSetColor': 'rt.labelSetColor',
    'rt.labelSetTextcolor': 'rt.labelSetTextcolor', 'rt.labelSetStyle': 'rt.labelSetStyle',
    'rt.labelSetSize': 'rt.labelSetSize', 'rt.labelGetX': 'rt.labelGetX',
    'rt.labelGetY': 'rt.labelGetY', 'rt.labelGetText': 'rt.labelGetText',
    'rt.labelDelete': 'rt.labelDelete',
    // Array
    'array.new': 'array.new', 'array.push': 'array.push', 'array.get': 'array.get',
    'array.remove': 'array.remove', 'array.size': 'array.size', 'array.from': 'array.from',
    'array.set': 'array.set', 'array.last': 'array.last', 'array.first': 'array.first',
    'array.clear': 'array.clear', 'array.includes': 'array.includes',
    'array.indexof': 'array.indexof', 'array.sort': 'array.sort', 'array.slice': 'array.slice',
    'array.copy': 'array.copy', 'array.reverse': 'array.reverse', 'array.concat': 'array.concat',
    'array.pop': 'array.pop', 'array.shift': 'array.shift', 'array.unshift': 'array.unshift',
    'array.insert': 'array.insert', 'array.fill': 'array.fill', 'array.min': 'array.min',
    'array.max': 'array.max', 'array.sum': 'array.sum', 'array.avg': 'array.avg',
    // String
    'str.tostring': 'strTostring', 'str.contains': 'str.contains', 'str.length': 'str.length',
    'str.replace_all': 'str.replace_all', 'str.lower': 'str.lower', 'str.upper': 'str.upper',
    'str.startswith': 'str.startswith', 'str.endswith': 'str.endswith', 'str.substring': 'str.substring',
    // Input
    'rt.inputBool': 'rt.inputBool', 'rt.inputInt': 'rt.inputInt', 'rt.inputFloat': 'rt.inputFloat',
    'rt.inputString': 'rt.inputString', 'rt.inputSource': 'rt.inputSource',
    'rt.inputColor': 'rt.inputColor', 'rt.inputSession': 'rt.inputSession',
    // Color
    'color.new': 'color.new', 'color.rgb': 'color.rgb',
    // Math
    'pineMath.abs': 'pineMath.abs', 'pineMath.max': 'pineMath.max', 'pineMath.min': 'pineMath.min',
    'pineMath.round': 'pineMath.round', 'pineMath.floor': 'pineMath.floor',
    'pineMath.ceil': 'pineMath.ceil', 'pineMath.sqrt': 'pineMath.sqrt',
    'pineMath.pow': 'pineMath.pow', 'pineMath.log': 'pineMath.log',
    'pineMath.log10': 'pineMath.log10', 'pineMath.sign': 'pineMath.sign',
    'pineMath.avg': 'pineMath.avg', 'pineMath.sum': 'pineMath.sum',
    'pineMath.sin': 'pineMath.sin', 'pineMath.cos': 'pineMath.cos',
    'pineMath.tan': 'pineMath.tan', 'pineMath.asin': 'pineMath.asin',
    'pineMath.acos': 'pineMath.acos', 'pineMath.atan': 'pineMath.atan',
    'pineMath.exp': 'pineMath.exp', 'pineMath.todegrees': 'pineMath.todegrees',
    'pineMath.toradians': 'pineMath.toradians', 'pineMath.random': 'pineMath.random',
};
/** Public entry: generate JavaScript source from a Pine AST. */
export function generate(prog, settings) {
    return new JavaScriptGenerator().generate(prog, settings);
}

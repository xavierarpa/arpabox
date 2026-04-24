/** Codegen JS — generates JavaScript code from a Pine Script AST.
 *
 * Produces a .js file that uses the pine2js runtime to emulate
 * bar-by-bar Pine Script execution in the browser.
 */
// ─── Generator ──────────────────────────────────────────────────────────────
/**
 * Pine bar-series identifiers that are bound to the full JS array of
 * historical values in the generated prelude (e.g. `const close = rt.close`).
 *
 * These need scalar snapshotting at assignment/capture sites, otherwise the
 * variable would hold a reference to a growing array.
 */
const BAR_SERIES_IDENTS = new Set([
    'open', 'high', 'low', 'close', 'volume', 'time',
    'hl2', 'hlc3', 'ohlc4',
]);
export class JavaScriptGenerator {
    lines = [];
    _indent = 0;
    _varNames = new Set();
    _toplevelNames = new Set();
    _typeNames = new Set();
    _funcNames = new Set();
    // Source-map tracking: 1-based pine line currently being generated.
    _pineLine = 0;
    _pineCol = 0;
    // Per generated output line (0-based): [pineLine(0-based), pineCol(0-based)] or null.
    _mappings = [];
    // ─── Helpers ────────────────────────────────────────────────────────
    emit(line = '') {
        const entry = this._pineLine > 0
            ? [this._pineLine - 1, Math.max(0, this._pineCol)]
            : null;
        this._mappings.push(entry);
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
    generate(prog, settings, options) {
        const moduleFormat = options?.moduleFormat ?? 'cjs';
        const runtimeSpec = options?.runtimeSpecifier
            ?? (moduleFormat === 'esm' ? './pine-runtime.js' : './pine-runtime');
        const runtimeBindings = [
            '  PineRuntime, Series,',
            '  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum, _scalar,',
            '  strTostring, str, format, ta, color, pineMath, array,',
            '  barstate, timeframe, Strategy,',
            '  line: lineStyle, label: labelStyle,',
        ];
        if (moduleFormat === 'esm') {
            this.lines = [
                `// Auto-generated from Pine Script v${prog.version} by pine2js.`,
                '// Do not edit — regenerate from the .pine source.',
                '',
                'import {',
                ...runtimeBindings,
                `} from '${runtimeSpec}';`,
                '',
            ];
        }
        else {
            this.lines = [
                `// Auto-generated from Pine Script v${prog.version} by pine2js.`,
                '// Do not edit — regenerate from the .pine source.',
                '',
                'const {',
                ...runtimeBindings,
                `} = require('${runtimeSpec}');`,
                '',
            ];
        }
        // Seed mappings so `_mappings.length` matches `lines.length`.
        this._mappings = this.lines.map(() => null);
        // Library imports — emit module-level `import/require` per ImportStmt, using the
        // alias as a namespace binding. Specifier is `./lib/<name>` (with `.js` in ESM).
        const imports = prog.statements.filter(s => s.kind === 'ImportStmt');
        for (const imp of imports) {
            const spec = moduleFormat === 'esm' ? `./lib/${imp.name}.js` : `./lib/${imp.name}`;
            if (moduleFormat === 'esm') {
                this.emit(`import * as ${imp.alias} from '${spec}';`);
            }
            else {
                this.emit(`const ${imp.alias} = require('${spec}');`);
            }
            this._toplevelNames.add(imp.alias);
        }
        if (imports.length > 0)
            this.emit('');
        // Detect declaration kind (indicator/strategy/library) from first IndicatorDecl
        let declKind = 'indicator';
        for (const stmt of prog.statements) {
            if (stmt.kind === 'IndicatorDecl') {
                declKind = stmt.declKind ?? 'indicator';
                break;
            }
        }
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
            if (stmt.kind === 'ImportStmt')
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
        // Build exports — always export pineMain + settings; for libraries,
        // also export the @export-marked functions as a named API.
        const exportNames = ['pineMain'];
        if (settings)
            exportNames.push('PINE_SETTINGS');
        const exported = [];
        for (const stmt of prog.statements) {
            if (stmt.kind === 'FuncDef' && stmt.isExport) {
                exported.push(stmt.name);
            }
        }
        if (declKind === 'library' && exported.length) {
            exportNames.push(...exported);
        }
        if (moduleFormat === 'esm') {
            this.emit(`export { ${exportNames.join(', ')} };`);
            this.emit(`export const PINE_DECL_KIND = ${JSON.stringify(declKind)};`);
        }
        else {
            this.emit(`module.exports = { ${exportNames.join(', ')} };`);
            this.emit(`module.exports.PINE_DECL_KIND = ${JSON.stringify(declKind)};`);
        }
        this.emit('');
        let code = this.lines.join('\n');
        if (options?.inlineSourceMap) {
            const map = this.buildSourceMap(options.sourceName ?? 'source.pine');
            const b64 = Buffer.from(JSON.stringify(map), 'utf-8').toString('base64');
            code += `\n//# sourceMappingURL=data:application/json;charset=utf-8;base64,${b64}\n`;
        }
        return code;
    }
    /** Build a Source Map v3 from the accumulated per-line mappings. */
    buildSourceMap(sourceName) {
        const mappings = encodeMappings(this._mappings);
        return {
            version: 3,
            file: `${sourceName.replace(/\.pine$/, '')}.js`,
            sources: [sourceName],
            names: [],
            mappings,
        };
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
        let def = node.value ? this.genExprForValue(node.value) : 'null';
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
        // Track source position for source-map generation.
        if (typeof node.line === 'number' && node.line > 0) {
            this._pineLine = node.line;
            this._pineCol = typeof node.col === 'number' ? node.col : 0;
        }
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
        this.emit(`let ${name} = ${node.value ? this.genExprForValue(node.value) : 'null'};`);
    }
    genAssignment(node) {
        const target = this.genExpr(node.target);
        const value = this.genExprForValue(node.value);
        const op = node.op === ':=' ? '=' : node.op;
        this.emit(`${target} ${op} ${value};`);
    }
    /**
     * Generate an expression intended to be stored in a variable.
     *
     * Pine's bar-series identifiers (`close`, `high`, `low`, `open`, `volume`,
     * `time`) are bound to the full JS arrays in our codegen prelude. When the
     * user writes `bx_top := high`, storing the raw array reference would be a
     * bug — subsequent bars mutate the array. Snapshot via `_scalar()` so the
     * assigned value captures the **current bar's** number.
     *
     * Index accesses (`high[1]`) already return scalars via `rt.seriesGet`, so
     * they need no wrapping.
     */
    genExprForValue(node) {
        if (node.kind === 'Identifier') {
            const name = node.name;
            if (BAR_SERIES_IDENTS.has(name)) {
                return `_scalar(${this.jsName(name)})`;
            }
        }
        return this.genExpr(node);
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
        const posArgs = node.args.map(a => this.genExpr(a));
        const all = this.assembleArgs('rt.plot', posArgs, node.kwargs);
        this.emit(`rt.plot(${all});`);
    }
    genPlotshape(node) {
        const posArgs = node.args.map(a => this.genExpr(a));
        const all = this.assembleArgs('rt.plotshape', posArgs, node.kwargs);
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
            location: 'rt.location', xloc: 'rt.xloc', yloc: 'rt.yloc',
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
        if (obj === 'request')
            return `rt.${this.toCamel(`request_${member}`)}`;
        if (obj === 'table')
            return `rt.${this.toCamel(`table_${member}`)}`;
        if (obj === 'alert') {
            // alert.freq_* are plain string constants in Pine.
            const freqMap = {
                freq_once_per_bar: "'once_per_bar'",
                freq_once_per_bar_close: "'once_per_bar_close'",
                freq_all: "'all'",
            };
            if (freqMap[member])
                return freqMap[member];
        }
        if (obj === 'display') {
            // display.* are plain string constants used as plot visibility flags.
            return `'${member}'`;
        }
        if (obj === 'scale') {
            // scale.right / scale.left / scale.none — string constants.
            return `'${member}'`;
        }
        if (obj === 'text') {
            // text.align_left / text.align_center / text.align_right / text.wrap_* etc.
            return `'${member}'`;
        }
        if (obj === 'position') {
            // position.top_left / position.bottom_right etc. for tables/labels.
            return `'${member}'`;
        }
        if (obj === 'plot') {
            // plot.style_* constants.
            return `'${member}'`;
        }
        if (obj === 'hline') {
            // hline.style_* constants.
            return `'${member}'`;
        }
        if (obj === 'extend') {
            // extend.none / extend.left / extend.right / extend.both.
            return `'${member}'`;
        }
        if (obj === 'font') {
            // font.family_default / font.family_monospace.
            return `'${member}'`;
        }
        if (obj === 'order') {
            // order.ascending / order.descending.
            return `'${member}'`;
        }
        if (obj === 'session') {
            // session.regular / session.extended.
            return `'${member}'`;
        }
        if (obj === 'currency') {
            // currency.USD / currency.EUR / currency.NONE.
            return `'${member}'`;
        }
        return `${obj}.${member}`;
    }
    // ─── Function calls ─────────────────────────────────────────────────
    genFuncCall(node) {
        let func = this.genExpr(node.func);
        func = this.translateFunc(func);
        const posArgs = node.args.map(a => this.genExpr(a));
        const kwargsMap = node.kwargs;
        const allArgs = this.assembleArgs(func, posArgs, kwargsMap);
        const baseName = func.split('(')[0].split('.').pop();
        const finalArgs = this._funcNames.has(baseName)
            ? (allArgs ? `rt, ${allArgs}` : 'rt')
            : allArgs;
        if ((func === 'float' || func === 'int') && finalArgs === 'null')
            return 'null';
        return `${func}(${finalArgs})`;
    }
    genMethodCall(node) {
        const obj = this.genExpr(node.obj);
        const posArgs = node.args.map(a => this.genExpr(a));
        const kwargsMap = node.kwargs;
        // input.*
        if ((obj === '_input' || obj === 'input') &&
            ['bool', 'int', 'float', 'string', 'color', 'source', 'session'].includes(node.method)) {
            const fn = `rt.${this.toCamel(`input_${node.method}`)}`;
            const assembled = this.assembleArgs(fn, posArgs, kwargsMap);
            return `${fn}(${assembled})`;
        }
        // UDT.new()
        if (node.method === 'new' && this._typeNames.has(obj)) {
            const fn = `${obj}_new`;
            const assembled = this.assembleArgs(fn, posArgs, kwargsMap);
            return `${fn}(${assembled})`;
        }
        // Namespace
        const nsMapped = this.translateDotAccess(obj, node.method);
        const translated = this.translateFunc(nsMapped);
        if (translated !== nsMapped) {
            const assembled = this.assembleArgs(translated, posArgs, kwargsMap);
            return `${translated}(${assembled})`;
        }
        if (nsMapped !== `${obj}.${node.method}`) {
            const assembled = this.assembleArgs(nsMapped, posArgs, kwargsMap);
            return `${nsMapped}(${assembled})`;
        }
        const assembled = this.assembleArgs(`${obj}.${node.method}`, posArgs, kwargsMap);
        return `${obj}.${node.method}(${assembled})`;
    }
    /**
     * Merge positional and keyword args into the correct slot order for the
     * target JS function.
     *
     * Pine allows callers to mix positional and keyword arguments freely.
     * TradingView knows the parameter order of each built-in so kwargs land in
     * the right slot. Our codegen must replicate that mapping — otherwise a
     * call like `box.new(... xloc=xloc.bar_time)` ends up emitting `xloc` at
     * the wrong positional slot and silently breaks rendering.
     *
     * We resolve this via `KWARG_SCHEMA`: for known functions, a fixed list of
     * parameter names in their canonical order. Unknown kwargs fall back to a
     * `/*name*\/` comment tail (legacy behavior) so future additions don't
     * crash, even if they land at a wrong positional.
     */
    assembleArgs(func, posArgs, kwargs) {
        const schema = KWARG_SCHEMA[func];
        const kwargEntries = Object.entries(kwargs);
        if (!schema || kwargEntries.length === 0) {
            const kwStr = kwargEntries
                .map(([k, v]) => `/*${k}*/ ${this.genExpr(v)}`)
                .join(', ');
            return [posArgs.join(', '), kwStr].filter(Boolean).join(', ');
        }
        // Fill slots: positional first, then kwargs by name; leave holes as `undefined`.
        const slots = new Array(schema.length).fill(undefined);
        for (let i = 0; i < posArgs.length && i < schema.length; i++) {
            slots[i] = posArgs[i];
        }
        const extraPos = posArgs.slice(schema.length); // beyond schema
        const extraKwargs = [];
        for (const [k, v] of kwargEntries) {
            const idx = schema.indexOf(k);
            if (idx >= 0)
                slots[idx] = this.genExpr(v);
            else
                extraKwargs.push([k, v]);
        }
        // Trim trailing holes to keep output clean.
        let last = slots.length - 1;
        while (last >= 0 && slots[last] === undefined)
            last--;
        const filled = slots.slice(0, last + 1).map(s => s ?? 'undefined');
        const extraKwStr = extraKwargs
            .map(([k, v]) => `/*${k}*/ ${this.genExpr(v)}`)
            .join(', ');
        return [filled.join(', '), extraPos.join(', '), extraKwStr]
            .filter(Boolean)
            .join(', ');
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
        this.collectIdentsFromValue(node, out);
    }
    /**
     * Recursively walks any value (Node, array, or plain object) and collects
     * identifiers from every Node it encounters.
     *
     * This intentionally handles arbitrarily deep nesting of arrays (e.g.
     * `SwitchStmt.cases: Array<[Expr | null, Stmt[]]>`), plain objects, and
     * mixed structures. Only the original `node` itself is skipped — callers
     * already added its identifier at entry.
     */
    collectIdentsFromValue(val, out) {
        if (!val || typeof val !== 'object')
            return;
        if (Array.isArray(val)) {
            for (const item of val)
                this.collectIdentsFromValue(item, out);
            return;
        }
        const record = val;
        if (typeof record.kind === 'string') {
            // A Node: collect its identifier name if applicable, then recurse
            // through all of its own properties.
            if (record.kind === 'Identifier' && typeof record.name === 'string') {
                out.add(record.name);
            }
            for (const key of Object.keys(record)) {
                if (key === 'kind')
                    continue;
                this.collectIdentsFromValue(record[key], out);
            }
            return;
        }
        // Plain object: recurse into its values.
        for (const v of Object.values(record))
            this.collectIdentsFromValue(v, out);
    }
}
// ─── Function translation map ─────────────────────────────────────────────
/**
 * Canonical positional order for functions that Pine users often call with
 * keyword arguments. Keys are the **translated** (post-FUNC_MAP) names.
 *
 * Must match the runtime signatures exactly — add entries whenever you expose
 * a new `rt.*` method that supports Pine-style keyword args.
 */
const KWARG_SCHEMA = {
    // Drawing: box
    'rt.boxNew': [
        'left', 'top', 'right', 'bottom',
        'border_color', 'bgcolor', 'border_width', 'border_style',
        'text', 'text_color', 'xloc',
    ],
    // Drawing: line
    'rt.lineNew': [
        'x1', 'y1', 'x2', 'y2',
        'color', 'width', 'style', 'extend', 'xloc',
    ],
    // Drawing: label
    'rt.labelNew': [
        'x', 'y', 'text',
        'color', 'textcolor', 'style', 'size', 'xloc',
    ],
    // Plotshape (common: color, text, location, size)
    'rt.plotshape': [
        'series', 'title', 'style', 'location', 'color', 'offset',
        'text', 'textcolor', 'editable', 'size', 'show_last', 'display',
    ],
    // Plot (full signature)
    'rt.plot': [
        'series', 'title', 'color', 'linewidth', 'style', 'trackprice',
        'histbase', 'offset', 'join', 'editable', 'show_last', 'display',
    ],
    // Inputs
    'rt.inputBool': ['defval', 'title', 'tooltip', 'inline', 'group', 'confirm'],
    'rt.inputInt': ['defval', 'title', 'minval', 'maxval', 'step', 'tooltip', 'inline', 'group', 'options', 'confirm'],
    'rt.inputFloat': ['defval', 'title', 'minval', 'maxval', 'step', 'tooltip', 'inline', 'group', 'options', 'confirm'],
    'rt.inputString': ['defval', 'title', 'options', 'tooltip', 'inline', 'group', 'confirm'],
    'rt.inputColor': ['defval', 'title', 'tooltip', 'inline', 'group', 'confirm'],
    'rt.inputSource': ['defval', 'title', 'tooltip', 'inline', 'group'],
    'rt.inputSession': ['defval', 'title', 'options', 'tooltip', 'inline', 'group', 'confirm'],
    // Color
    'color.new': ['color', 'transp'],
    'color.rgb': ['red', 'green', 'blue', 'transp'],
    // Strategy
    'rt.strategy.entry': ['id', 'direction', 'qty', 'limit', 'stop', 'oca_name', 'oca_type', 'comment', 'alert_message'],
    'rt.strategy.exit': ['id', 'from_entry', 'qty', 'qty_percent', 'profit', 'limit', 'loss', 'stop', 'trail_price', 'trail_points', 'trail_offset', 'oca_name', 'comment', 'alert_message'],
    // hline / bgcolor / fill
    'rt.hline': ['price', 'title', 'color', 'linestyle', 'linewidth', 'editable', 'display'],
    'rt.bgcolor': ['color', 'offset', 'editable', 'show_last', 'title', 'display'],
    'rt.fill': ['hline1', 'hline2', 'color', 'title', 'editable', 'fillgaps', 'display'],
};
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
    // Plotting built-ins (bare identifiers — forwarded to runtime)
    hline: 'rt.hline', bgcolor: 'rt.bgcolor', fill: 'rt.fill', plotarrow: 'rt.plotarrow',
    // Alerts (no-op in runtime — TradingView-only)
    alert: 'rt.alert', alertcondition: 'rt.alertcondition',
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
    // Typed array factories
    'array.new_float': 'array.new_float', 'array.new_int': 'array.new_int',
    'array.new_bool': 'array.new_bool', 'array.new_string': 'array.new_string',
    'array.new_line': 'array.new_line', 'array.new_box': 'array.new_box',
    'array.new_label': 'array.new_label',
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
export function generate(prog, settings, options) {
    return new JavaScriptGenerator().generate(prog, settings, options);
}
/** Generate JavaScript along with a Source Map v3 mapping output → `.pine` lines. */
export function generateWithSourceMap(prog, settings, options) {
    const gen = new JavaScriptGenerator();
    const code = gen.generate(prog, settings, options);
    const map = gen.buildSourceMap(options?.sourceName ?? 'source.pine');
    return { code, map };
}
// ─── Source Map v3 VLQ encoding ─────────────────────────────────────────────
const VLQ_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function encodeVLQ(value) {
    let vlq = value < 0 ? ((-value) << 1) | 1 : value << 1;
    let out = '';
    do {
        let digit = vlq & 0x1f;
        vlq >>>= 5;
        if (vlq > 0)
            digit |= 0x20;
        out += VLQ_CHARS[digit];
    } while (vlq > 0);
    return out;
}
/**
 * Build the `mappings` string for a Source Map v3 given one mapping per output line.
 * Each non-null entry maps generated column 0 → source[0] line/col.
 */
function encodeMappings(perLine) {
    let prevSourceLine = 0;
    let prevSourceCol = 0;
    const segments = [];
    for (const entry of perLine) {
        if (!entry) {
            segments.push('');
            continue;
        }
        const [srcLine, srcCol] = entry;
        // Segment: [genCol=0, sourceIndex=0, srcLine, srcCol] — all deltas.
        const seg = encodeVLQ(0) // genCol (always 0, absolute = 0)
            + encodeVLQ(0) // sourceIndex delta (single source)
            + encodeVLQ(srcLine - prevSourceLine)
            + encodeVLQ(srcCol - prevSourceCol);
        segments.push(seg);
        prevSourceLine = srcLine;
        prevSourceCol = srcCol;
    }
    return segments.join(';');
}

/** Parser — converts Pine Script v5 tokens into an AST.
 *
 * Recursive-descent with support for:
 * - var/varip/type declarations with type hints
 * - Functions (name(params) => body)
 * - if/else if/else, for, while, switch
 * - Expressions with operators, ternary, indexing
 * - Tuple unpacking [a, b] = expr
 * - Calls with positional args and kwargs
 */
import { program as mkProgram } from './ast.js';
import { TT, ttName } from './lexer.js';
// ─── Errors ─────────────────────────────────────────────────────────────────
export class ParseError extends Error {
    token;
    constructor(msg, token) {
        const loc = token ? ` at L${token.line}:${token.col}` : '';
        super(`${msg}${loc}`);
        this.token = token ?? null;
    }
}
// ─── Type-hint keywords ─────────────────────────────────────────────────────
const TYPE_KWS = new Set([
    'int', 'float', 'bool', 'string', 'color', 'line', 'box', 'label', 'array',
]);
// ─── Parser ─────────────────────────────────────────────────────────────────
export class Parser {
    tokens;
    pos = 0;
    constructor(tokens) {
        this.tokens = tokens;
    }
    // ─── Helpers ────────────────────────────────────────────────────────
    cur() {
        return this.pos < this.tokens.length
            ? this.tokens[this.pos]
            : this.tokens[this.tokens.length - 1]; // EOF
    }
    peek(offset = 0) {
        const idx = this.pos + offset;
        return idx < this.tokens.length
            ? this.tokens[idx]
            : this.tokens[this.tokens.length - 1];
    }
    advance() {
        const tok = this.cur();
        this.pos++;
        return tok;
    }
    match(tt, value) {
        const tok = this.cur();
        if (tok.type === tt && (value === undefined || tok.value === value)) {
            return this.advance();
        }
        return null;
    }
    expect(tt, value) {
        const tok = this.match(tt, value);
        if (!tok) {
            const c = this.cur();
            const expected = value !== undefined ? `${ttName(tt)}('${value}')` : ttName(tt);
            throw new ParseError(`Expected ${expected}, got ${ttName(c.type)}('${c.value}')`, c);
        }
        return tok;
    }
    skipNL() {
        while (this.cur().type === TT.NEWLINE)
            this.advance();
    }
    atBlockEnd() {
        const t = this.cur().type;
        return t === TT.DEDENT || t === TT.EOF;
    }
    // ─── Program ────────────────────────────────────────────────────────
    parse() {
        const prog = mkProgram();
        this.skipNL();
        // //@version=5
        if (this.cur().type === TT.ANNOTATION) {
            const tok = this.advance();
            if (tok.value.includes('version')) {
                const v = parseInt(tok.value.split('=').pop().trim(), 10);
                if (!isNaN(v))
                    prog.version = v;
            }
            this.skipNL();
        }
        while (this.cur().type !== TT.EOF) {
            const stmt = this.parseStatement();
            if (stmt)
                prog.statements.push(stmt);
            this.skipNL();
        }
        return prog;
    }
    // ─── Statement ──────────────────────────────────────────────────────
    parseStatement() {
        this.skipNL();
        const cur = this.cur();
        if (cur.type === TT.EOF)
            return null;
        if (cur.type === TT.DEDENT) {
            this.advance();
            return null;
        }
        // export — transparent modifier, consume and re-dispatch
        if (cur.type === TT.KW && cur.value === 'export') {
            this.advance();
            return this.parseStatement();
        }
        // type declaration
        if (cur.type === TT.KW && cur.value === 'type')
            return this.parseTypeDecl();
        // var / varip
        if (cur.type === TT.KW && (cur.value === 'var' || cur.value === 'varip'))
            return this.parseVarDecl();
        // if
        if (cur.type === TT.KW && cur.value === 'if')
            return this.parseIf();
        // for
        if (cur.type === TT.KW && cur.value === 'for')
            return this.parseFor();
        // while
        if (cur.type === TT.KW && cur.value === 'while')
            return this.parseWhile();
        // switch
        if (cur.type === TT.KW && cur.value === 'switch')
            return this.parseSwitch();
        // break / continue
        if (cur.type === TT.KW && cur.value === 'break') {
            this.advance();
            this.skipNL();
            return { kind: 'BreakStmt', line: cur.line, col: cur.col };
        }
        if (cur.type === TT.KW && cur.value === 'continue') {
            this.advance();
            this.skipNL();
            return { kind: 'ContinueStmt', line: cur.line, col: cur.col };
        }
        // indicator() / strategy() / library()
        if (cur.type === TT.IDENT && (cur.value === 'indicator' || cur.value === 'strategy' || cur.value === 'library')) {
            if (this.peek(1).type === TT.LPAREN)
                return this.parseIndicatorDecl();
        }
        // plot / plotshape / plotchar
        if (cur.type === TT.IDENT && (cur.value === 'plot' || cur.value === 'plotshape' || cur.value === 'plotchar')) {
            return this.parsePlot();
        }
        // Tuple unpack: [a, b] = expr
        if (cur.type === TT.LBRACKET) {
            let depth = 0;
            let isUnpack = false;
            for (let i = this.pos; i < Math.min(this.pos + 30, this.tokens.length); i++) {
                const t = this.tokens[i];
                if (t.type === TT.LBRACKET)
                    depth++;
                else if (t.type === TT.RBRACKET) {
                    depth--;
                    if (depth === 0 && i + 1 < this.tokens.length && this.tokens[i + 1].type === TT.ASSIGN) {
                        isUnpack = true;
                    }
                    break;
                }
            }
            if (isUnpack)
                return this.parseTupleUnpack();
        }
        // Function def: name(params) =>
        if (cur.type === TT.IDENT && this.isFuncDef())
            return this.parseFuncDef();
        // Declaration, assignment, or expression
        return this.parseDeclOrAssignOrExpr();
    }
    // ─── Function def detection ─────────────────────────────────────────
    isFuncDef() {
        const save = this.pos;
        try {
            if (this.cur().type !== TT.IDENT)
                return false;
            this.pos++;
            if (this.cur().type !== TT.LPAREN)
                return false;
            let depth = 1;
            this.pos++;
            while (this.pos < this.tokens.length && depth > 0) {
                if (this.cur().type === TT.LPAREN)
                    depth++;
                else if (this.cur().type === TT.RPAREN)
                    depth--;
                this.pos++;
            }
            this.skipNL();
            return this.cur().type === TT.ARROW;
        }
        finally {
            this.pos = save;
        }
    }
    // ─── Functions ──────────────────────────────────────────────────────
    parseFuncDef() {
        const tok = this.cur();
        const name = this.expect(TT.IDENT).value;
        this.expect(TT.LPAREN);
        const params = [];
        while (!this.match(TT.RPAREN)) {
            if (params.length)
                this.expect(TT.COMMA);
            let typeHint = null;
            if (this.cur().type === TT.KW && TYPE_KWS.has(this.cur().value)) {
                typeHint = this.advance().value;
                if (this.match(TT.LBRACKET)) {
                    this.expect(TT.RBRACKET);
                    typeHint += '[]';
                }
            }
            else if (this.cur().type === TT.IDENT &&
                this.pos + 1 < this.tokens.length &&
                this.tokens[this.pos + 1].type === TT.IDENT) {
                typeHint = this.advance().value;
            }
            const paramName = this.expect(TT.IDENT).value;
            params.push([paramName, typeHint]);
        }
        this.expect(TT.ARROW);
        this.skipNL();
        const body = this.parseBlock();
        return { kind: 'FuncDef', name, params, body, line: tok.line, col: tok.col };
    }
    // ─── Type declaration ───────────────────────────────────────────────
    parseTypeDecl() {
        const tok = this.expect(TT.KW, 'type');
        const name = this.expect(TT.IDENT).value;
        this.skipNL();
        const fields = [];
        if (this.match(TT.INDENT)) {
            while (!this.atBlockEnd()) {
                this.skipNL();
                if (this.atBlockEnd())
                    break;
                let fieldType = null;
                if (this.cur().type === TT.KW && TYPE_KWS.has(this.cur().value)) {
                    fieldType = this.advance().value;
                }
                const fieldName = this.expect(TT.IDENT).value;
                let def = null;
                if (this.match(TT.ASSIGN))
                    def = this.parseExpr();
                fields.push({
                    kind: 'VarDecl', name: fieldName, typeHint: fieldType,
                    value: def, isVar: false, isVarip: false,
                    line: this.cur().line, col: this.cur().col,
                });
                this.skipNL();
            }
            if (this.cur().type === TT.DEDENT)
                this.advance();
        }
        return { kind: 'TypeDecl', name, fields, line: tok.line, col: tok.col };
    }
    // ─── var / varip ────────────────────────────────────────────────────
    parseVarDecl() {
        const tok = this.cur();
        const isVar = this.match(TT.KW, 'var') !== null;
        const isVarip = !isVar && this.match(TT.KW, 'varip') !== null;
        let typeHint = null;
        if (this.cur().type === TT.KW && TYPE_KWS.has(this.cur().value)) {
            typeHint = this.advance().value;
            if (this.match(TT.LBRACKET)) {
                this.expect(TT.RBRACKET);
                typeHint += '[]';
            }
        }
        else if (this.cur().type === TT.IDENT && this.peek(1).type === TT.IDENT) {
            typeHint = this.advance().value;
        }
        const name = this.expect(TT.IDENT).value;
        let value = null;
        if (this.match(TT.ASSIGN))
            value = this.parseExpr();
        this.skipNL();
        return {
            kind: 'VarDecl', name, typeHint, value,
            isVar: isVar || isVarip, isVarip,
            line: tok.line, col: tok.col,
        };
    }
    // ─── if / else if / else ────────────────────────────────────────────
    parseIf() {
        const tok = this.expect(TT.KW, 'if');
        const cond = this.parseExpr();
        this.skipNL();
        const body = this.parseBlock();
        const elseifClauses = [];
        let elseBody = [];
        while (true) {
            this.skipNL();
            if (this.cur().type === TT.KW && this.cur().value === 'else') {
                this.advance();
                if (this.cur().type === TT.KW && this.cur().value === 'if') {
                    this.advance();
                    const eiCond = this.parseExpr();
                    this.skipNL();
                    const eiBody = this.parseBlock();
                    elseifClauses.push([eiCond, eiBody]);
                }
                else {
                    this.skipNL();
                    elseBody = this.parseBlock();
                    break;
                }
            }
            else
                break;
        }
        return {
            kind: 'IfStmt', cond, body,
            elseifClauses, elseBody,
            line: tok.line, col: tok.col,
        };
    }
    // ─── for ────────────────────────────────────────────────────────────
    parseFor() {
        const tok = this.expect(TT.KW, 'for');
        const varName = this.expect(TT.IDENT).value;
        this.expect(TT.ASSIGN);
        const start = this.parseExpr();
        this.expect(TT.KW, 'to');
        const end = this.parseExpr();
        let step = null;
        if (this.match(TT.KW, 'by'))
            step = this.parseExpr();
        this.skipNL();
        const body = this.parseBlock();
        return { kind: 'ForStmt', var: varName, start, end, step, body, line: tok.line, col: tok.col };
    }
    // ─── while ──────────────────────────────────────────────────────────
    parseWhile() {
        const tok = this.expect(TT.KW, 'while');
        const cond = this.parseExpr();
        this.skipNL();
        const body = this.parseBlock();
        return { kind: 'WhileStmt', cond, body, line: tok.line, col: tok.col };
    }
    // ─── switch ─────────────────────────────────────────────────────────
    parseSwitch() {
        const tok = this.expect(TT.KW, 'switch');
        let expr = null;
        if (this.cur().type !== TT.NEWLINE && this.cur().type !== TT.INDENT) {
            expr = this.parseExpr();
        }
        this.skipNL();
        const cases = [];
        if (this.match(TT.INDENT)) {
            while (!this.atBlockEnd()) {
                this.skipNL();
                if (this.atBlockEnd())
                    break;
                let caseCond = null;
                if (this.cur().type !== TT.ARROW)
                    caseCond = this.parseExpr();
                this.expect(TT.ARROW);
                this.skipNL();
                let caseBody;
                if (this.cur().type === TT.INDENT) {
                    caseBody = this.parseBlock();
                }
                else {
                    const caseExpr = this.parseExpr();
                    caseBody = [{ kind: 'ExprStmt', expr: caseExpr, line: caseExpr.line, col: caseExpr.col ?? 0 }];
                    this.skipNL();
                }
                cases.push([caseCond, caseBody]);
            }
            if (this.cur().type === TT.DEDENT)
                this.advance();
        }
        return { kind: 'SwitchStmt', expr, cases, line: tok.line, col: tok.col };
    }
    // ─── indicator() / strategy() ───────────────────────────────────────
    parseIndicatorDecl() {
        const tok = this.cur();
        const expr = this.parseExpr();
        this.skipNL();
        if (expr.kind === 'FuncCall') {
            const fc = expr;
            return { kind: 'IndicatorDecl', args: fc.args, kwargs: fc.kwargs, line: tok.line, col: tok.col };
        }
        return { kind: 'IndicatorDecl', args: [], kwargs: {}, line: tok.line, col: tok.col };
    }
    // ─── plot / plotshape ───────────────────────────────────────────────
    parsePlot() {
        const tok = this.cur();
        const expr = this.parseExpr();
        this.skipNL();
        if (expr.kind === 'FuncCall') {
            const fc = expr;
            if (tok.value === 'plotshape') {
                return { kind: 'PlotShapeCall', args: fc.args, kwargs: fc.kwargs, line: tok.line, col: tok.col };
            }
            return { kind: 'PlotCall', funcName: tok.value, args: fc.args, kwargs: fc.kwargs, line: tok.line, col: tok.col };
        }
        return { kind: 'PlotCall', funcName: tok.value, args: [], kwargs: {}, line: tok.line, col: tok.col };
    }
    // ─── Tuple unpack ───────────────────────────────────────────────────
    parseTupleUnpack() {
        const tok = this.expect(TT.LBRACKET);
        const names = [];
        while (!this.match(TT.RBRACKET)) {
            if (names.length)
                this.expect(TT.COMMA);
            names.push(this.expect(TT.IDENT).value);
        }
        this.expect(TT.ASSIGN);
        const value = this.parseExpr();
        this.skipNL();
        return { kind: 'TupleUnpack', names, value, line: tok.line, col: tok.col };
    }
    // ─── Decl / assign / expr ──────────────────────────────────────────
    parseDeclOrAssignOrExpr() {
        const cur = this.cur();
        // Type followed by name: float x = ...
        if (cur.type === TT.KW && TYPE_KWS.has(cur.value)) {
            if (this.peek(1).type === TT.IDENT) {
                let typeHint = this.advance().value;
                if (this.match(TT.LBRACKET)) {
                    this.expect(TT.RBRACKET);
                    typeHint += '[]';
                }
                const name = this.expect(TT.IDENT).value;
                let value = null;
                if (this.match(TT.ASSIGN))
                    value = this.parseExpr();
                this.skipNL();
                return {
                    kind: 'VarDecl', name, typeHint, value,
                    isVar: false, isVarip: false,
                    line: cur.line, col: cur.col,
                };
            }
        }
        const expr = this.parseExpr();
        const opTok = this.cur();
        if (opTok.type === TT.ASSIGN || opTok.type === TT.REASSIGN ||
            opTok.type === TT.PLUS_EQ || opTok.type === TT.MINUS_EQ ||
            opTok.type === TT.STAR_EQ || opTok.type === TT.SLASH_EQ) {
            const op = this.advance().value;
            const value = this.parseExpr();
            this.skipNL();
            if (op === '=') {
                if (expr.kind === 'Identifier') {
                    return {
                        kind: 'VarDecl', name: expr.name,
                        typeHint: null, value, isVar: false, isVarip: false,
                        line: cur.line, col: cur.col,
                    };
                }
                return { kind: 'Assignment', target: expr, op: ':=', value, line: cur.line, col: cur.col };
            }
            return { kind: 'Assignment', target: expr, op, value, line: cur.line, col: cur.col };
        }
        this.skipNL();
        return { kind: 'ExprStmt', expr, line: cur.line, col: cur.col };
    }
    // ─── Block ──────────────────────────────────────────────────────────
    parseBlock() {
        const stmts = [];
        if (!this.match(TT.INDENT)) {
            const stmt = this.parseStatement();
            if (stmt)
                stmts.push(stmt);
            return stmts;
        }
        while (!this.atBlockEnd()) {
            this.skipNL();
            if (this.atBlockEnd())
                break;
            const stmt = this.parseStatement();
            if (stmt)
                stmts.push(stmt);
        }
        if (this.cur().type === TT.DEDENT)
            this.advance();
        return stmts;
    }
    // ═══════════════════════════════════════════════════════════════════
    //  EXPRESSIONS — Operator precedence
    // ═══════════════════════════════════════════════════════════════════
    parseExpr() { return this.parseTernary(); }
    parseTernary() {
        const expr = this.parseOr();
        if (this.match(TT.QUESTION)) {
            const thenVal = this.parseOr();
            this.expect(TT.COLON);
            const elseVal = this.parseTernary();
            return { kind: 'TernaryOp', cond: expr, thenVal, elseVal, line: expr.line, col: expr.col ?? 0 };
        }
        return expr;
    }
    parseOr() {
        let left = this.parseAnd();
        while (this.cur().type === TT.KW && this.cur().value === 'or') {
            this.advance();
            this.skipNL();
            const hadIndent = !!this.match(TT.INDENT);
            const right = this.parseAnd();
            if (hadIndent) {
                this.skipNL();
                this.match(TT.DEDENT);
            }
            left = { kind: 'BinOp', op: 'or', left, right, line: left.line, col: left.col ?? 0 };
        }
        return left;
    }
    parseAnd() {
        let left = this.parseNot();
        while (this.cur().type === TT.KW && this.cur().value === 'and') {
            this.advance();
            this.skipNL();
            const hadIndent = !!this.match(TT.INDENT);
            const right = this.parseNot();
            if (hadIndent) {
                this.skipNL();
                this.match(TT.DEDENT);
            }
            left = { kind: 'BinOp', op: 'and', left, right, line: left.line, col: left.col ?? 0 };
        }
        return left;
    }
    parseNot() {
        if (this.cur().type === TT.KW && this.cur().value === 'not') {
            const tok = this.advance();
            const operand = this.parseNot();
            return { kind: 'UnaryOp', op: 'not', operand, line: tok.line, col: tok.col };
        }
        return this.parseComparison();
    }
    parseComparison() {
        let left = this.parseAdditive();
        while (this.cur().type === TT.EQ || this.cur().type === TT.NEQ ||
            this.cur().type === TT.LT || this.cur().type === TT.GT ||
            this.cur().type === TT.LTE || this.cur().type === TT.GTE) {
            const op = this.advance().value;
            const right = this.parseAdditive();
            left = { kind: 'BinOp', op, left, right, line: left.line, col: left.col ?? 0 };
        }
        return left;
    }
    parseAdditive() {
        let left = this.parseMultiplicative();
        while (this.cur().type === TT.PLUS || this.cur().type === TT.MINUS) {
            const op = this.advance().value;
            const right = this.parseMultiplicative();
            left = { kind: 'BinOp', op, left, right, line: left.line, col: left.col ?? 0 };
        }
        return left;
    }
    parseMultiplicative() {
        let left = this.parseUnary();
        while (this.cur().type === TT.STAR || this.cur().type === TT.SLASH || this.cur().type === TT.PERCENT) {
            const op = this.advance().value;
            const right = this.parseUnary();
            left = { kind: 'BinOp', op, left, right, line: left.line, col: left.col ?? 0 };
        }
        return left;
    }
    parseUnary() {
        if (this.cur().type === TT.MINUS) {
            const tok = this.advance();
            const operand = this.parseUnary();
            return { kind: 'UnaryOp', op: '-', operand, line: tok.line, col: tok.col };
        }
        return this.parsePostfix();
    }
    parsePostfix() {
        let expr = this.parsePrimary();
        while (true) {
            // Dot access
            if (this.cur().type === TT.DOT) {
                this.advance();
                const c = this.cur();
                if (c.type === TT.IDENT || c.type === TT.KW || c.type === TT.BOOL) {
                    const member = c.value;
                    this.advance();
                    if (this.cur().type === TT.LPAREN) {
                        this.advance();
                        const [args, kwargs] = this.parseCallArgs();
                        expr = { kind: 'MethodCall', obj: expr, method: member, args, kwargs, line: expr.line, col: expr.col ?? 0 };
                    }
                    else {
                        expr = { kind: 'DotAccess', obj: expr, member, line: expr.line, col: expr.col ?? 0 };
                    }
                }
                else {
                    throw new ParseError(`Expected member name after '.', got ${ttName(c.type)}('${c.value}')`, c);
                }
            }
            // Index access
            else if (this.cur().type === TT.LBRACKET) {
                this.advance();
                const idx = this.parseExpr();
                this.expect(TT.RBRACKET);
                expr = { kind: 'IndexAccess', obj: expr, index: idx, line: expr.line, col: expr.col ?? 0 };
            }
            // Function call
            else if (this.cur().type === TT.LPAREN && (expr.kind === 'Identifier' || expr.kind === 'DotAccess')) {
                this.advance();
                const [args, kwargs] = this.parseCallArgs();
                expr = { kind: 'FuncCall', func: expr, args, kwargs, line: expr.line, col: expr.col ?? 0 };
            }
            else
                break;
        }
        return expr;
    }
    parseCallArgs() {
        const args = [];
        const kwargs = {};
        let first = true;
        while (!this.match(TT.RPAREN)) {
            if (!first)
                this.expect(TT.COMMA);
            first = false;
            this.skipNL();
            if (this.cur().type === TT.RPAREN)
                continue;
            // kwarg: name=value
            if ((this.cur().type === TT.IDENT || this.cur().type === TT.KW) &&
                this.peek(1).type === TT.ASSIGN) {
                const key = this.advance().value;
                this.advance(); // skip =
                this.skipNL();
                kwargs[key] = this.parseExpr();
            }
            else {
                this.skipNL();
                args.push(this.parseExpr());
            }
            this.skipNL();
        }
        return [args, kwargs];
    }
    parsePrimary() {
        const tok = this.cur();
        // Number
        if (tok.type === TT.INT) {
            this.advance();
            return { kind: 'NumberLit', value: parseInt(tok.value, 10), isInt: true, line: tok.line, col: tok.col };
        }
        if (tok.type === TT.FLOAT) {
            this.advance();
            return { kind: 'NumberLit', value: parseFloat(tok.value), isInt: false, line: tok.line, col: tok.col };
        }
        // String
        if (tok.type === TT.STRING) {
            this.advance();
            const inner = tok.value.slice(1, -1);
            return { kind: 'StringLit', value: inner, line: tok.line, col: tok.col };
        }
        // Boolean
        if (tok.type === TT.BOOL) {
            this.advance();
            return { kind: 'BoolLit', value: tok.value === 'true', line: tok.line, col: tok.col };
        }
        // na
        if (tok.type === TT.KW && tok.value === 'na') {
            this.advance();
            if (this.cur().type === TT.LPAREN) {
                this.advance();
                const [args, kwargs] = this.parseCallArgs();
                return {
                    kind: 'FuncCall',
                    func: { kind: 'Identifier', name: 'na', line: tok.line, col: tok.col },
                    args, kwargs, line: tok.line, col: tok.col,
                };
            }
            return { kind: 'NaLit', line: tok.line, col: tok.col };
        }
        // Identifier
        if (tok.type === TT.IDENT) {
            this.advance();
            return { kind: 'Identifier', name: tok.value, line: tok.line, col: tok.col };
        }
        // Type keywords as identifiers in expr context
        if (tok.type === TT.KW && TYPE_KWS.has(tok.value)) {
            this.advance();
            return { kind: 'Identifier', name: tok.value, line: tok.line, col: tok.col };
        }
        // Parentheses
        if (tok.type === TT.LPAREN) {
            this.advance();
            const expr = this.parseExpr();
            this.expect(TT.RPAREN);
            return expr;
        }
        // Array literal
        if (tok.type === TT.LBRACKET) {
            this.advance();
            const elements = [];
            while (this.cur().type !== TT.RBRACKET) {
                elements.push(this.parseExpr());
                if (this.cur().type === TT.COMMA)
                    this.advance();
            }
            this.expect(TT.RBRACKET);
            return { kind: 'ArrayLit', elements, line: tok.line, col: tok.col };
        }
        // switch as expression
        if (tok.type === TT.KW && tok.value === 'switch')
            return this.parseSwitch();
        // if as expression
        if (tok.type === TT.KW && tok.value === 'if')
            return this.parseIf();
        throw new ParseError(`Unexpected token ${ttName(tok.type)}('${tok.value}')`, tok);
    }
}
/** Convenience function. */
export function parse(tokens) {
    return new Parser(tokens).parse();
}

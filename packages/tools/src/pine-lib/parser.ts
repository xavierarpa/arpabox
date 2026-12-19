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

import type {
  Node, Program, NumberLit, StringLit, BoolLit, NaLit, ArrayLit,
  Identifier, DotAccess, IndexAccess, FuncCall, UnaryOp, BinOp,
  TernaryOp, MethodCall, VarDecl, Assignment, TypeDecl, IfStmt,
  ForStmt, WhileStmt, SwitchStmt, FuncDef, TupleUnpack,
  IndicatorDecl, PlotCall, PlotShapeCall, ExprStmt, BreakStmt, ContinueStmt,
  ImportStmt,
} from './ast.js';
import { program as mkProgram } from './ast.js';
import { TT, ttName, type Token } from './lexer.js';

// ─── Errors ─────────────────────────────────────────────────────────────────

export class ParseError extends Error {
  token: Token | null;
  constructor(msg: string, token?: Token) {
    const loc = token ? ` at L${token.line}:${token.col}` : '';
    super(`${msg}${loc}`);
    this.token = token ?? null;
  }
}

// ─── Type-hint keywords ─────────────────────────────────────────────────────

const TYPE_KWS = new Set([
  'int', 'float', 'bool', 'string', 'color', 'line', 'box', 'label', 'array',
]);

/** Identifiers that act as base types but aren't in the lexer KW set. */
const EXTRA_TYPE_IDENTS = new Set(['matrix', 'map', 'series', 'table', 'chart']);

/** Qualifiers that may prefix a type (e.g. `simple int`, `const string`). */
const TYPE_QUALIFIERS = new Set(['simple', 'const', 'input', 'series']);

// ─── Parser ─────────────────────────────────────────────────────────────────

export class Parser {
  private tokens: Token[];
  private pos = 0;
  /** Accumulated recoverable errors (top-level statements only). */
  errors: ParseError[] = [];

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  // ─── Helpers ────────────────────────────────────────────────────────

  private cur(): Token {
    return this.pos < this.tokens.length
      ? this.tokens[this.pos]
      : this.tokens[this.tokens.length - 1]; // EOF
  }

  private peek(offset = 0): Token {
    const idx = this.pos + offset;
    return idx < this.tokens.length
      ? this.tokens[idx]
      : this.tokens[this.tokens.length - 1];
  }

  private advance(): Token {
    const tok = this.cur();
    this.pos++;
    return tok;
  }

  private match(tt: TT, value?: string): Token | null {
    const tok = this.cur();
    if (tok.type === tt && (value === undefined || tok.value === value)) {
      return this.advance();
    }
    return null;
  }

  private expect(tt: TT, value?: string): Token {
    const tok = this.match(tt, value);
    if (!tok) {
      const c = this.cur();
      const expected = value !== undefined ? `${ttName(tt)}('${value}')` : ttName(tt);
      throw new ParseError(`Expected ${expected}, got ${ttName(c.type)}('${c.value}')`, c);
    }
    return tok;
  }

  private skipNL(): void {
    while (this.cur().type === TT.NEWLINE) this.advance();
  }

  /**
   * Pine allows continuation of an expression onto the next indented line.
   * If the next non-whitespace token matches (tt, value?), consume all
   * intervening NEWLINE/INDENT tokens and return the number of INDENT
   * tokens consumed (so the caller can balance DEDENTs at the end).
   * Returns -1 when no match (and does not advance).
   */
  private consumeWSBeforeOp(tt: TT, value?: string): number {
    let indents = 0;
    let i = this.pos;
    while (i < this.tokens.length) {
      const t = this.tokens[i];
      if (t.type === TT.NEWLINE) { i++; continue; }
      if (t.type === TT.INDENT) { i++; indents++; continue; }
      if (t.type === tt && (value === undefined || t.value === value)) {
        this.pos = i;
        return indents;
      }
      return -1;
    }
    return -1;
  }

  /** Consume N DEDENT tokens (skipping NEWLINEs between them). */
  private consumeDedents(count: number): void {
    for (let i = 0; i < count; i++) {
      this.skipNL();
      if (this.cur().type === TT.DEDENT) this.advance();
    }
  }

  private atBlockEnd(): boolean {
    const t = this.cur().type;
    return t === TT.DEDENT || t === TT.EOF;
  }

  // ─── Type-hint parsing ──────────────────────────────────────────────

  /** Returns true if token is a base type (KW or known ident). */
  private isBaseTypeToken(tok: Token): boolean {
    if (tok.type === TT.KW && TYPE_KWS.has(tok.value)) return true;
    if (tok.type === TT.IDENT && EXTRA_TYPE_IDENTS.has(tok.value)) return true;
    return false;
  }

  /**
   * Try to parse a type hint. Only consumes tokens when a valid type-hint
   * followed by an IDENT is found; otherwise rewinds and returns null.
   *
   * Supports:
   *   int | float | bool | ... | array | matrix | map | series | table
   *   TYPE<INNER>            — e.g. array<line>, map<string, float>
   *   TYPE[]                 — legacy array-of-type syntax
   *   QUALIFIER TYPE...      — simple int, const string, input float, series bool
   */
  private tryParseTypeHint(): string | null {
    const save = this.pos;
    let qualifier = '';

    // Optional qualifier
    const cur = this.cur();
    if (cur.type === TT.IDENT && TYPE_QUALIFIERS.has(cur.value)) {
      const next = this.peek(1);
      if (this.isBaseTypeToken(next)) {
        qualifier = cur.value + ' ';
        this.advance();
      }
    }

    // Base type
    const b = this.cur();
    if (!this.isBaseTypeToken(b)) {
      this.pos = save;
      return null;
    }
    let type = b.value;
    this.advance();

    // Generic: <A> or <A, B>
    if (this.cur().type === TT.LT) {
      this.advance();
      const inner: string[] = [];
      while (this.cur().type !== TT.GT && this.cur().type !== TT.EOF) {
        const t = this.cur();
        if (t.type === TT.COMMA) { inner.push(', '); this.advance(); continue; }
        if (t.type === TT.KW || t.type === TT.IDENT) {
          inner.push(t.value);
          this.advance();
        } else { this.pos = save; return null; }
      }
      if (this.cur().type !== TT.GT) { this.pos = save; return null; }
      this.advance();
      type += `<${inner.join('').trim()}>`;
    }
    // Legacy array suffix: TYPE[]
    else if (this.match(TT.LBRACKET)) {
      this.expect(TT.RBRACKET);
      type += '[]';
    }

    // Must be followed by an identifier (variable / param / field name)
    if (this.cur().type !== TT.IDENT) {
      this.pos = save;
      return null;
    }
    return qualifier + type;
  }

  // ─── Program ────────────────────────────────────────────────────────

  parse(): Program {
    const prog = mkProgram();
    this.skipNL();

    // //@version=5
    if (this.cur().type === TT.ANNOTATION) {
      const tok = this.advance();
      if (tok.value.includes('version')) {
        const v = parseInt(tok.value.split('=').pop()!.trim(), 10);
        if (!isNaN(v)) prog.version = v;
      }
      this.skipNL();
    }

    while (this.cur().type !== TT.EOF) {
      try {
        const stmt = this.parseStatement();
        if (stmt) prog.statements.push(stmt);
      } catch (e) {
        if (e instanceof ParseError) {
          this.errors.push(e);
          this.syncToNewline();
        } else {
          throw e;
        }
      }
      this.skipNL();
    }

    return prog;
  }

  /** Skip tokens until the next NEWLINE or EOF to recover from a parse error. */
  private syncToNewline(): void {
    while (
      this.cur().type !== TT.NEWLINE &&
      this.cur().type !== TT.EOF &&
      this.cur().type !== TT.DEDENT
    ) {
      this.advance();
    }
    // Consume the terminator so the loop doesn't re-process it.
    if (this.cur().type === TT.NEWLINE || this.cur().type === TT.DEDENT) {
      this.advance();
    }
  }

  // ─── Statement ──────────────────────────────────────────────────────

  private parseStatement(): Node | null {
    this.skipNL();
    const cur = this.cur();
    if (cur.type === TT.EOF) return null;
    if (cur.type === TT.DEDENT) { this.advance(); return null; }

    // export — transparent modifier; marks next FuncDef as exported
    if (cur.type === TT.KW && cur.value === 'export') {
      this.advance();
      const next = this.parseStatement();
      if (next && next.kind === 'FuncDef') (next as FuncDef).isExport = true;
      return next;
    }
    // import <user>/<name>[/<version>] [as <alias>]
    if (cur.type === TT.KW && cur.value === 'import') return this.parseImport();
    // type declaration
    if (cur.type === TT.KW && cur.value === 'type') return this.parseTypeDecl();
    // var / varip
    if (cur.type === TT.KW && (cur.value === 'var' || cur.value === 'varip')) return this.parseVarDecl();
    // if
    if (cur.type === TT.KW && cur.value === 'if') return this.parseIf();
    // for
    if (cur.type === TT.KW && cur.value === 'for') return this.parseFor();
    // while
    if (cur.type === TT.KW && cur.value === 'while') return this.parseWhile();
    // switch
    if (cur.type === TT.KW && cur.value === 'switch') return this.parseSwitch();
    // break / continue
    if (cur.type === TT.KW && cur.value === 'break') {
      this.advance(); this.skipNL();
      return { kind: 'BreakStmt', line: cur.line, col: cur.col } as BreakStmt;
    }
    if (cur.type === TT.KW && cur.value === 'continue') {
      this.advance(); this.skipNL();
      return { kind: 'ContinueStmt', line: cur.line, col: cur.col } as ContinueStmt;
    }
    // indicator() / strategy() / library()
    if (cur.type === TT.IDENT && (cur.value === 'indicator' || cur.value === 'strategy' || cur.value === 'library')) {
      if (this.peek(1).type === TT.LPAREN) return this.parseIndicatorDecl();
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
        if (t.type === TT.LBRACKET) depth++;
        else if (t.type === TT.RBRACKET) {
          depth--;
          if (depth === 0 && i + 1 < this.tokens.length && this.tokens[i + 1].type === TT.ASSIGN) {
            isUnpack = true;
          }
          break;
        }
      }
      if (isUnpack) return this.parseTupleUnpack();
    }
    // Function def: name(params) =>
    if (cur.type === TT.IDENT && this.isFuncDef()) return this.parseFuncDef();
    // Declaration, assignment, or expression
    return this.parseDeclOrAssignOrExpr();
  }

  // ─── Function def detection ─────────────────────────────────────────

  private isFuncDef(): boolean {
    const save = this.pos;
    try {
      if (this.cur().type !== TT.IDENT) return false;
      this.pos++;
      if (this.cur().type !== TT.LPAREN) return false;
      let depth = 1;
      this.pos++;
      while (this.pos < this.tokens.length && depth > 0) {
        if (this.cur().type === TT.LPAREN) depth++;
        else if (this.cur().type === TT.RPAREN) depth--;
        this.pos++;
      }
      this.skipNL();
      return this.cur().type === TT.ARROW;
    } finally {
      this.pos = save;
    }
  }

  // ─── Functions ──────────────────────────────────────────────────────

  private parseFuncDef(): FuncDef {
    const tok = this.cur();
    const name = this.expect(TT.IDENT).value;
    this.expect(TT.LPAREN);
    const params: [string, string | null][] = [];
    while (!this.match(TT.RPAREN)) {
      if (params.length) this.expect(TT.COMMA);
      const typeHint = this.tryParseTypeHint();
      const paramName = this.expect(TT.IDENT).value;
      params.push([paramName, typeHint]);
    }
    this.expect(TT.ARROW);
    this.skipNL();
    const body = this.parseBlock();
    return { kind: 'FuncDef', name, params, body, line: tok.line, col: tok.col };
  }

  // ─── Type declaration ───────────────────────────────────────────────

  private parseTypeDecl(): TypeDecl {
    const tok = this.expect(TT.KW, 'type');
    const name = this.expect(TT.IDENT).value;
    this.skipNL();
    const fields: VarDecl[] = [];
    if (this.match(TT.INDENT)) {
      while (!this.atBlockEnd()) {
        this.skipNL();
        if (this.atBlockEnd()) break;
        const fieldType = this.tryParseTypeHint();
        const fieldName = this.expect(TT.IDENT).value;
        let def: Node | null = null;
        if (this.match(TT.ASSIGN)) def = this.parseExpr();
        fields.push({
          kind: 'VarDecl', name: fieldName, typeHint: fieldType,
          value: def, isVar: false, isVarip: false,
          line: this.cur().line, col: this.cur().col,
        });
        this.skipNL();
      }
      if (this.cur().type === TT.DEDENT) this.advance();
    }
    return { kind: 'TypeDecl', name, fields, line: tok.line, col: tok.col };
  }

  // ─── var / varip ────────────────────────────────────────────────────

  private parseVarDecl(): VarDecl {
    const tok = this.cur();
    const isVar = this.match(TT.KW, 'var') !== null;
    const isVarip = !isVar && this.match(TT.KW, 'varip') !== null;
    const typeHint = this.tryParseTypeHint();
    const name = this.expect(TT.IDENT).value;
    let value: Node | null = null;
    if (this.match(TT.ASSIGN)) value = this.parseExpr();
    this.skipNL();
    return {
      kind: 'VarDecl', name, typeHint, value,
      isVar: isVar || isVarip, isVarip,
      line: tok.line, col: tok.col,
    };
  }

  // ─── if / else if / else ────────────────────────────────────────────

  private parseIf(): IfStmt {
    const tok = this.expect(TT.KW, 'if');
    const cond = this.parseExpr();
    this.skipNL();
    const body = this.parseBlock();
    const elseifClauses: [Node, Node[]][] = [];
    let elseBody: Node[] = [];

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
        } else {
          this.skipNL();
          elseBody = this.parseBlock();
          break;
        }
      } else break;
    }

    return {
      kind: 'IfStmt', cond, body,
      elseifClauses, elseBody,
      line: tok.line, col: tok.col,
    };
  }

  // ─── for ────────────────────────────────────────────────────────────

  private parseFor(): ForStmt {
    const tok = this.expect(TT.KW, 'for');
    const varName = this.expect(TT.IDENT).value;
    this.expect(TT.ASSIGN);
    const start = this.parseExpr();
    this.expect(TT.KW, 'to');
    const end = this.parseExpr();
    let step: Node | null = null;
    if (this.match(TT.KW, 'by')) step = this.parseExpr();
    this.skipNL();
    const body = this.parseBlock();
    return { kind: 'ForStmt', var: varName, start, end, step, body, line: tok.line, col: tok.col };
  }

  // ─── while ──────────────────────────────────────────────────────────

  private parseWhile(): WhileStmt {
    const tok = this.expect(TT.KW, 'while');
    const cond = this.parseExpr();
    this.skipNL();
    const body = this.parseBlock();
    return { kind: 'WhileStmt', cond, body, line: tok.line, col: tok.col };
  }

  // ─── switch ─────────────────────────────────────────────────────────

  private parseSwitch(): SwitchStmt {
    const tok = this.expect(TT.KW, 'switch');
    let expr: Node | null = null;
    if (this.cur().type !== TT.NEWLINE && this.cur().type !== TT.INDENT) {
      expr = this.parseExpr();
    }
    this.skipNL();
    const cases: [Node | null, Node[]][] = [];
    if (this.match(TT.INDENT)) {
      while (!this.atBlockEnd()) {
        this.skipNL();
        if (this.atBlockEnd()) break;
        let caseCond: Node | null = null;
        if (this.cur().type !== TT.ARROW) caseCond = this.parseExpr();
        this.expect(TT.ARROW);
        this.skipNL();
        let caseBody: Node[];
        if (this.cur().type === TT.INDENT) {
          caseBody = this.parseBlock();
        } else {
          const caseExpr = this.parseExpr();
          caseBody = [{ kind: 'ExprStmt', expr: caseExpr, line: caseExpr.line, col: caseExpr.col ?? 0 } as ExprStmt];
          this.skipNL();
        }
        cases.push([caseCond, caseBody]);
      }
      if (this.cur().type === TT.DEDENT) this.advance();
    }
    return { kind: 'SwitchStmt', expr, cases, line: tok.line, col: tok.col };
  }

  // ─── import <user>/<name>[/<version>] [as <alias>] ─────────────────

  private parseImport(): ImportStmt {
    const tok = this.advance(); // consume 'import'
    const user = this.expectIdent('import user name');
    this.expect(TT.SLASH);
    const name = this.expectIdent('import library name');
    let version: string | null = null;
    if (this.cur().type === TT.SLASH) {
      this.advance();
      const v = this.cur();
      if (v.type === TT.INT || v.type === TT.IDENT) {
        version = String(v.value);
        this.advance();
      } else {
        throw new ParseError(`Expected import version after '/', got ${ttName(v.type)}`, v);
      }
    }
    // Optional `as <alias>` — 'as' is not a keyword, it lexes as IDENT.
    let alias = name;
    const asTok = this.cur();
    if (asTok.type === TT.IDENT && asTok.value === 'as') {
      this.advance();
      alias = this.expectIdent('import alias');
    }
    this.skipNL();
    return { kind: 'ImportStmt', user, name, version, alias, line: tok.line, col: tok.col };
  }

  private expectIdent(what: string): string {
    const t = this.cur();
    if (t.type !== TT.IDENT) {
      throw new ParseError(`Expected ${what}, got ${ttName(t.type)} '${t.value}'`, t);
    }
    this.advance();
    return String(t.value);
  }

  // ─── indicator() / strategy() ───────────────────────────────────────

  private parseIndicatorDecl(): IndicatorDecl {
    const tok = this.cur();
    const declKind = tok.value as 'indicator' | 'strategy' | 'library';
    const expr = this.parseExpr();
    this.skipNL();
    if (expr.kind === 'FuncCall') {
      const fc = expr as FuncCall;
      return { kind: 'IndicatorDecl', declKind, args: fc.args, kwargs: fc.kwargs, line: tok.line, col: tok.col };
    }
    return { kind: 'IndicatorDecl', declKind, args: [], kwargs: {}, line: tok.line, col: tok.col };
  }

  // ─── plot / plotshape ───────────────────────────────────────────────

  private parsePlot(): PlotCall | PlotShapeCall {
    const tok = this.cur();
    const expr = this.parseExpr();
    this.skipNL();
    if (expr.kind === 'FuncCall') {
      const fc = expr as FuncCall;
      if (tok.value === 'plotshape') {
        return { kind: 'PlotShapeCall', args: fc.args, kwargs: fc.kwargs, line: tok.line, col: tok.col };
      }
      return { kind: 'PlotCall', funcName: tok.value, args: fc.args, kwargs: fc.kwargs, line: tok.line, col: tok.col };
    }
    return { kind: 'PlotCall', funcName: tok.value, args: [], kwargs: {}, line: tok.line, col: tok.col };
  }

  // ─── Tuple unpack ───────────────────────────────────────────────────

  private parseTupleUnpack(): TupleUnpack {
    const tok = this.expect(TT.LBRACKET);
    const names: string[] = [];
    while (!this.match(TT.RBRACKET)) {
      if (names.length) this.expect(TT.COMMA);
      names.push(this.expect(TT.IDENT).value);
    }
    this.expect(TT.ASSIGN);
    const value = this.parseExpr();
    this.skipNL();
    return { kind: 'TupleUnpack', names, value, line: tok.line, col: tok.col };
  }

  // ─── Decl / assign / expr ──────────────────────────────────────────

  private parseDeclOrAssignOrExpr(): Node {
    const cur = this.cur();

    // Type followed by name: float x = ...  | array<line> xs = ...
    const typeHint = this.tryParseTypeHint();
    if (typeHint !== null) {
      const name = this.expect(TT.IDENT).value;
      let value: Node | null = null;
      if (this.match(TT.ASSIGN)) value = this.parseExpr();
      this.skipNL();
      return {
        kind: 'VarDecl', name, typeHint, value,
        isVar: false, isVarip: false,
        line: cur.line, col: cur.col,
      } as VarDecl;
    }

    const expr = this.parseExpr();
    const opTok = this.cur();
    if (
      opTok.type === TT.ASSIGN || opTok.type === TT.REASSIGN ||
      opTok.type === TT.PLUS_EQ || opTok.type === TT.MINUS_EQ ||
      opTok.type === TT.STAR_EQ || opTok.type === TT.SLASH_EQ
    ) {
      const op = this.advance().value;
      const value = this.parseExpr();
      this.skipNL();
      if (op === '=') {
        if (expr.kind === 'Identifier') {
          return {
            kind: 'VarDecl', name: (expr as Identifier).name,
            typeHint: null, value, isVar: false, isVarip: false,
            line: cur.line, col: cur.col,
          } as VarDecl;
        }
        return { kind: 'Assignment', target: expr, op: ':=', value, line: cur.line, col: cur.col } as Assignment;
      }
      return { kind: 'Assignment', target: expr, op, value, line: cur.line, col: cur.col } as Assignment;
    }

    this.skipNL();
    return { kind: 'ExprStmt', expr, line: cur.line, col: cur.col } as ExprStmt;
  }

  // ─── Block ──────────────────────────────────────────────────────────

  private parseBlock(): Node[] {
    const stmts: Node[] = [];
    if (!this.match(TT.INDENT)) {
      const stmt = this.parseStatement();
      if (stmt) stmts.push(stmt);
      return stmts;
    }
    while (!this.atBlockEnd()) {
      this.skipNL();
      if (this.atBlockEnd()) break;
      const stmt = this.parseStatement();
      if (stmt) stmts.push(stmt);
    }
    if (this.cur().type === TT.DEDENT) this.advance();
    return stmts;
  }

  // ═══════════════════════════════════════════════════════════════════
  //  EXPRESSIONS — Operator precedence
  // ═══════════════════════════════════════════════════════════════════

  private parseExpr(): Node { return this.parseTernary(); }

  private parseTernary(): Node {
    const expr = this.parseOr();
    // Support continuation of ternary onto indented next line(s):
    //   x = cond
    //       ? a
    //       : b
    const indents = this.consumeWSBeforeOp(TT.QUESTION);
    if (indents >= 0 && this.match(TT.QUESTION)) {
      this.skipNL();
      const thenIndent = this.match(TT.INDENT) ? 1 : 0;
      const thenVal = this.parseOr();
      if (thenIndent) { this.skipNL(); this.match(TT.DEDENT); }
      const colonIndents = this.consumeWSBeforeOp(TT.COLON);
      if (colonIndents < 0) this.expect(TT.COLON);
      else this.advance();
      this.skipNL();
      const elseIndent = this.match(TT.INDENT) ? 1 : 0;
      const elseVal = this.parseTernary();
      if (elseIndent) { this.skipNL(); this.match(TT.DEDENT); }
      this.consumeDedents(indents + colonIndents);
      return { kind: 'TernaryOp', cond: expr, thenVal, elseVal, line: expr.line, col: expr.col ?? 0 } as TernaryOp;
    }
    if (this.match(TT.QUESTION)) {
      const thenVal = this.parseOr();
      this.expect(TT.COLON);
      const elseVal = this.parseTernary();
      return { kind: 'TernaryOp', cond: expr, thenVal, elseVal, line: expr.line, col: expr.col ?? 0 } as TernaryOp;
    }
    return expr;
  }

  private parseOr(): Node {
    let left = this.parseAnd();
    while (this.cur().type === TT.KW && this.cur().value === 'or') {
      this.advance();
      this.skipNL();
      const hadIndent = !!this.match(TT.INDENT);
      const right = this.parseAnd();
      if (hadIndent) { this.skipNL(); this.match(TT.DEDENT); }
      left = { kind: 'BinOp', op: 'or', left, right, line: left.line, col: left.col ?? 0 } as BinOp;
    }
    return left;
  }

  private parseAnd(): Node {
    let left = this.parseNot();
    while (this.cur().type === TT.KW && this.cur().value === 'and') {
      this.advance();
      this.skipNL();
      const hadIndent = !!this.match(TT.INDENT);
      const right = this.parseNot();
      if (hadIndent) { this.skipNL(); this.match(TT.DEDENT); }
      left = { kind: 'BinOp', op: 'and', left, right, line: left.line, col: left.col ?? 0 } as BinOp;
    }
    return left;
  }

  private parseNot(): Node {
    if (this.cur().type === TT.KW && this.cur().value === 'not') {
      const tok = this.advance();
      const operand = this.parseNot();
      return { kind: 'UnaryOp', op: 'not', operand, line: tok.line, col: tok.col } as UnaryOp;
    }
    return this.parseComparison();
  }

  private parseComparison(): Node {
    let left = this.parseAdditive();
    while (
      this.cur().type === TT.EQ || this.cur().type === TT.NEQ ||
      this.cur().type === TT.LT || this.cur().type === TT.GT ||
      this.cur().type === TT.LTE || this.cur().type === TT.GTE
    ) {
      const op = this.advance().value;
      const right = this.parseAdditive();
      left = { kind: 'BinOp', op, left, right, line: left.line, col: left.col ?? 0 } as BinOp;
    }
    return left;
  }

  private parseAdditive(): Node {
    let left = this.parseMultiplicative();
    while (this.cur().type === TT.PLUS || this.cur().type === TT.MINUS) {
      const op = this.advance().value;
      const right = this.parseMultiplicative();
      left = { kind: 'BinOp', op, left, right, line: left.line, col: left.col ?? 0 } as BinOp;
    }
    return left;
  }

  private parseMultiplicative(): Node {
    let left = this.parseUnary();
    while (this.cur().type === TT.STAR || this.cur().type === TT.SLASH || this.cur().type === TT.PERCENT) {
      const op = this.advance().value;
      const right = this.parseUnary();
      left = { kind: 'BinOp', op, left, right, line: left.line, col: left.col ?? 0 } as BinOp;
    }
    return left;
  }

  private parseUnary(): Node {
    if (this.cur().type === TT.MINUS) {
      const tok = this.advance();
      const operand = this.parseUnary();
      return { kind: 'UnaryOp', op: '-', operand, line: tok.line, col: tok.col } as UnaryOp;
    }
    return this.parsePostfix();
  }

  private parsePostfix(): Node {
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
            expr = { kind: 'MethodCall', obj: expr, method: member, args, kwargs, line: expr.line, col: expr.col ?? 0 } as MethodCall;
          } else {
            expr = { kind: 'DotAccess', obj: expr, member, line: expr.line, col: expr.col ?? 0 } as DotAccess;
          }
        } else {
          throw new ParseError(`Expected member name after '.', got ${ttName(c.type)}('${c.value}')`, c);
        }
      }
      // Index access
      else if (this.cur().type === TT.LBRACKET) {
        this.advance();
        const idx = this.parseExpr();
        this.expect(TT.RBRACKET);
        expr = { kind: 'IndexAccess', obj: expr, index: idx, line: expr.line, col: expr.col ?? 0 } as IndexAccess;
      }
      // Function call
      else if (this.cur().type === TT.LPAREN && (expr.kind === 'Identifier' || expr.kind === 'DotAccess')) {
        this.advance();
        const [args, kwargs] = this.parseCallArgs();
        expr = { kind: 'FuncCall', func: expr, args, kwargs, line: expr.line, col: expr.col ?? 0 } as FuncCall;
      }
      else break;
    }
    return expr;
  }

  private parseCallArgs(): [Node[], Record<string, Node>] {
    const args: Node[] = [];
    const kwargs: Record<string, Node> = {};
    let first = true;

    while (!this.match(TT.RPAREN)) {
      if (!first) this.expect(TT.COMMA);
      first = false;
      this.skipNL();
      if (this.cur().type === TT.RPAREN) continue;

      // kwarg: name=value
      if (
        (this.cur().type === TT.IDENT || this.cur().type === TT.KW) &&
        this.peek(1).type === TT.ASSIGN
      ) {
        const key = this.advance().value;
        this.advance(); // skip =
        this.skipNL();
        kwargs[key] = this.parseExpr();
      } else {
        this.skipNL();
        args.push(this.parseExpr());
      }
      this.skipNL();
    }
    return [args, kwargs];
  }

  private parsePrimary(): Node {
    const tok = this.cur();

    // Number
    if (tok.type === TT.INT) {
      this.advance();
      return { kind: 'NumberLit', value: parseInt(tok.value, 10), isInt: true, line: tok.line, col: tok.col } as NumberLit;
    }
    if (tok.type === TT.FLOAT) {
      this.advance();
      return { kind: 'NumberLit', value: parseFloat(tok.value), isInt: false, line: tok.line, col: tok.col } as NumberLit;
    }

    // String
    if (tok.type === TT.STRING) {
      this.advance();
      const inner = tok.value.slice(1, -1);
      return { kind: 'StringLit', value: inner, line: tok.line, col: tok.col } as StringLit;
    }

    // Boolean
    if (tok.type === TT.BOOL) {
      this.advance();
      return { kind: 'BoolLit', value: tok.value === 'true', line: tok.line, col: tok.col } as BoolLit;
    }

    // na
    if (tok.type === TT.KW && tok.value === 'na') {
      this.advance();
      if (this.cur().type === TT.LPAREN) {
        this.advance();
        const [args, kwargs] = this.parseCallArgs();
        return {
          kind: 'FuncCall',
          func: { kind: 'Identifier', name: 'na', line: tok.line, col: tok.col } as Identifier,
          args, kwargs, line: tok.line, col: tok.col,
        } as FuncCall;
      }
      return { kind: 'NaLit', line: tok.line, col: tok.col } as NaLit;
    }

    // Identifier
    if (tok.type === TT.IDENT) {
      this.advance();
      return { kind: 'Identifier', name: tok.value, line: tok.line, col: tok.col } as Identifier;
    }

    // Type keywords as identifiers in expr context
    if (tok.type === TT.KW && TYPE_KWS.has(tok.value)) {
      this.advance();
      return { kind: 'Identifier', name: tok.value, line: tok.line, col: tok.col } as Identifier;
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
      const elements: Node[] = [];
      while (this.cur().type !== TT.RBRACKET) {
        elements.push(this.parseExpr());
        if (this.cur().type === TT.COMMA) this.advance();
      }
      this.expect(TT.RBRACKET);
      return { kind: 'ArrayLit', elements, line: tok.line, col: tok.col } as ArrayLit;
    }

    // switch as expression
    if (tok.type === TT.KW && tok.value === 'switch') return this.parseSwitch();

    // if as expression
    if (tok.type === TT.KW && tok.value === 'if') return this.parseIf();

    throw new ParseError(`Unexpected token ${ttName(tok.type)}('${tok.value}')`, tok);
  }
}

/** Convenience function. */
export function parse(tokens: Token[]): Program {
  const p = new Parser(tokens);
  const program = p.parse();
  // Back-compat: throw the first error so existing callers keep their behavior.
  if (p.errors.length) throw p.errors[0];
  return program;
}

/** Non-throwing variant: returns a partial AST together with all recoverable errors. */
export function parseWithErrors(tokens: Token[]): { program: Program; errors: ParseError[] } {
  const p = new Parser(tokens);
  const program = p.parse();
  return { program, errors: p.errors };
}

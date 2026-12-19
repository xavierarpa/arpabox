/** AST node definitions for Pine Script v5. */

// ─── Base ───────────────────────────────────────────────────────────────────
export interface Node {
  kind: string;
  line: number;
  col: number;
}

// ─── Program ────────────────────────────────────────────────────────────────
export interface Program extends Node {
  kind: 'Program';
  version: number;
  statements: Node[];
}

// ─── Expressions ────────────────────────────────────────────────────────────
export interface NumberLit extends Node {
  kind: 'NumberLit';
  value: number;
  isInt: boolean;
}

export interface StringLit extends Node {
  kind: 'StringLit';
  value: string;
}

export interface BoolLit extends Node {
  kind: 'BoolLit';
  value: boolean;
}

export interface NaLit extends Node {
  kind: 'NaLit';
}

export interface ArrayLit extends Node {
  kind: 'ArrayLit';
  elements: Node[];
}

export interface Identifier extends Node {
  kind: 'Identifier';
  name: string;
}

export interface DotAccess extends Node {
  kind: 'DotAccess';
  obj: Node;
  member: string;
}

export interface IndexAccess extends Node {
  kind: 'IndexAccess';
  obj: Node;
  index: Node;
}

export interface FuncCall extends Node {
  kind: 'FuncCall';
  func: Node;
  args: Node[];
  kwargs: Record<string, Node>;
}

export interface UnaryOp extends Node {
  kind: 'UnaryOp';
  op: string;
  operand: Node;
}

export interface BinOp extends Node {
  kind: 'BinOp';
  op: string;
  left: Node;
  right: Node;
}

export interface TernaryOp extends Node {
  kind: 'TernaryOp';
  cond: Node;
  thenVal: Node;
  elseVal: Node;
}

export interface MethodCall extends Node {
  kind: 'MethodCall';
  obj: Node;
  method: string;
  args: Node[];
  kwargs: Record<string, Node>;
}

// ─── Declarations ───────────────────────────────────────────────────────────
export interface VarDecl extends Node {
  kind: 'VarDecl';
  name: string;
  typeHint: string | null;
  value: Node | null;
  isVar: boolean;
  isVarip: boolean;
}

export interface Assignment extends Node {
  kind: 'Assignment';
  target: Node;
  op: string;
  value: Node;
}

export interface TypeDecl extends Node {
  kind: 'TypeDecl';
  name: string;
  fields: VarDecl[];
}

// ─── Control flow ───────────────────────────────────────────────────────────
export interface IfStmt extends Node {
  kind: 'IfStmt';
  cond: Node;
  body: Node[];
  elseifClauses: [Node, Node[]][];
  elseBody: Node[];
}

export interface ForStmt extends Node {
  kind: 'ForStmt';
  var: string;
  start: Node;
  end: Node;
  step: Node | null;
  body: Node[];
}

export interface WhileStmt extends Node {
  kind: 'WhileStmt';
  cond: Node;
  body: Node[];
}

export interface BreakStmt extends Node {
  kind: 'BreakStmt';
}

export interface ContinueStmt extends Node {
  kind: 'ContinueStmt';
}

export interface SwitchStmt extends Node {
  kind: 'SwitchStmt';
  expr: Node | null;
  cases: [Node | null, Node[]][];
}

// ─── Functions ──────────────────────────────────────────────────────────────
export interface FuncDef extends Node {
  kind: 'FuncDef';
  name: string;
  params: [string, string | null][];
  body: Node[];
  isExport?: boolean;
}

export interface TupleUnpack extends Node {
  kind: 'TupleUnpack';
  names: string[];
  value: Node;
}

// ─── Pine built-ins ─────────────────────────────────────────────────────────
export interface IndicatorDecl extends Node {
  kind: 'IndicatorDecl';
  /** Which declaration was used: indicator / strategy / library. */
  declKind?: 'indicator' | 'strategy' | 'library';
  args: Node[];
  kwargs: Record<string, Node>;
}

export interface PlotCall extends Node {
  kind: 'PlotCall';
  funcName: string;
  args: Node[];
  kwargs: Record<string, Node>;
}

export interface PlotShapeCall extends Node {
  kind: 'PlotShapeCall';
  args: Node[];
  kwargs: Record<string, Node>;
}

// ─── Expression as statement ────────────────────────────────────────────────
export interface ExprStmt extends Node {
  kind: 'ExprStmt';
  expr: Node;
}

// ─── Module imports ─────────────────────────────────────────────────────────
/** Pine library import: `import <user>/<name>/<version> [as <alias>]`. */
export interface ImportStmt extends Node {
  kind: 'ImportStmt';
  user: string;
  name: string;
  /** Version segment (numeric in Pine, kept as string for forward-compat). */
  version: string | null;
  /** Alias name; defaults to `name` when `as` is omitted. */
  alias: string;
}

// ─── Factory helpers ────────────────────────────────────────────────────────

export function program(version = 5, statements: Node[] = []): Program {
  return { kind: 'Program', version, statements, line: 0, col: 0 };
}

export function numberLit(value: number, isInt: boolean, line = 0, col = 0): NumberLit {
  return { kind: 'NumberLit', value, isInt, line, col };
}

export function stringLit(value: string, line = 0, col = 0): StringLit {
  return { kind: 'StringLit', value, line, col };
}

export function boolLit(value: boolean, line = 0, col = 0): BoolLit {
  return { kind: 'BoolLit', value, line, col };
}

export function naLit(line = 0, col = 0): NaLit {
  return { kind: 'NaLit', line, col };
}

export function ident(name: string, line = 0, col = 0): Identifier {
  return { kind: 'Identifier', name, line, col };
}

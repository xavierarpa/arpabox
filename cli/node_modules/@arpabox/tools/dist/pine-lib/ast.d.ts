/** AST node definitions for Pine Script v5. */
export interface Node {
    kind: string;
    line: number;
    col: number;
}
export interface Program extends Node {
    kind: 'Program';
    version: number;
    statements: Node[];
}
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
export interface ExprStmt extends Node {
    kind: 'ExprStmt';
    expr: Node;
}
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
export declare function program(version?: number, statements?: Node[]): Program;
export declare function numberLit(value: number, isInt: boolean, line?: number, col?: number): NumberLit;
export declare function stringLit(value: string, line?: number, col?: number): StringLit;
export declare function boolLit(value: boolean, line?: number, col?: number): BoolLit;
export declare function naLit(line?: number, col?: number): NaLit;
export declare function ident(name: string, line?: number, col?: number): Identifier;

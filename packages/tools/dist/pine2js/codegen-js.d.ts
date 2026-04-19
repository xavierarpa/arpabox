/** Codegen JS — generates JavaScript code from a Pine Script AST.
 *
 * Produces a .js file that uses the pine2js runtime to emulate
 * bar-by-bar Pine Script execution in the browser.
 */
import type { Node, Program } from '../pine-lib/ast.js';
export declare class JavaScriptGenerator {
    private lines;
    private _indent;
    private _varNames;
    private _toplevelNames;
    private _typeNames;
    private _funcNames;
    private emit;
    private blockOpen;
    private blockClose;
    generate(prog: Program, settings?: Record<string, unknown>): string;
    private genFactory;
    private genFuncDef;
    private genStmtWithReturn;
    private genIfReturn;
    private genSwitchReturn;
    private genBranchWithReturn;
    private genVarInit;
    private genStmt;
    private genVarDecl;
    private genAssignment;
    private genIf;
    private genFor;
    private genWhile;
    private genSwitch;
    private genTupleUnpack;
    private genPlot;
    private genPlotshape;
    genExpr(node: Node): string;
    private translateDotAccess;
    private genFuncCall;
    private genMethodCall;
    private translateFunc;
    private genSwitchExpr;
    private genIfExpr;
    private jsName;
    private toCamel;
    private collectIdents;
}
/** Public entry: generate JavaScript source from a Pine AST. */
export declare function generate(prog: Program, settings?: Record<string, unknown>): string;

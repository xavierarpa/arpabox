/** Codegen JS — generates JavaScript code from a Pine Script AST.
 *
 * Produces a .js file that uses the pine2js runtime to emulate
 * bar-by-bar Pine Script execution in the browser.
 */
import type { Node, Program } from '../pine-lib/ast.js';
export interface GenerateOptions {
    /** Output module format. Default 'cjs' for backward compatibility. */
    moduleFormat?: 'cjs' | 'esm';
    /** Runtime import specifier (without extension). Default './pine-runtime'. */
    runtimeSpecifier?: string;
    /** Emit a Source Map v3 inline as a `//# sourceMappingURL=` data URI. */
    inlineSourceMap?: boolean;
    /** Logical source file name (used in the source map `sources` array). */
    sourceName?: string;
}
/** Minimal Source Map v3 payload returned by `generateWithSourceMap`. */
export interface SourceMap {
    version: 3;
    file: string;
    sources: string[];
    sourcesContent?: string[];
    names: string[];
    mappings: string;
}
export declare class JavaScriptGenerator {
    private lines;
    private _indent;
    private _varNames;
    private _toplevelNames;
    private _typeNames;
    private _funcNames;
    private _pineLine;
    private _pineCol;
    private _mappings;
    private emit;
    private blockOpen;
    private blockClose;
    generate(prog: Program, settings?: Record<string, unknown>, options?: GenerateOptions): string;
    /** Build a Source Map v3 from the accumulated per-line mappings. */
    buildSourceMap(sourceName: string): SourceMap;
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
    private genExprForValue;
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
    private assembleArgs;
    private translateFunc;
    private genSwitchExpr;
    private genIfExpr;
    private jsName;
    private toCamel;
    private collectIdents;
    /**
     * Recursively walks any value (Node, array, or plain object) and collects
     * identifiers from every Node it encounters.
     *
     * This intentionally handles arbitrarily deep nesting of arrays (e.g.
     * `SwitchStmt.cases: Array<[Expr | null, Stmt[]]>`), plain objects, and
     * mixed structures. Only the original `node` itself is skipped — callers
     * already added its identifier at entry.
     */
    private collectIdentsFromValue;
}
/** Public entry: generate JavaScript source from a Pine AST. */
export declare function generate(prog: Program, settings?: Record<string, unknown>, options?: GenerateOptions): string;
/** Generate JavaScript along with a Source Map v3 mapping output → `.pine` lines. */
export declare function generateWithSourceMap(prog: Program, settings?: Record<string, unknown>, options?: GenerateOptions): {
    code: string;
    map: SourceMap;
};

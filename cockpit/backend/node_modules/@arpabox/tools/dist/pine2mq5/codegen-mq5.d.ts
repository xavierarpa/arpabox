/** Codegen MQ5 — generates MQL5 indicator code from a Pine Script AST.
 *
 * Produces an .mq5 file using native MQL5 API: ObjectCreate, buffers, etc.
 * Conventions: AB_ prefix on helpers, MAGIC_NUMBER = 202604.
 */
import type { Node, Program } from '../pine-lib/ast.js';
export declare class MQ5Generator {
    private lines;
    private _indent;
    private _varNames;
    private _toplevelNames;
    private _typeNames;
    private _funcNames;
    private _inputs;
    private _inputMethodCalls;
    private _indicatorName;
    private _isStrategy;
    private _hasMa500;
    private _bufferCount;
    private _plotCount;
    private _boxCounterVar;
    private _lineCounterVar;
    private _labelCounterVar;
    private _inFuncDef;
    private _currentFuncParams;
    /** Map from func name -> tuple arity (for funcs whose body terminates with ArrayLit). */
    private _tupleReturnFuncs;
    /** Funcs whose body terminates in a returnable expression (incl. via if/else). */
    private _returnableFuncs;
    /** Element MQL5 type for declared Pine arrays (e.g. ab_lines -> string). */
    private _arrayElemTypes;
    private emit;
    private emitRaw;
    private blockOpen;
    private blockClose;
    generate(prog: Program, _settings?: Record<string, unknown>): string;
    private generateIndicator;
    private generateEA;
    private emitEAProperties;
    private emitEAOnInit;
    private emitEAOnDeinit;
    private emitEAOnTick;
    private emitStrategyHelpers;
    private collectMetadata;
    private isInputCall;
    private extractIndicatorName;
    private extractPlotTitle;
    private emitHeader;
    private emitProperties;
    private emitInputs;
    private inputTypeToMql5;
    private pineInputNameToMql5;
    private genInputDefault;
    /** MQL5 `input` defaults must be compile-time constants. Replace function calls
     * and hex literals with safe fallbacks so the file at least parses. */
    private sanitizeInputDefault;
    private extractKwargStr;
    private extractFirstArgStr;
    private emitConstants;
    private emitBuffers;
    private emitGlobalState;
    private genStruct;
    private emitHelperFunctions;
    private emitDrawingHelpers;
    private emitTupleStructs;
    private genFuncDef;
    /** Emit a function body where the terminal expression of every branch becomes a return. */
    private emitFuncBodyAsReturning;
    private emitSwitchReturning;
    private emitIfStmtReturning;
    private inferFuncReturnType;
    private emitOnInit;
    private emitOnDeinit;
    private emitOnCalculate;
    private genStmt;
    private genVarDecl;
    private genAssignment;
    private genIf;
    private genFor;
    private genWhile;
    private genSwitch;
    private genTupleUnpack;
    private _tupleCounter;
    genExpr(node: Node): string;
    private translateDotAccess;
    private genFuncCall;
    private genMethodCall;
    private genBoxNew;
    private genBoxSet;
    private genLineNew;
    private genLineSet;
    private genLabelNew;
    private genArrayCall;
    private genArrayMethod;
    private genSwitchExpr;
    private genIfExpr;
    private mql5Name;
    /** Pine series builtin → MQL5 series accessor function (EA / OnTick mode). */
    private _eaSeriesFn;
    private pineTypeToMql5;
    /**
     * If `node` is a Pine array declaration (e.g. `var float[] xs = array.new_float()`
     * or `var int[] ids = array.from(0, 0, 0)`), return the MQL5 element type. Otherwise null.
     */
    private arrayDeclInfo;
    /**
     * Return MQL5 brace-initialiser literal for `array.from(a, b, c)`, e.g. `{0, 0, 0, 0}`.
     * Returns null for `array.new_*()` (no initial elements) and non-array values.
     */
    private arrayInitializerLiteral;
    private inferMql5Type;
    private inferTypeFromExpr;
    private mql5DefaultForType;
    private genVarDefault;
    private isPineArrayInit;
    private isStringConstant;
}
/** Public entry: generate MQL5 source from a Pine AST. */
export declare function generate(prog: Program, settings?: Record<string, unknown>): string;

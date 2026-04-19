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
    private _hasMa500;
    private _bufferCount;
    private _plotCount;
    private _boxCounterVar;
    private _lineCounterVar;
    private _labelCounterVar;
    private emit;
    private emitRaw;
    private blockOpen;
    private blockClose;
    generate(prog: Program, _settings?: Record<string, unknown>): string;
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
    private extractKwargStr;
    private extractFirstArgStr;
    private emitConstants;
    private emitBuffers;
    private emitGlobalState;
    private genStruct;
    private emitHelperFunctions;
    private emitDrawingHelpers;
    private genFuncDef;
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
    private pineTypeToMql5;
    private inferMql5Type;
    private inferTypeFromExpr;
    private mql5DefaultForType;
    private genVarDefault;
    private isStringConstant;
}
/** Public entry: generate MQL5 source from a Pine AST. */
export declare function generate(prog: Program, settings?: Record<string, unknown>): string;

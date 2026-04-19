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
import type { Program } from './ast.js';
import { type Token } from './lexer.js';
export declare class ParseError extends Error {
    token: Token | null;
    constructor(msg: string, token?: Token);
}
export declare class Parser {
    private tokens;
    private pos;
    constructor(tokens: Token[]);
    private cur;
    private peek;
    private advance;
    private match;
    private expect;
    private skipNL;
    private atBlockEnd;
    parse(): Program;
    private parseStatement;
    private isFuncDef;
    private parseFuncDef;
    private parseTypeDecl;
    private parseVarDecl;
    private parseIf;
    private parseFor;
    private parseWhile;
    private parseSwitch;
    private parseIndicatorDecl;
    private parsePlot;
    private parseTupleUnpack;
    private parseDeclOrAssignOrExpr;
    private parseBlock;
    private parseExpr;
    private parseTernary;
    private parseOr;
    private parseAnd;
    private parseNot;
    private parseComparison;
    private parseAdditive;
    private parseMultiplicative;
    private parseUnary;
    private parsePostfix;
    private parseCallArgs;
    private parsePrimary;
}
/** Convenience function. */
export declare function parse(tokens: Token[]): Program;

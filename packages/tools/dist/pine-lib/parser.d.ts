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
    /** Accumulated recoverable errors (top-level statements only). */
    errors: ParseError[];
    constructor(tokens: Token[]);
    private cur;
    private peek;
    private advance;
    private match;
    private expect;
    private skipNL;
    /**
     * Pine allows continuation of an expression onto the next indented line.
     * If the next non-whitespace token matches (tt, value?), consume all
     * intervening NEWLINE/INDENT tokens and return the number of INDENT
     * tokens consumed (so the caller can balance DEDENTs at the end).
     * Returns -1 when no match (and does not advance).
     */
    private consumeWSBeforeOp;
    /** Consume N DEDENT tokens (skipping NEWLINEs between them). */
    private consumeDedents;
    private atBlockEnd;
    /** Returns true if token is a base type (KW or known ident). */
    private isBaseTypeToken;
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
    private tryParseTypeHint;
    parse(): Program;
    /** Skip tokens until the next NEWLINE or EOF to recover from a parse error. */
    private syncToNewline;
    private parseStatement;
    private isFuncDef;
    private parseFuncDef;
    private parseTypeDecl;
    private parseVarDecl;
    private parseIf;
    private parseFor;
    private parseWhile;
    private parseSwitch;
    private parseImport;
    private expectIdent;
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
/** Non-throwing variant: returns a partial AST together with all recoverable errors. */
export declare function parseWithErrors(tokens: Token[]): {
    program: Program;
    errors: ParseError[];
};

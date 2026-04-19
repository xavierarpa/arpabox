/** Lexer — tokenizes Pine Script v5 code. */
export declare const enum TT {
    INT = 0,
    FLOAT = 1,
    STRING = 2,
    BOOL = 3,
    IDENT = 4,
    KW = 5,
    ASSIGN = 6,
    REASSIGN = 7,
    PLUS = 8,
    MINUS = 9,
    STAR = 10,
    SLASH = 11,
    PERCENT = 12,
    EQ = 13,
    NEQ = 14,
    LT = 15,
    GT = 16,
    LTE = 17,
    GTE = 18,
    ARROW = 19,
    PLUS_EQ = 20,
    MINUS_EQ = 21,
    STAR_EQ = 22,
    SLASH_EQ = 23,
    QUESTION = 24,
    COLON = 25,
    LPAREN = 26,
    RPAREN = 27,
    LBRACKET = 28,
    RBRACKET = 29,
    COMMA = 30,
    DOT = 31,
    NEWLINE = 32,
    INDENT = 33,
    DEDENT = 34,
    EOF = 35,
    ANNOTATION = 36
}
/** Runtime name for a TT value (const enum has no reverse map). */
export declare function ttName(tt: TT): string;
export interface Token {
    type: TT;
    value: string;
    line: number;
    col: number;
}
export declare function tokenize(source: string): Token[];

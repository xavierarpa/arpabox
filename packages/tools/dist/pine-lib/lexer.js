/** Lexer — tokenizes Pine Script v5 code. */
// ─── Token Types ────────────────────────────────────────────────────────────
export var TT;
(function (TT) {
    // Literals
    TT[TT["INT"] = 0] = "INT";
    TT[TT["FLOAT"] = 1] = "FLOAT";
    TT[TT["STRING"] = 2] = "STRING";
    TT[TT["BOOL"] = 3] = "BOOL";
    // Identifiers & keywords
    TT[TT["IDENT"] = 4] = "IDENT";
    TT[TT["KW"] = 5] = "KW";
    // Operators
    TT[TT["ASSIGN"] = 6] = "ASSIGN";
    TT[TT["REASSIGN"] = 7] = "REASSIGN";
    TT[TT["PLUS"] = 8] = "PLUS";
    TT[TT["MINUS"] = 9] = "MINUS";
    TT[TT["STAR"] = 10] = "STAR";
    TT[TT["SLASH"] = 11] = "SLASH";
    TT[TT["PERCENT"] = 12] = "PERCENT";
    TT[TT["EQ"] = 13] = "EQ";
    TT[TT["NEQ"] = 14] = "NEQ";
    TT[TT["LT"] = 15] = "LT";
    TT[TT["GT"] = 16] = "GT";
    TT[TT["LTE"] = 17] = "LTE";
    TT[TT["GTE"] = 18] = "GTE";
    TT[TT["ARROW"] = 19] = "ARROW";
    TT[TT["PLUS_EQ"] = 20] = "PLUS_EQ";
    TT[TT["MINUS_EQ"] = 21] = "MINUS_EQ";
    TT[TT["STAR_EQ"] = 22] = "STAR_EQ";
    TT[TT["SLASH_EQ"] = 23] = "SLASH_EQ";
    TT[TT["QUESTION"] = 24] = "QUESTION";
    TT[TT["COLON"] = 25] = "COLON";
    // Delimiters
    TT[TT["LPAREN"] = 26] = "LPAREN";
    TT[TT["RPAREN"] = 27] = "RPAREN";
    TT[TT["LBRACKET"] = 28] = "LBRACKET";
    TT[TT["RBRACKET"] = 29] = "RBRACKET";
    TT[TT["COMMA"] = 30] = "COMMA";
    TT[TT["DOT"] = 31] = "DOT";
    // Structure
    TT[TT["NEWLINE"] = 32] = "NEWLINE";
    TT[TT["INDENT"] = 33] = "INDENT";
    TT[TT["DEDENT"] = 34] = "DEDENT";
    TT[TT["EOF"] = 35] = "EOF";
    // Special
    TT[TT["ANNOTATION"] = 36] = "ANNOTATION";
})(TT || (TT = {}));
/** Runtime name for a TT value (const enum has no reverse map). */
export function ttName(tt) {
    const names = {
        [TT.INT]: 'INT', [TT.FLOAT]: 'FLOAT', [TT.STRING]: 'STRING', [TT.BOOL]: 'BOOL',
        [TT.IDENT]: 'IDENT', [TT.KW]: 'KW',
        [TT.ASSIGN]: 'ASSIGN', [TT.REASSIGN]: 'REASSIGN',
        [TT.PLUS]: 'PLUS', [TT.MINUS]: 'MINUS', [TT.STAR]: 'STAR', [TT.SLASH]: 'SLASH', [TT.PERCENT]: 'PERCENT',
        [TT.EQ]: 'EQ', [TT.NEQ]: 'NEQ', [TT.LT]: 'LT', [TT.GT]: 'GT', [TT.LTE]: 'LTE', [TT.GTE]: 'GTE',
        [TT.ARROW]: 'ARROW', [TT.PLUS_EQ]: 'PLUS_EQ', [TT.MINUS_EQ]: 'MINUS_EQ', [TT.STAR_EQ]: 'STAR_EQ', [TT.SLASH_EQ]: 'SLASH_EQ',
        [TT.QUESTION]: 'QUESTION', [TT.COLON]: 'COLON',
        [TT.LPAREN]: 'LPAREN', [TT.RPAREN]: 'RPAREN', [TT.LBRACKET]: 'LBRACKET', [TT.RBRACKET]: 'RBRACKET',
        [TT.COMMA]: 'COMMA', [TT.DOT]: 'DOT',
        [TT.NEWLINE]: 'NEWLINE', [TT.INDENT]: 'INDENT', [TT.DEDENT]: 'DEDENT', [TT.EOF]: 'EOF',
        [TT.ANNOTATION]: 'ANNOTATION',
    };
    return names[tt] ?? `TT(${tt})`;
}
const KEYWORDS = new Set([
    'if', 'else', 'for', 'while', 'to', 'by',
    'var', 'varip', 'type', 'switch',
    'break', 'continue', 'return',
    'not', 'and', 'or',
    'true', 'false', 'na',
    'import', 'export',
    'int', 'float', 'bool', 'string', 'color', 'line', 'box', 'label', 'array',
]);
const OPERATORS = [
    [':=', TT.REASSIGN], ['+=', TT.PLUS_EQ], ['-=', TT.MINUS_EQ],
    ['*=', TT.STAR_EQ], ['/=', TT.SLASH_EQ],
    ['==', TT.EQ], ['!=', TT.NEQ], ['<=', TT.LTE], ['>=', TT.GTE], ['=>', TT.ARROW],
    ['=', TT.ASSIGN], ['+', TT.PLUS], ['-', TT.MINUS], ['*', TT.STAR],
    ['/', TT.SLASH], ['%', TT.PERCENT], ['<', TT.LT], ['>', TT.GT],
    ['?', TT.QUESTION], [':', TT.COLON],
    ['(', TT.LPAREN], [')', TT.RPAREN], ['[', TT.LBRACKET], [']', TT.RBRACKET],
    [',', TT.COMMA], ['.', TT.DOT],
];
const NUM_RE = /(\d+\.\d*|\.\d+|\d+)/y;
const IDENT_RE = /[a-zA-Z_][a-zA-Z0-9_]*/y;
const STRING_RE = /(["'])(?:\\.|(?!\1).)*\1/y;
const HEX_CHARS = new Set('0123456789abcdefABCDEF');
export function tokenize(source) {
    const tokens = [];
    const lines = source.split('\n');
    const indentStack = [0];
    let parenDepth = 0;
    for (let lineno = 0; lineno < lines.length; lineno++) {
        let raw = lines[lineno].replace(/\r$/, '');
        const stripped = raw.trimStart();
        // Empty / pure comment → skip (but capture annotations)
        if (!stripped || stripped.startsWith('//')) {
            if (stripped.startsWith('//@')) {
                tokens.push({ type: TT.ANNOTATION, value: stripped, line: lineno + 1, col: 0 });
            }
            continue;
        }
        // Calculate indentation
        let indent = 0;
        for (const ch of raw) {
            if (ch === ' ')
                indent++;
            else if (ch === '\t')
                indent += 4;
            else
                break;
        }
        // INDENT/DEDENT (only outside parens)
        if (parenDepth === 0) {
            if (indent > indentStack[indentStack.length - 1]) {
                indentStack.push(indent);
                tokens.push({ type: TT.INDENT, value: '', line: lineno + 1, col: 0 });
            }
            else {
                while (indent < indentStack[indentStack.length - 1]) {
                    indentStack.pop();
                    tokens.push({ type: TT.DEDENT, value: '', line: lineno + 1, col: 0 });
                }
            }
        }
        // Tokenize line
        let pos = indent;
        const len = raw.length;
        while (pos < len) {
            const ch = raw[pos];
            // Whitespace
            if (ch === ' ' || ch === '\t') {
                pos++;
                continue;
            }
            // Inline comment
            if (ch === '/' && pos + 1 < len && raw[pos + 1] === '/')
                break;
            // String literal
            if (ch === '"' || ch === "'") {
                STRING_RE.lastIndex = pos;
                const m = STRING_RE.exec(raw);
                if (m) {
                    tokens.push({ type: TT.STRING, value: m[0], line: lineno + 1, col: pos });
                    pos = STRING_RE.lastIndex;
                    continue;
                }
                // Unclosed
                tokens.push({ type: TT.STRING, value: raw.slice(pos), line: lineno + 1, col: pos });
                break;
            }
            // Number
            if (ch >= '0' && ch <= '9' || (ch === '.' && pos + 1 < len && raw[pos + 1] >= '0' && raw[pos + 1] <= '9')) {
                NUM_RE.lastIndex = pos;
                const m = NUM_RE.exec(raw);
                if (m) {
                    const val = m[0];
                    tokens.push({
                        type: val.includes('.') ? TT.FLOAT : TT.INT,
                        value: val, line: lineno + 1, col: pos,
                    });
                    pos = NUM_RE.lastIndex;
                    continue;
                }
            }
            // Identifier / keyword
            if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
                IDENT_RE.lastIndex = pos;
                const m = IDENT_RE.exec(raw);
                if (m) {
                    const val = m[0];
                    if (val === 'true' || val === 'false') {
                        tokens.push({ type: TT.BOOL, value: val, line: lineno + 1, col: pos });
                    }
                    else if (KEYWORDS.has(val)) {
                        tokens.push({ type: TT.KW, value: val, line: lineno + 1, col: pos });
                    }
                    else {
                        tokens.push({ type: TT.IDENT, value: val, line: lineno + 1, col: pos });
                    }
                    pos = IDENT_RE.lastIndex;
                    continue;
                }
            }
            // Operators (greedy: 2 chars first)
            let foundOp = false;
            for (const [opStr, opTT] of OPERATORS) {
                if (raw.startsWith(opStr, pos)) {
                    tokens.push({ type: opTT, value: opStr, line: lineno + 1, col: pos });
                    if (opTT === TT.LPAREN || opTT === TT.LBRACKET)
                        parenDepth++;
                    else if (opTT === TT.RPAREN || opTT === TT.RBRACKET)
                        parenDepth = Math.max(0, parenDepth - 1);
                    pos += opStr.length;
                    foundOp = true;
                    break;
                }
            }
            if (foundOp)
                continue;
            // Color hex literal: #ffffff
            if (ch === '#' && pos + 1 < len && HEX_CHARS.has(raw[pos + 1])) {
                let end = pos + 1;
                while (end < len && HEX_CHARS.has(raw[end]))
                    end++;
                const hexVal = raw.slice(pos, end);
                tokens.push({ type: TT.STRING, value: `"${hexVal}"`, line: lineno + 1, col: pos });
                pos = end;
                continue;
            }
            // Unknown → skip
            pos++;
        }
        // Newline (outside parens)
        if (parenDepth === 0) {
            tokens.push({ type: TT.NEWLINE, value: '\\n', line: lineno + 1, col: len });
        }
    }
    // Close pending indentation
    while (indentStack.length > 1) {
        indentStack.pop();
        tokens.push({ type: TT.DEDENT, value: '', line: lines.length, col: 0 });
    }
    tokens.push({ type: TT.EOF, value: '', line: lines.length, col: 0 });
    return tokens;
}

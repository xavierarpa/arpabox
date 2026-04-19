/** AST node definitions for Pine Script v5. */
// ─── Factory helpers ────────────────────────────────────────────────────────
export function program(version = 5, statements = []) {
    return { kind: 'Program', version, statements, line: 0, col: 0 };
}
export function numberLit(value, isInt, line = 0, col = 0) {
    return { kind: 'NumberLit', value, isInt, line, col };
}
export function stringLit(value, line = 0, col = 0) {
    return { kind: 'StringLit', value, line, col };
}
export function boolLit(value, line = 0, col = 0) {
    return { kind: 'BoolLit', value, line, col };
}
export function naLit(line = 0, col = 0) {
    return { kind: 'NaLit', line, col };
}
export function ident(name, line = 0, col = 0) {
    return { kind: 'Identifier', name, line, col };
}

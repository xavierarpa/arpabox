import { describe, it, expect } from 'vitest';
import { tokenize } from './lexer.js';
import { parse, parseWithErrors } from './parser.js';
function parseSource(src) {
    return parse(tokenize(src));
}
describe('parser — generic types', () => {
    it('accepts array<line> on var declarations', () => {
        const ast = parseSource(`//@version=5
indicator("T")
var array<line> xs = array.new_line()
`);
        const decl = ast.statements.find(s => s.kind === 'VarDecl');
        expect(decl).toBeTruthy();
        expect(decl.typeHint).toBe('array<line>');
        expect(decl.isVar).toBe(true);
    });
    it('accepts array<float>, array<int>, array<string>', () => {
        for (const t of ['float', 'int', 'string', 'bool']) {
            const ast = parseSource(`//@version=5\nvar array<${t}> xs = na\n`);
            const decl = ast.statements.find(s => s.kind === 'VarDecl');
            expect(decl.typeHint).toBe(`array<${t}>`);
        }
    });
    it('accepts legacy TYPE[] suffix', () => {
        const ast = parseSource(`//@version=5\nvar float[] xs = na\n`);
        const decl = ast.statements.find(s => s.kind === 'VarDecl');
        expect(decl.typeHint).toBe('float[]');
    });
    it('accepts type qualifier: simple int', () => {
        const ast = parseSource(`//@version=5\nfoo(simple int n) => n + 1\n`);
        const fn = ast.statements.find(s => s.kind === 'FuncDef');
        expect(fn.params[0]).toEqual(['n', 'simple int']);
    });
    it('accepts const string qualifier', () => {
        const ast = parseSource(`//@version=5\nfoo(const string s) => s\n`);
        const fn = ast.statements.find(s => s.kind === 'FuncDef');
        expect(fn.params[0]).toEqual(['s', 'const string']);
    });
    it('does not misinterpret "array.new_line()" as a type-hinted decl', () => {
        const ast = parseSource(`//@version=5\nxs = array.new_line()\n`);
        const decl = ast.statements.find(s => s.kind === 'VarDecl');
        expect(decl.typeHint).toBeNull();
        expect(decl.name).toBe('xs');
    });
});
describe('parser — ternary continuation', () => {
    it('parses ? and : on continuation lines', () => {
        const src = `//@version=5
indicator("T")
x = close > open
    ? high
    : low
`;
        const ast = parseSource(src);
        const decl = ast.statements.find(s => s.kind === 'VarDecl');
        expect(decl).toBeTruthy();
        expect(decl.value?.kind).toBe('TernaryOp');
    });
    it('parses ternary inside if-body with continuation', () => {
        const src = `//@version=5
indicator("T")
if close > open
    x = high
         ? high
         : low
`;
        expect(() => parseSource(src)).not.toThrow();
    });
});
describe('parser — declaration kind', () => {
    it('records library() as declKind=library', () => {
        const ast = parseSource(`//@version=5\nlibrary("MyLib")\n`);
        const d = ast.statements.find(s => s.kind === 'IndicatorDecl');
        expect(d.declKind).toBe('library');
    });
    it('records strategy() as declKind=strategy', () => {
        const ast = parseSource(`//@version=5\nstrategy("S")\n`);
        const d = ast.statements.find(s => s.kind === 'IndicatorDecl');
        expect(d.declKind).toBe('strategy');
    });
    it('records indicator() as declKind=indicator', () => {
        const ast = parseSource(`//@version=5\nindicator("I")\n`);
        const d = ast.statements.find(s => s.kind === 'IndicatorDecl');
        expect(d.declKind).toBe('indicator');
    });
});
describe('parser — export modifier', () => {
    it('marks exported functions with isExport=true', () => {
        const ast = parseSource(`//@version=5
library("L")
export foo(int x) => x * 2
bar(int y) => y + 1
`);
        const foo = ast.statements.find(s => s.kind === 'FuncDef' && s.name === 'foo');
        const bar = ast.statements.find(s => s.kind === 'FuncDef' && s.name === 'bar');
        expect(foo.isExport).toBe(true);
        expect(bar.isExport).toBeFalsy();
    });
});
describe('parser — error recovery (parseWithErrors)', () => {
    it('collects multiple errors and keeps parsing valid statements', () => {
        const src = `//@version=5
indicator("E")
a = 1
b = @@@
c = 2
d = ???
e = 3
`;
        const { program, errors } = parseWithErrors(tokenize(src));
        expect(errors.length).toBeGreaterThanOrEqual(2);
        // Valid statements should still be captured.
        const names = program.statements
            .filter(s => s.kind === 'VarDecl')
            .map(s => s.name);
        expect(names).toContain('a');
        expect(names).toContain('c');
        expect(names).toContain('e');
    });
    it('returns empty errors array for a valid source', () => {
        const { errors } = parseWithErrors(tokenize(`//@version=5
indicator("OK")
x = 1
`));
        expect(errors).toEqual([]);
    });
});
describe('parser — library imports', () => {
    it('parses `import user/name/version as alias`', () => {
        const ast = parseSource(`//@version=5
import PineCoders/VWAP/1 as vwap
indicator("I")
`);
        const imp = ast.statements.find(s => s.kind === 'ImportStmt');
        expect(imp).toBeTruthy();
        expect(imp.user).toBe('PineCoders');
        expect(imp.name).toBe('VWAP');
        expect(imp.version).toBe('1');
        expect(imp.alias).toBe('vwap');
    });
    it('defaults alias to name when `as` is omitted', () => {
        const ast = parseSource(`//@version=5
import User/Helpers/2
indicator("I")
`);
        const imp = ast.statements.find(s => s.kind === 'ImportStmt');
        expect(imp.alias).toBe('Helpers');
        expect(imp.version).toBe('2');
    });
    it('parses import without a version segment', () => {
        const ast = parseSource(`//@version=5
import User/MyLib as lib
indicator("I")
`);
        const imp = ast.statements.find(s => s.kind === 'ImportStmt');
        expect(imp.name).toBe('MyLib');
        expect(imp.version).toBeNull();
        expect(imp.alias).toBe('lib');
    });
});

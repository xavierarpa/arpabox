import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { tokenize } from '../pine-lib/lexer.js';
import { parse } from '../pine-lib/parser.js';
import { generate, generateWithSourceMap } from './codegen-js.js';
function walk(dir, out = []) {
    for (const f of readdirSync(dir)) {
        const p = join(dir, f);
        const s = statSync(p);
        if (s.isDirectory())
            walk(p, out);
        else if (f.endsWith('.pine'))
            out.push(p);
    }
    return out;
}
describe('pine2js — end-to-end smoke', () => {
    const pineDir = join(process.cwd(), '..', '..', 'scripts', 'pines', 'pine');
    const files = walk(pineDir);
    it('has at least one .pine file to test', () => {
        expect(files.length).toBeGreaterThan(0);
    });
    for (const f of files) {
        const name = f.substring(pineDir.length + 1);
        it(`tokenize + parse + generate: ${name}`, () => {
            const src = readFileSync(f, 'utf-8');
            const tokens = tokenize(src);
            const ast = parse(tokens);
            const js = generate(ast);
            expect(js.length).toBeGreaterThan(0);
            expect(js).toContain('module.exports');
            expect(js).toContain('pineMain');
        });
    }
});
describe('pine2js — library codegen', () => {
    it('emits exported functions for library source', () => {
        const src = `//@version=5
library("L")
export double(int x) => x * 2
export triple(int x) => x * 3
internal(int y) => y + 1
`;
        const js = generate(parse(tokenize(src)));
        expect(js).toMatch(/module\.exports\s*=\s*\{[^}]*double[^}]*triple[^}]*\}/);
        expect(js).toContain("PINE_DECL_KIND = \"library\"");
        // internal is NOT in the exports list
        expect(js).not.toMatch(/module\.exports\s*=\s*\{[^}]*internal[^}]*\}/);
    });
    it('does not export user functions for indicator/strategy sources', () => {
        const src = `//@version=5
indicator("I")
helper(int x) => x + 1
`;
        const js = generate(parse(tokenize(src)));
        expect(js).toContain("PINE_DECL_KIND = \"indicator\"");
        expect(js).not.toMatch(/module\.exports\s*=\s*\{[^}]*helper[^}]*\}/);
    });
});
describe('pine2js — plotting built-ins', () => {
    it('maps hline, bgcolor, fill, plotarrow to runtime methods', () => {
        const src = `//@version=5
indicator("P")
hline(0, "zero", color.gray)
bgcolor(color.red)
fill(close, open, color.new(color.green, 80))
plotarrow(close - open)
`;
        const js = generate(parse(tokenize(src)));
        expect(js).toContain('rt.hline(');
        expect(js).toContain('rt.bgcolor(');
        expect(js).toContain('rt.fill(');
        expect(js).toContain('rt.plotarrow(');
    });
});
describe('pine2js — alert / alertcondition', () => {
    it('maps alert/alertcondition calls and alert.freq_* constants', () => {
        const src = `//@version=5
indicator("A")
alertcondition(close > open, "up")
alert("message", alert.freq_once_per_bar)
`;
        const js = generate(parse(tokenize(src)));
        expect(js).toContain('rt.alertcondition(');
        expect(js).toContain('rt.alert(');
        expect(js).toContain("'once_per_bar'");
    });
});
describe('pine2js — request.* stubs', () => {
    it('maps request.security/dividends to rt.request* methods', () => {
        const src = `//@version=5
indicator("R")
daily = request.security(syminfo.tickerid, "D", close)
div = request.dividends(syminfo.tickerid)
`;
        const js = generate(parse(tokenize(src)));
        expect(js).toContain('rt.requestSecurity(');
        expect(js).toContain('rt.requestDividends(');
    });
});
describe('pine2js — table.* stubs', () => {
    it('maps table.new and table.cell to rt.table* methods', () => {
        const src = `//@version=5
indicator("T")
t = table.new(position.top_right, 1, 1)
table.cell(t, 0, 0, "hello")
`;
        const js = generate(parse(tokenize(src)));
        expect(js).toContain('rt.tableNew(');
        expect(js).toContain('rt.tableCell(');
    });
});
describe('pine2js — array typed factories', () => {
    it('maps array.new_float / array.new_int / array.new_bool', () => {
        const src = `//@version=5
indicator("AF")
xs = array.new_float(5, 0.0)
ys = array.new_int(3, 0)
zs = array.new_bool(2, false)
ss = array.new_string(1, "")
ls = array.new_line(0)
bs = array.new_box(0)
lbs = array.new_label(0)
`;
        const js = generate(parse(tokenize(src)));
        expect(js).toContain('array.new_float(');
        expect(js).toContain('array.new_int(');
        expect(js).toContain('array.new_bool(');
        expect(js).toContain('array.new_string(');
        expect(js).toContain('array.new_line(');
        expect(js).toContain('array.new_box(');
        expect(js).toContain('array.new_label(');
    });
});
describe('pine2js — ESM output', () => {
    it('emits ESM import/export when moduleFormat is esm', () => {
        const src = `//@version=5
indicator("E")
plot(close)
`;
        const js = generate(parse(tokenize(src)), undefined, { moduleFormat: 'esm' });
        expect(js).toContain("import {");
        expect(js).toContain("from './pine-runtime.js'");
        expect(js).toContain('export { pineMain');
        expect(js).toContain('export const PINE_DECL_KIND');
        // Must NOT contain CJS constructs
        expect(js).not.toContain('require(');
        expect(js).not.toContain('module.exports');
    });
    it('defaults to CJS when no options provided', () => {
        const src = `//@version=5
indicator("C")
plot(close)
`;
        const js = generate(parse(tokenize(src)));
        expect(js).toContain("require('./pine-runtime')");
        expect(js).toContain('module.exports = { pineMain');
        expect(js).not.toContain('export {');
    });
    it('respects custom runtimeSpecifier', () => {
        const src = `//@version=5
indicator("R")
`;
        const js = generate(parse(tokenize(src)), undefined, {
            moduleFormat: 'esm',
            runtimeSpecifier: '@pine-runtime',
        });
        expect(js).toContain("from '@pine-runtime'");
    });
});
describe('pine2js — source maps', () => {
    it('generateWithSourceMap returns code and a v3 map', () => {
        const src = `//@version=5
indicator("SM")
x = 1
y = 2
plot(close)
`;
        const { code, map } = generateWithSourceMap(parse(tokenize(src)), undefined, {
            sourceName: 'test.pine',
        });
        expect(code).toContain('pineMain');
        expect(map.version).toBe(3);
        expect(map.sources).toEqual(['test.pine']);
        expect(map.file).toBe('test.js');
        expect(map.mappings).toMatch(/[A-Za-z0-9+/;,]+/);
        // Must contain at least one non-empty segment.
        expect(map.mappings.split(';').some(s => s.length > 0)).toBe(true);
    });
    it('inlineSourceMap appends a sourceMappingURL data URI', () => {
        const src = `//@version=5
indicator("IM")
plot(close)
`;
        const js = generate(parse(tokenize(src)), undefined, {
            inlineSourceMap: true,
            sourceName: 'inline.pine',
        });
        expect(js).toMatch(/\/\/# sourceMappingURL=data:application\/json;charset=utf-8;base64,[A-Za-z0-9+/=]+/);
        // Decode and check basic fields.
        const m = js.match(/base64,([A-Za-z0-9+/=]+)/);
        expect(m).toBeTruthy();
        const decoded = JSON.parse(Buffer.from(m[1], 'base64').toString('utf-8'));
        expect(decoded.version).toBe(3);
        expect(decoded.sources).toEqual(['inline.pine']);
    });
    it('maps generated lines back to pine source lines', () => {
        // Put statements on well-known lines so we can verify non-empty mappings exist.
        const src = `//@version=5
indicator("LM")
a = 10
b = 20
c = a + b
`;
        const { map } = generateWithSourceMap(parse(tokenize(src)));
        const lines = map.mappings.split(';');
        // Some generated lines should have mappings (non-empty segment).
        const mapped = lines.filter(l => l.length > 0);
        expect(mapped.length).toBeGreaterThan(0);
    });
});
describe('pine2js — library imports', () => {
    it('emits CJS require for each import (CJS default)', () => {
        const src = `//@version=5
import PineCoders/VWAP/1 as vwap
import User/Helpers as hlp
indicator("I")
plot(close)
`;
        const js = generate(parse(tokenize(src)));
        expect(js).toContain("const vwap = require('./lib/VWAP');");
        expect(js).toContain("const hlp = require('./lib/Helpers');");
    });
    it('emits ESM `import * as alias` with .js specifier when moduleFormat=esm', () => {
        const src = `//@version=5
import PineCoders/VWAP/1 as vwap
indicator("I")
plot(close)
`;
        const js = generate(parse(tokenize(src)), undefined, { moduleFormat: 'esm' });
        expect(js).toContain("import * as vwap from './lib/VWAP.js';");
    });
    it('uses library name as alias when `as` is omitted', () => {
        const src = `//@version=5
import User/Helpers/1
indicator("I")
`;
        const js = generate(parse(tokenize(src)));
        expect(js).toContain("const Helpers = require('./lib/Helpers');");
    });
});
describe('pine2js — built-in namespace constants', () => {
    it('maps display.none / display.all to string constants', () => {
        const src = `//@version=5
indicator("D")
plot(na, display=display.none)
`;
        const js = generate(parse(tokenize(src)));
        expect(js).toContain("'none'");
        expect(js).not.toContain('display.none');
    });
    it('maps yloc.abovebar through rt.yloc', () => {
        const src = `//@version=5
indicator("Y")
label.new(bar_index, na, "hi", yloc=yloc.abovebar)
`;
        const js = generate(parse(tokenize(src)));
        expect(js).toContain('rt.yloc.abovebar');
    });
    it('maps extend.none / position.top_left / text.align_left to strings', () => {
        const src = `//@version=5
indicator("M")
x = extend.none
y = position.top_left
z = text.align_left
`;
        const js = generate(parse(tokenize(src)));
        expect(js).toContain("'none'");
        expect(js).toContain("'top_left'");
        expect(js).toContain("'align_left'");
    });
});

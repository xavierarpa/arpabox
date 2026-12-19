/** Pines API — list Pine files, inputs, JS compilation. */
import { Hono } from 'hono';
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { resolve, extname, basename, dirname } from 'node:path';
import { getSettings } from '../config.js';
import { parseWithErrors, tokenize } from '@arpabox/tools/pine-lib';
import { generate as generateJS } from '@arpabox/tools/pine2js';
const pines = new Hono();
// ── Helpers ─────────────────────────────────────────────────────────────────
function pineDir() {
    return resolve(getSettings().workspaceRoot, 'scripts/pines/pine');
}
function jsDir() {
    return resolve(getSettings().workspaceRoot, 'scripts/pines/js');
}
function mq5Dir() {
    return resolve(getSettings().workspaceRoot, 'scripts/pines/mq5');
}
function safePath(rel) {
    return !rel.includes('..') && !rel.startsWith('/') && !rel.startsWith('\\');
}
function walkPine(dir, acc = [], prefix = '') {
    if (!existsSync(dir))
        return acc;
    for (const item of readdirSync(dir)) {
        const full = resolve(dir, item);
        const rel = prefix ? `${prefix}/${item}` : item;
        if (statSync(full).isDirectory())
            walkPine(full, acc, rel);
        else if (extname(item) === '.pine')
            acc.push(rel);
    }
    return acc;
}
// ── Pine color resolution ───────────────────────────────────────────────────
const PINE_COLORS = {
    white: '#FFFFFF', black: '#000000', red: '#FF0000',
    green: '#00FF00', blue: '#0000FF', yellow: '#FFFF00',
    purple: '#800080', orange: '#FFA500', gray: '#808080',
    teal: '#008080', aqua: '#00FFFF', lime: '#00FF00',
    maroon: '#800000', navy: '#000080', olive: '#808000',
    silver: '#C0C0C0', fuchsia: '#FF00FF',
};
/** Resolve Pine color expression → #RRGGBB hex for HTML color input. */
function resolvePineColor(raw) {
    const s = raw.trim();
    // Already hex: #RGB, #RRGGBB, #RRGGBBAA → normalize to #RRGGBB
    if (s.startsWith('#')) {
        let hex = s.slice(1).replace(/[^0-9a-fA-F]/g, '');
        if (hex.length === 3)
            hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
        return `#${hex.slice(0, 6)}`;
    }
    // color.new(BASE, TRANSP) — extract first arg before the comma
    if (s.startsWith('color.new(') && s.endsWith(')')) {
        const inner = s.slice(10, -1); // strip "color.new(" and ")"
        // Split on last comma to separate base from transparency
        const lastComma = inner.lastIndexOf(',');
        const base = lastComma >= 0 ? inner.slice(0, lastComma).trim() : inner.trim();
        return resolvePineColor(base);
    }
    // color.NAME
    const dotMatch = s.match(/^color\.(\w+)$/);
    if (dotMatch)
        return PINE_COLORS[dotMatch[1]] ?? '#808080';
    return '#808080';
}
function extractInputs(source) {
    const inputs = [];
    const lines = source.split('\n');
    // Resolve variable-based group names: VAR = "string"
    const varMap = new Map();
    for (const line of lines) {
        const vm = line.match(/^(\w+)\s*=\s*"([^"]+)"/);
        if (vm)
            varMap.set(vm[1], vm[2]);
    }
    // Join continuation lines (lines ending with + or starting after an unclosed paren)
    const joined = [];
    for (let i = 0; i < lines.length; i++) {
        let line = lines[i];
        // If line contains input.TYPE( but paren isn't closed, join next lines
        if (/input\.(int|float|bool|string|color|timeframe|source)\s*\(/.test(line)) {
            let opens = 0;
            for (const ch of line) {
                if (ch === '(')
                    opens++;
                if (ch === ')')
                    opens--;
            }
            while (opens > 0 && i + 1 < lines.length) {
                i++;
                line += ' ' + lines[i].trim();
                for (const ch of lines[i]) {
                    if (ch === '(')
                        opens++;
                    if (ch === ')')
                        opens--;
                }
            }
        }
        joined.push(line);
    }
    const inputRe = /input\.(int|float|bool|string|color|timeframe|source)\s*\(/;
    for (const line of joined) {
        const m = line.match(inputRe);
        if (!m)
            continue;
        const type = m[1];
        const argsStr = line.slice(line.indexOf(m[0]) + m[0].length);
        const nameMatch = line.match(/(\w+)\s*=\s*input/);
        // Parse positional: input.type(DEFVAL, "TITLE", key=val, ...)
        // First arg (before first comma not inside parens) is defval
        let defval = '';
        let title = '';
        let group = '';
        let minVal;
        let maxVal;
        let stepVal;
        let tooltip;
        let options;
        // Split args respecting parentheses
        const argParts = [];
        let depth = 0;
        let current = '';
        for (const ch of argsStr) {
            if (ch === '(')
                depth++;
            if (ch === ')') {
                if (depth === 0)
                    break;
                depth--;
            }
            if (ch === ',' && depth === 0) {
                argParts.push(current.trim());
                current = '';
            }
            else
                current += ch;
        }
        if (current.trim())
            argParts.push(current.trim());
        // First positional arg is defval (unless it's a named param)
        if (argParts.length > 0 && !argParts[0].includes('=')) {
            defval = argParts[0];
        }
        // Second positional arg is title (if it's a string literal)
        if (argParts.length > 1 && !argParts[1].includes('=')) {
            const tm = argParts[1].match(/^"([^"]+)"$/);
            if (tm)
                title = tm[1];
        }
        // Named params
        for (const part of argParts) {
            const kv = part.match(/^(\w+)\s*=\s*(.+)$/);
            if (!kv)
                continue;
            const [, key, val] = kv;
            switch (key) {
                case 'defval':
                    defval = val.trim();
                    break;
                case 'title': {
                    const tm = val.match(/^"([^"]+)"$/);
                    if (tm)
                        title = tm[1];
                    break;
                }
                case 'group': {
                    const gm = val.match(/^"([^"]+)"$/);
                    if (gm)
                        group = gm[1];
                    else
                        group = varMap.get(val.trim()) ?? val.trim();
                    break;
                }
                case 'minval':
                    minVal = val.trim();
                    break;
                case 'maxval':
                    maxVal = val.trim();
                    break;
                case 'step':
                    stepVal = val.trim();
                    break;
                case 'tooltip': {
                    const tm = val.match(/^"([^"]*)"$/);
                    if (tm)
                        tooltip = tm[1];
                    break;
                }
                case 'options': {
                    const om = val.match(/\[([^\]]+)\]/);
                    if (om)
                        options = om[1].split(',').map(s => s.trim().replace(/^"|"$/g, ''));
                    break;
                }
            }
        }
        // Clean defval
        let cleanDefval = defval;
        if (defval === 'true')
            cleanDefval = true;
        else if (defval === 'false')
            cleanDefval = false;
        else if (/^-?\d+(\.\d+)?$/.test(defval))
            cleanDefval = Number(defval);
        else if (type === 'color')
            cleanDefval = resolvePineColor(defval);
        else
            cleanDefval = defval.replace(/^"|"$/g, '');
        inputs.push({
            name: nameMatch?.[1] ?? 'unknown',
            type,
            defval: cleanDefval,
            title: title || (nameMatch?.[1] ?? ''),
            group,
            min: minVal,
            max: maxVal,
            step: stepVal,
            tooltip,
            options,
        });
    }
    return inputs;
}
function extractVersion(source) {
    const m = source.match(/\/\/@version=(\d+)/);
    return m ? `v${m[1]}` : 'unknown';
}
function extractIndicatorTitle(source) {
    const m = source.match(/indicator\s*\(\s*["']([^"']+)["']/);
    if (m)
        return m[1];
    const s = source.match(/strategy\s*\(\s*["']([^"']+)["']/);
    if (s)
        return s[1];
    const l = source.match(/library\s*\(\s*["']([^"']+)["']/);
    return l?.[1] ?? '';
}
/** Build PINE_SETTINGS from source — { indicator, inputs[], styles[] }. */
export function buildSettings(source) {
    const title = extractIndicatorTitle(source) || 'Unnamed';
    const inputs = extractInputs(source).map(inp => ({
        key: `${inp.group ? inp.group + '::' : ''}${inp.title || inp.name}`,
        title: inp.title || inp.name,
        group: inp.group || 'General',
        type: inp.type,
        defval: inp.defval,
        value: inp.defval,
        ...(inp.min != null ? { minval: inp.min } : {}),
        ...(inp.max != null ? { maxval: inp.max } : {}),
        ...(inp.step != null ? { step: inp.step } : {}),
        ...(inp.tooltip ? { tooltip: inp.tooltip } : {}),
        ...(inp.options ? { options: inp.options } : {}),
    }));
    const kind = detectKind(source);
    return { [kind]: title, inputs, styles: [] };
}
function detectKind(source) {
    if (/strategy\s*\(/.test(source))
        return 'strategy';
    if (/library\s*\(/.test(source))
        return 'library';
    return 'indicator';
}
function buildVariants(relPath) {
    const jsPath = resolve(jsDir(), relPath.replace('.pine', '.js'));
    const mq5Path = resolve(mq5Dir(), relPath.replace('.pine', '.mq5'));
    return { pine: true, js: existsSync(jsPath), mq5: existsSync(mq5Path) };
}
/** Replace the first positional arg in `varName = input.TYPE(DEFVAL, ...)`.
 *  Uses paren-counting to correctly handle `color.new(color.red, 50)`. */
function replaceInputDefval(source, varName, value) {
    const callRe = new RegExp(`${varName}\\s*=\\s*input\\.(\\w+)\\s*\\(`);
    const callMatch = source.match(callRe);
    if (!callMatch || callMatch.index === undefined)
        return source;
    const inputType = callMatch[1];
    const prefixEnd = callMatch.index + callMatch[0].length;
    // Format replacement value based on input type
    let replacement;
    if (inputType === 'color' && typeof value === 'string' && value.startsWith('#')) {
        replacement = value; // Pine hex literal — no quotes
    }
    else if (typeof value === 'string') {
        replacement = `"${value}"`;
    }
    else {
        replacement = String(value);
    }
    // Find extent of first arg with balanced parens
    let depth = 0;
    let i = prefixEnd;
    for (; i < source.length; i++) {
        const ch = source[i];
        if (ch === '(')
            depth++;
        if (ch === ')') {
            if (depth === 0)
                break; // end of input.TYPE(...)
            depth--;
        }
        if (ch === ',' && depth === 0)
            break; // end of first arg
    }
    return source.slice(0, prefixEnd) + replacement + source.slice(i);
}
// ── GET / — list all Pine files with metadata ───────────────────────────────
pines.get('/', (c) => {
    const dir = pineDir();
    const files = walkPine(dir);
    const result = files.map(f => {
        const full = resolve(dir, f);
        const source = readFileSync(full, 'utf-8');
        const inputs = extractInputs(source);
        const groups = new Set(inputs.map(i => i.group).filter(Boolean));
        const sub = dirname(f);
        return {
            filename: basename(f),
            path: f,
            kind: detectKind(source),
            name: extractIndicatorTitle(source) || basename(f, '.pine'),
            input_count: inputs.length,
            group_count: groups.size,
            variants: buildVariants(f),
            subfolder: sub === '.' ? '' : sub,
        };
    });
    return c.json(result);
});
// ── GET /:path — detail + source ────────────────────────────────────────────
pines.get('/:path{.+}', (c) => {
    const rel = c.req.param('path');
    // JS compilation endpoint
    if (rel.startsWith('js/')) {
        const pinePath = rel.slice(3);
        if (!safePath(pinePath))
            return c.json({ error: 'Invalid path' }, 400);
        const full = resolve(pineDir(), pinePath);
        if (!existsSync(full))
            return c.json({ error: 'Pine file not found' }, 404);
        try {
            const source = readFileSync(full, 'utf-8');
            const { program, errors: parseErrors } = parseWithErrors(tokenize(source));
            if (parseErrors.length) {
                return c.json({
                    error: `Pine parse failed (${parseErrors.length} error${parseErrors.length === 1 ? '' : 's'})`,
                    errors: parseErrors.map(e => ({
                        message: e.message,
                        line: e.token?.line ?? null,
                        col: e.token?.col ?? null,
                    })),
                }, 500);
            }
            const settings = buildSettings(source);
            const js = generateJS(program, settings);
            return c.text(js);
        }
        catch (e) {
            return c.json({
                error: `Compilation failed: ${e instanceof Error ? e.message : String(e)}`,
                errors: [{ message: e instanceof Error ? e.message : String(e), line: null, col: null }],
            }, 500);
        }
    }
    // Detail
    if (!safePath(rel))
        return c.json({ error: 'Invalid path' }, 400);
    const full = resolve(pineDir(), rel);
    if (!existsSync(full))
        return c.json({ error: 'Not found' }, 404);
    const source = readFileSync(full, 'utf-8');
    const inputs = extractInputs(source);
    return c.json({
        filename: basename(rel),
        path: rel,
        kind: detectKind(source),
        name: extractIndicatorTitle(source) || basename(rel, '.pine'),
        source,
        inputs: inputs.map(i => ({
            key: i.name,
            var: i.name,
            group: i.group,
            title: i.title,
            type: i.type,
            value: i.defval,
            default: i.defval,
            ...(i.min != null && { min: i.min }),
            ...(i.max != null && { max: i.max }),
            ...(i.step != null && { step: i.step }),
            ...(i.tooltip != null && { tooltip: i.tooltip }),
            ...(i.options != null && { options: i.options }),
        })),
        variants: buildVariants(rel),
    });
});
// ── PUT /:path/inputs — update input values ─────────────────────────────────
pines.put('/:path{.+}/inputs', async (c) => {
    const rel = c.req.param('path').replace(/\/inputs$/, '');
    if (!safePath(rel))
        return c.json({ error: 'Invalid path' }, 400);
    const full = resolve(pineDir(), rel);
    if (!existsSync(full))
        return c.json({ error: 'Not found' }, 404);
    const body = await c.req.json();
    const changes = body.inputs ?? body;
    let source = readFileSync(full, 'utf-8');
    for (const [name, value] of Object.entries(changes)) {
        source = replaceInputDefval(source, name, value);
    }
    writeFileSync(full, source, 'utf-8');
    // Return full PineDetail shape so frontend can update state
    const inputs = extractInputs(source);
    return c.json({
        filename: basename(rel),
        path: rel,
        kind: detectKind(source),
        name: extractIndicatorTitle(source) || basename(rel, '.pine'),
        source,
        inputs: inputs.map(i => ({
            key: i.name,
            var: i.name,
            group: i.group,
            title: i.title,
            type: i.type,
            value: i.defval,
            default: i.defval,
            ...(i.min != null && { min: i.min }),
            ...(i.max != null && { max: i.max }),
            ...(i.step != null && { step: i.step }),
            ...(i.tooltip != null && { tooltip: i.tooltip }),
            ...(i.options != null && { options: i.options }),
        })),
        variants: buildVariants(rel),
    });
});
export default pines;

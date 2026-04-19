/** Settings — extracts input and style metadata from a Pine Script AST.
 *
 * Generates a JSON companion (_settings.json) with:
 * { indicator, inputs, styles }
 */
export function extractSettings(prog) {
    const indicatorName = extractIndicatorName(prog);
    const constants = collectConstants(prog);
    const inputs = extractInputs(prog, constants);
    const styles = extractStyles(prog);
    return { indicator: indicatorName, inputs, styles };
}
// ─── Internals ──────────────────────────────────────────────────────────────
function extractIndicatorName(prog) {
    for (const stmt of prog.statements) {
        if (stmt.kind !== 'IndicatorDecl')
            continue;
        const decl = stmt;
        if (decl.args?.length && decl.args[0].kind === 'StringLit')
            return decl.args[0].value;
        if (decl.kwargs?.['title']?.kind === 'StringLit')
            return decl.kwargs['title'].value;
        if (decl.kwargs?.['shorttitle']?.kind === 'StringLit')
            return decl.kwargs['shorttitle'].value;
    }
    return 'Indicator';
}
function collectConstants(prog) {
    const consts = new Map();
    for (const stmt of prog.statements) {
        if (stmt.kind !== 'VarDecl')
            continue;
        const d = stmt;
        if (d.isVar)
            continue;
        if (d.value?.kind === 'StringLit' && !consts.has(d.name)) {
            consts.set(d.name, d.value.value);
        }
    }
    return consts;
}
function resolveString(node, constants) {
    if (!node)
        return '';
    if (node.kind === 'StringLit')
        return node.value;
    if (node.kind === 'Identifier' && constants.has(node.name))
        return constants.get(node.name);
    if (node.kind === 'DotAccess') {
        const da = node;
        if (da.obj.kind === 'Identifier') {
            if (da.member.startsWith('style_'))
                return da.member.slice(6);
            return `${da.obj.name}.${da.member}`;
        }
    }
    return '';
}
function resolveValue(node) {
    if (!node)
        return null;
    if (node.kind === 'NumberLit') {
        const n = node;
        return n.isInt ? Math.trunc(n.value) : n.value;
    }
    if (node.kind === 'StringLit')
        return node.value;
    if (node.kind === 'BoolLit')
        return node.value;
    if (node.kind === 'NaLit')
        return null;
    if (node.kind === 'ArrayLit')
        return node.elements.map(e => resolveValue(e));
    return null;
}
function isInputCall(node) {
    if (node.kind === 'MethodCall') {
        const mc = node;
        if (mc.obj.kind === 'Identifier' && mc.obj.name === 'input')
            return [mc.method, true];
    }
    if (node.kind === 'FuncCall') {
        const fc = node;
        if (fc.func.kind === 'DotAccess') {
            const da = fc.func;
            if (da.obj.kind === 'Identifier' && da.obj.name === 'input')
                return [da.member, true];
        }
    }
    return ['', false];
}
function extractInputs(prog, constants) {
    const inputs = [];
    for (const stmt of prog.statements) {
        if (stmt.kind !== 'VarDecl')
            continue;
        const d = stmt;
        if (!d.value)
            continue;
        const [inputType, isInput] = isInputCall(d.value);
        if (!isInput)
            continue;
        const call = d.value;
        const defNode = call.args?.[0] ?? null;
        const defaultVal = inputType === 'color' && defNode ? resolveColor(defNode) : resolveValue(defNode);
        let title = '';
        if (call.args && call.args.length > 1)
            title = resolveString(call.args[1], constants);
        if (!title && call.kwargs?.['title'])
            title = resolveString(call.kwargs['title'], constants);
        const group = resolveString(call.kwargs?.['group'], constants);
        const key = group ? `${group}::${title}` : title;
        const entry = {
            key, var: d.name, group, title,
            type: inputType, value: defaultVal, default: defaultVal,
        };
        if (call.kwargs?.['minval'])
            entry.min = resolveValue(call.kwargs['minval']);
        if (call.kwargs?.['maxval'])
            entry.max = resolveValue(call.kwargs['maxval']);
        if (call.kwargs?.['step'])
            entry.step = resolveValue(call.kwargs['step']);
        if (call.kwargs?.['options'])
            entry.options = resolveValue(call.kwargs['options']);
        if (call.kwargs?.['tooltip'])
            entry.tooltip = resolveString(call.kwargs['tooltip'], constants);
        inputs.push(entry);
    }
    return inputs;
}
// ─── Color resolution ───────────────────────────────────────────────────────
const COLOR_MAP = {
    white: '#FFFFFF', black: '#000000', red: '#FF0000',
    green: '#00FF00', blue: '#0000FF', yellow: '#FFFF00',
    purple: '#800080', orange: '#FFA500', gray: '#808080',
    teal: '#008080', aqua: '#00FFFF', lime: '#00FF00',
    maroon: '#800000', navy: '#000080', olive: '#808000',
    silver: '#C0C0C0', fuchsia: '#FF00FF',
};
function colorToHex(name, transparency) {
    const base = COLOR_MAP[name] ?? '#808080';
    const alpha = Math.round(255 * (100 - transparency) / 100);
    return `${base}${alpha.toString(16).toUpperCase().padStart(2, '0')}`;
}
function hexWithAlpha(hex, transparency) {
    let base = hex.toUpperCase();
    if (base.length === 4) {
        base = `#${base[1]}${base[1]}${base[2]}${base[2]}${base[3]}${base[3]}`;
    }
    base = base.slice(0, 7);
    const alpha = Math.round(255 * (100 - transparency) / 100);
    return `${base}${alpha.toString(16).toUpperCase().padStart(2, '0')}`;
}
function resolveColorNewArgs(args) {
    if (!args.length)
        return null;
    const base = args[0];
    let transp = 0;
    if (args.length > 1 && args[1].kind === 'NumberLit')
        transp = Math.trunc(args[1].value);
    if (base.kind === 'DotAccess') {
        const da = base;
        if (da.obj.kind === 'Identifier' && da.obj.name === 'color')
            return colorToHex(da.member, transp);
    }
    if (base.kind === 'StringLit' && base.value.startsWith('#'))
        return hexWithAlpha(base.value, transp);
    return null;
}
function resolveColor(node) {
    if (node.kind === 'MethodCall') {
        const mc = node;
        if (mc.obj.kind === 'Identifier' && mc.obj.name === 'color' && mc.method === 'new')
            return resolveColorNewArgs(mc.args);
    }
    if (node.kind === 'FuncCall') {
        const fc = node;
        if (fc.func.kind === 'DotAccess') {
            const da = fc.func;
            if (da.obj.kind === 'Identifier' && da.obj.name === 'color' && da.member === 'new')
                return resolveColorNewArgs(fc.args);
        }
    }
    if (node.kind === 'DotAccess') {
        const da = node;
        if (da.obj.kind === 'Identifier' && da.obj.name === 'color')
            return colorToHex(da.member, 0);
    }
    if (node.kind === 'StringLit' && node.value.startsWith('#'))
        return hexWithAlpha(node.value, 0);
    return null;
}
function humanizeName(name) {
    const prefixes = { BX: 'Box', BB: 'Bubble', ST: 'Structure', PV: 'Pivot' };
    const parts = name.split('_');
    if (parts[0] && prefixes[parts[0]])
        parts[0] = prefixes[parts[0]];
    return parts.map(p => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join(' ');
}
function extractStyles(prog) {
    const styles = [];
    for (const stmt of prog.statements) {
        if (stmt.kind !== 'VarDecl')
            continue;
        const d = stmt;
        if (!d.isVar || !d.value)
            continue;
        if (d.typeHint !== 'color' && d.typeHint !== 'string')
            continue;
        if (d.typeHint === 'color') {
            const resolved = resolveColor(d.value);
            if (resolved) {
                styles.push({
                    key: d.name, name: humanizeName(d.name),
                    type: 'color', value: resolved, default: resolved,
                });
            }
        }
        else {
            const val = resolveString(d.value, new Map());
            if (val) {
                styles.push({
                    key: d.name, name: humanizeName(d.name),
                    type: 'string', value: val, default: val,
                });
            }
        }
    }
    return styles;
}

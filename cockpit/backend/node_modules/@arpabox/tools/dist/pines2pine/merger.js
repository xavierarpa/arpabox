/** pines2pine merger — merges multiple .pine SubIndicators into one .pine file.
 *
 * Port of merger.py. Uses the pine-lib lexer/parser for AST analysis.
 */
import { readFileSync, existsSync } from 'node:fs';
import { resolve, basename, dirname } from 'node:path';
import { tokenize, TT } from '../pine-lib/lexer.js';
import { parse } from '../pine-lib/parser.js';
// ─── Section types ──────────────────────────────────────────────────────────
const SECTION_ORDER = ['INPUTS', 'CONSTANTS', 'STATE', 'FUNCTIONS', 'LOGIC', 'LIVE_UPDATE'];
export function loadManifest(path) {
    const data = JSON.parse(readFileSync(path, 'utf-8'));
    return {
        output: data.output,
        engines: data.engines.map(e => ({
            name: e.name,
            file: e.file,
            prefix: e.prefix,
            renames: e.renames ?? {},
        })),
        sharedConstants: data.shared_constants ?? [],
        sharedFunctions: data.shared_functions ?? [],
        declarationType: data.declaration_type ?? 'indicator',
        indicatorName: data.indicator_name ?? 'Merged Indicator',
        shorttitle: data.shorttitle ?? 'Merged',
        maxBoxesCount: data.max_boxes_count ?? 500,
        maxLabelsCount: data.max_labels_count ?? 500,
        maxLinesCount: data.max_lines_count ?? 500,
        extraTail: data.extra_tail ?? '',
    };
}
// ─── Prefix map ─────────────────────────────────────────────────────────────
const PREFIX_MAP = {
    boxengine: 'bx', bubbleengine: 'bb', structureengine: 'st',
    pivotengine: 'pv', signals: 'sg',
};
function derivePrefix(filename) {
    let stem = basename(filename).replace(/\.pine$/i, '').toLowerCase();
    if (PREFIX_MAP[stem])
        return PREFIX_MAP[stem];
    for (const suffix of ['engine', 'indicator', 'sub']) {
        if (stem.endsWith(suffix))
            stem = stem.slice(0, -suffix.length);
    }
    const consonants = [...stem].filter(c => /[a-z]/i.test(c) && !'aeiou'.includes(c));
    if (consonants.length >= 2)
        return consonants.slice(0, 2).join('');
    return stem.slice(0, 2) || 'xx';
}
function deriveName(filename) {
    const stem = basename(filename).replace(/\.pine$/i, '');
    return stem.replace(/([a-z])([A-Z])/g, '$1 $2');
}
export function parseDirectives(source) {
    const result = { prefix: null, renames: {}, shared: [] };
    for (const line of source.split('\n')) {
        const s = line.trim();
        if (!s.startsWith('// @pines2pine'))
            continue;
        const rest = s.slice('// @pines2pine'.length).trim();
        if (!rest)
            continue;
        if (rest.startsWith('prefix=')) {
            result.prefix = rest.slice('prefix='.length).trim();
        }
        else if (rest.startsWith('rename ')) {
            for (const pair of rest.slice('rename '.length).trim().split(/\s+/)) {
                const [old, nw] = pair.split('=', 2);
                if (old && nw)
                    result.renames[old] = nw;
            }
        }
        else if (rest.startsWith('shared ')) {
            result.shared.push(...rest.slice('shared '.length).trim().split(/\s+/));
        }
    }
    return result;
}
function extractOutputMetadata(outputPath) {
    if (!existsSync(outputPath))
        return null;
    const source = readFileSync(outputPath, 'utf-8');
    const header = source.split('\n').slice(0, 20).join('\n');
    let declType = 'indicator';
    let m = header.match(/strategy\(\s*"([^"]+)"/);
    if (m)
        declType = 'strategy';
    else {
        m = header.match(/library\(\s*"([^"]+)"/);
        if (m)
            declType = 'library';
        else {
            m = header.match(/indicator\(\s*"([^"]+)"/);
        }
    }
    if (!m)
        return null;
    const meta = {
        declarationType: declType,
        indicatorName: m[1],
        shorttitle: '',
        maxBoxesCount: 500, maxLabelsCount: 500, maxLinesCount: 500,
    };
    const ms = header.match(/shorttitle\s*=\s*"([^"]+)"/);
    if (ms)
        meta.shorttitle = ms[1];
    for (const attr of ['maxBoxesCount', 'maxLabelsCount', 'maxLinesCount']) {
        const snaked = attr.replace(/([A-Z])/g, '_$1').toLowerCase();
        const mv = header.match(new RegExp(`${snaked}\\s*=\\s*(\\d+)`));
        if (mv)
            meta[attr] = Number(mv[1]);
    }
    return meta;
}
// ─── Symbol extraction ──────────────────────────────────────────────────────
function isInputValue(node) {
    if (!node)
        return false;
    if (node.kind === 'FuncCall') {
        const fc = node;
        if (fc.func.kind === 'DotAccess') {
            const da = fc.func;
            if (da.obj.kind === 'Identifier' && da.obj.name === 'input')
                return true;
        }
    }
    if (node.kind === 'MethodCall') {
        const mc = node;
        if (mc.obj.kind === 'Identifier' && mc.obj.name === 'input')
            return true;
    }
    return false;
}
function collectGlobalLocals(stmts, out) {
    for (const stmt of stmts) {
        if (stmt.kind === 'VarDecl') {
            const d = stmt;
            if (d.isVar || d.isVarip)
                continue;
            if (isInputValue(d.value))
                continue;
            if (/^[A-Z][A-Z_0-9]+$/.test(d.name))
                continue;
            out.push(d.name);
        }
        else if (stmt.kind === 'IfStmt') {
            const i = stmt;
            collectGlobalLocals(i.body, out);
            for (const [, b] of i.elseifClauses)
                collectGlobalLocals(b, out);
            collectGlobalLocals(i.elseBody, out);
        }
        else if (stmt.kind === 'ForStmt') {
            collectGlobalLocals(stmt.body, out);
        }
        else if (stmt.kind === 'WhileStmt') {
            collectGlobalLocals(stmt.body, out);
        }
    }
}
export function extractSymbols(source) {
    const tokens = tokenize(source);
    const prog = parse(tokens);
    const result = {
        inputs: [], constants: [], vars: [], functions: [], locals: [],
    };
    for (const stmt of prog.statements) {
        if (stmt.kind === 'IndicatorDecl')
            continue;
        if (stmt.kind === 'VarDecl') {
            const d = stmt;
            if (isInputValue(d.value))
                result.inputs.push(d.name);
            else if (d.isVar || d.isVarip)
                result.vars.push(d.name);
            else if (/^[A-Z][A-Z_0-9]+$/.test(d.name))
                result.constants.push(d.name);
            else
                result.locals.push(d.name);
            continue;
        }
        if (stmt.kind === 'FuncDef') {
            result.functions.push(stmt.name);
            continue;
        }
        if (['IfStmt', 'ForStmt', 'WhileStmt'].includes(stmt.kind)) {
            collectGlobalLocals([stmt], result.locals);
        }
    }
    return result;
}
function extractLocalDecls(source) {
    const tokens = tokenize(source);
    const prog = parse(tokens);
    const names = [];
    for (const stmt of prog.statements) {
        if (stmt.kind === 'IndicatorDecl' || stmt.kind === 'FuncDef')
            continue;
        collectGlobalLocals([stmt], names);
    }
    return new Set(names);
}
// ─── Body start detection ───────────────────────────────────────────────────
/** Detect if source uses indicator(), strategy(), or library(). */
export function detectDeclarationType(source) {
    const tokens = tokenize(source);
    for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i];
        if (tok.type === TT.IDENT && (tok.value === 'strategy' || tok.value === 'indicator' || tok.value === 'library')) {
            if (i + 1 < tokens.length && tokens[i + 1].type === TT.LPAREN) {
                return tok.value;
            }
        }
    }
    return 'indicator';
}
export function findBodyStart(source) {
    const tokens = tokenize(source);
    let lastHeaderLine = 0;
    let i = 0;
    while (i < tokens.length) {
        const tok = tokens[i];
        if (tok.type === TT.ANNOTATION && tok.value.includes('version')) {
            lastHeaderLine = Math.max(lastHeaderLine, tok.line);
            i++;
            continue;
        }
        if (tok.type === TT.IDENT && (tok.value === 'indicator' || tok.value === 'strategy' || tok.value === 'library')) {
            if (i + 1 < tokens.length && tokens[i + 1].type === TT.LPAREN) {
                let depth = 0;
                for (let j = i + 1; j < tokens.length; j++) {
                    if (tokens[j].type === TT.LPAREN)
                        depth++;
                    else if (tokens[j].type === TT.RPAREN) {
                        depth--;
                        if (depth === 0) {
                            lastHeaderLine = Math.max(lastHeaderLine, tokens[j].line);
                            break;
                        }
                    }
                }
                break;
            }
        }
        i++;
    }
    return lastHeaderLine;
}
// ─── Section detection ──────────────────────────────────────────────────────
function detectSection(line) {
    const s = line.trim();
    if (!s.startsWith('//'))
        return null;
    const upper = s.toUpperCase();
    if (upper.includes('── INPUTS'))
        return 'INPUTS';
    if (upper.includes('── CONSTANTS'))
        return 'CONSTANTS';
    if (upper.includes('── STATE'))
        return 'STATE';
    if (upper.includes('── PURE FUNCTIONS') || upper.includes('── FUNCTIONS'))
        return 'FUNCTIONS';
    if (upper.includes('── MAIN LOGIC') || upper.includes('── LOGIC'))
        return 'LOGIC';
    if (upper.includes('LIVE_UPDATE') || upper.includes('LIVE UPDATE'))
        return 'LIVE_UPDATE';
    if (s.includes('║')) {
        const content = s.replace(/[║╔╚═\s/]/g, ' ').trim().toUpperCase();
        const head = content.split(/\s*[—\-:]\s*/)[0];
        if (head.split(/\s+/).length <= 3) {
            if (head === 'STATE')
                return 'STATE';
            if (head === 'FUNCIONES' || head === 'FUNCTIONS')
                return 'FUNCTIONS';
            if (head.startsWith('PASO') || head.startsWith('STEP'))
                return 'LOGIC';
        }
    }
    return null;
}
function parseSections(text) {
    const sections = {
        INPUTS: [], CONSTANTS: [], STATE: [], FUNCTIONS: [], LOGIC: [], LIVE_UPDATE: [],
    };
    let current = null;
    for (const line of text.split('\n')) {
        const det = detectSection(line);
        if (det !== null)
            current = det;
        if (current !== null)
            sections[current].push(line);
    }
    return sections;
}
// ─── Renaming ───────────────────────────────────────────────────────────────
function applyRenames(text, renames) {
    if (!Object.keys(renames).length)
        return text;
    const sorted = Object.entries(renames).sort((a, b) => b[0].length - a[0].length);
    for (const [old, nw] of sorted) {
        text = text.replace(new RegExp(`\\b${escapeRegExp(old)}\\b`, 'g'), nw);
    }
    return text;
}
function escapeRegExp(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
// ─── Shared symbol dedup ────────────────────────────────────────────────────
function stripSharedConstants(lines, alreadyDefined) {
    return lines.filter(line => {
        for (const sym of alreadyDefined) {
            if (new RegExp(`\\b${escapeRegExp(sym)}\\b`).test(line) && line.includes('var '))
                return false;
        }
        return true;
    });
}
function parseFunctionBlocks(lines) {
    const blocks = [];
    let buf = [];
    let bufName = null;
    let inBody = false;
    function flush() {
        if (buf.length)
            blocks.push([bufName, [...buf]]);
        buf = [];
        bufName = null;
        inBody = false;
    }
    for (const line of lines) {
        const stripped = line.trim();
        let isFuncDef = false;
        let fname = '';
        if (stripped && !/^\s/.test(line[0]) && !stripped.startsWith('//')) {
            const m = stripped.match(/^(\w+)\s*\(/);
            if (m && line.includes('=>')) {
                isFuncDef = true;
                fname = m[1];
            }
        }
        if (isFuncDef) {
            flush();
            bufName = fname;
            buf.push(line);
            inBody = true;
        }
        else if (inBody) {
            if (line[0] === ' ' || line[0] === '\t')
                buf.push(line);
            else {
                flush();
                buf.push(line);
            }
        }
        else {
            buf.push(line);
        }
    }
    flush();
    return blocks;
}
function stripSharedFunctions(lines, sharedNames, alreadyDefined) {
    const blocks = parseFunctionBlocks(lines);
    const shared = [];
    const specific = [];
    for (const [funcName, blockLines] of blocks) {
        if (funcName !== null && sharedNames.includes(funcName)) {
            if (!alreadyDefined.has(funcName)) {
                alreadyDefined.add(funcName);
                shared.push(...blockLines);
            }
        }
        else {
            specific.push(...blockLines);
        }
    }
    return [shared, specific];
}
// ─── Header generation ──────────────────────────────────────────────────────
function generateHeader(manifest, engineNames) {
    const declType = manifest.declarationType;
    const engineList = engineNames.map((name, i) => `// ║  ${i + 1}. ${name.padEnd(56)}║`).join('\n');
    const kindLabel = declType === 'strategy' ? 'strategy' : declType === 'library' ? 'library' : 'indicator';
    const title = manifest.indicatorName.padStart(36 + Math.ceil(manifest.indicatorName.length / 2))
        .padEnd(72);
    let declaration;
    if (declType === 'strategy') {
        declaration = `\
strategy("${manifest.indicatorName}", overlay=true, shorttitle="${manifest.shorttitle}",
         max_boxes_count=${manifest.maxBoxesCount}, max_labels_count=${manifest.maxLabelsCount}, max_lines_count=${manifest.maxLinesCount},
         default_qty_type=strategy.percent_of_equity, default_qty_value=1,
         initial_capital=10000, commission_type=strategy.commission.percent,
         commission_value=0.01, slippage=2,
         process_orders_on_close=false, calc_on_every_tick=false)`;
    }
    else if (declType === 'library') {
        declaration = `\
library("${manifest.indicatorName}", overlay=true)`;
    }
    else {
        declaration = `\
indicator("${manifest.indicatorName}", overlay=true, shorttitle="${manifest.shorttitle}",
         max_boxes_count=${manifest.maxBoxesCount}, max_labels_count=${manifest.maxLabelsCount}, max_lines_count=${manifest.maxLinesCount})`;
    }
    return `\
// ╔══════════════════════════════════════════════════════════════════════════╗
// ║${title}║
// ║                                                                          ║
// ║  Multi-engine ${kindLabel} for TradingView.${''.padEnd(Math.max(0, 37 - kindLabel.length))}║
// ║  Automatically generated by pines2pine.                                  ║
// ║                                                                          ║
// ║  ENGINES:                                                                ║
${engineList}
// ╚══════════════════════════════════════════════════════════════════════════╝
//@version=5
${declaration}
`;
}
function stripSectionMarker(lines) {
    if (!lines.length)
        return '';
    let start = 0;
    while (start < lines.length) {
        const s = lines[start].trim();
        if (detectSection(lines[start]) !== null) {
            start++;
            continue;
        }
        if (/^\/\/\s*[╔╚═]+/.test(s)) {
            start++;
            continue;
        }
        break;
    }
    return lines.slice(start).join('\n');
}
// ─── Tail file collection ───────────────────────────────────────────────────
function collectTailFiles(pineFiles, baseDir) {
    const seenDirs = new Set();
    const parts = [];
    for (const f of pineFiles) {
        const dir = dirname(resolve(baseDir, f));
        if (seenDirs.has(dir))
            continue;
        seenDirs.add(dir);
        // Node doesn't have glob built-in — use fs to find _*.pine
        try {
            const { readdirSync } = require('node:fs');
            const entries = readdirSync(dir).filter((name) => name.startsWith('_') && name.endsWith('.pine')).sort();
            for (const tf of entries) {
                const content = readFileSync(resolve(dir, tf), 'utf-8').trim();
                if (!content)
                    continue;
                const bodyStart = findBodyStart(content);
                const body = content.split('\n').slice(bodyStart).join('\n').trim();
                if (body) {
                    parts.push(`// ── ${tf.replace(/\.pine$/, '')} ──`);
                    parts.push(body);
                }
            }
        }
        catch { /* dir unreadable — skip */ }
    }
    return parts.join('\n');
}
// ─── Shared symbol detection ────────────────────────────────────────────────
function detectSharedSymbols(allSymbols) {
    const engines = Object.keys(allSymbols);
    if (engines.length < 2)
        return [[], []];
    const constSets = engines.map(e => new Set(allSymbols[e].constants ?? []));
    const funcSets = engines.map(e => new Set(allSymbols[e].functions ?? []));
    const sharedConst = [...constSets[0]].filter(c => constSets.every(s => s.has(c))).sort();
    const sharedFunc = [...funcSets[0]].filter(f => funcSets.every(s => s.has(f))).sort();
    return [sharedConst, sharedFunc];
}
function computeAutoRenames(engineSymbols, prefix, sharedNames, conflicting) {
    const renames = {};
    const allNames = new Set();
    for (const names of Object.values(engineSymbols))
        for (const n of names)
            allNames.add(n);
    for (const name of allNames) {
        if (sharedNames.has(name))
            continue;
        if (!conflicting.has(name))
            continue;
        renames[name] = /^[A-Z][A-Z_0-9]+$/.test(name)
            ? `${prefix.toUpperCase()}_${name}`
            : `${prefix}_${name}`;
    }
    return renames;
}
// ─── Build manifest from files ──────────────────────────────────────────────
export function buildManifestFromFiles(pineFiles, baseDir, output, indicatorName, shorttitle) {
    const base = baseDir ?? process.cwd();
    if (!output) {
        const firstParent = dirname(pineFiles[0]);
        output = resolve(firstParent, 'merged_output.pine');
    }
    const outPath = resolve(base, output);
    const existingMeta = extractOutputMetadata(outPath);
    const stem = basename(outPath).replace(/\.pine$/, '').replace(/_/g, ' ');
    const finalName = indicatorName ?? existingMeta?.indicatorName ?? stem;
    const finalShort = shorttitle ?? existingMeta?.shorttitle ?? stem;
    const maxBoxes = existingMeta?.maxBoxesCount ?? 500;
    const maxLabels = existingMeta?.maxLabelsCount ?? 500;
    const maxLines = existingMeta?.maxLinesCount ?? 500;
    // Auto-detect declaration type from first source file
    let declType = existingMeta?.declarationType ?? 'indicator';
    const directiveShared = [];
    const engines = [];
    const allSymbols = {};
    for (const filePath of pineFiles) {
        const source = readFileSync(resolve(base, filePath), 'utf-8');
        const directives = parseDirectives(source);
        directiveShared.push(...directives.shared);
        // Use first file's declaration type as the merged output type
        if (engines.length === 0) {
            const detected = detectDeclarationType(source);
            if (!existingMeta)
                declType = detected;
        }
        const name = deriveName(basename(filePath));
        let prefix = directives.prefix ?? derivePrefix(basename(filePath));
        const usedPrefixes = new Set(engines.map(e => e.prefix));
        const orig = prefix;
        let counter = 2;
        while (usedPrefixes.has(prefix)) {
            prefix = `${orig}${counter++}`;
        }
        const symbols = extractSymbols(source);
        allSymbols[name] = symbols;
        engines.push({ name, file: filePath, prefix, renames: { ...directives.renames } });
    }
    let [sharedConstants, sharedFunctions] = detectSharedSymbols(allSymbols);
    for (const sym of directiveShared) {
        if (/^[A-Z][A-Z_0-9]+$/.test(sym)) {
            if (!sharedConstants.includes(sym))
                sharedConstants.push(sym);
        }
        else {
            if (!sharedFunctions.includes(sym))
                sharedFunctions.push(sym);
        }
    }
    const sharedNames = new Set([...sharedConstants, ...sharedFunctions]);
    const nameToEngines = {};
    for (const [eName, symbols] of Object.entries(allSymbols)) {
        for (const names of Object.values(symbols)) {
            for (const symName of names) {
                (nameToEngines[symName] ??= []).push(eName);
            }
        }
    }
    const conflicting = new Set(Object.entries(nameToEngines)
        .filter(([n, e]) => e.length > 1 && !sharedNames.has(n))
        .map(([n]) => n));
    for (const engine of engines) {
        const auto = computeAutoRenames(allSymbols[engine.name], engine.prefix, sharedNames, conflicting);
        engine.renames = { ...auto, ...engine.renames };
    }
    const extraTail = collectTailFiles(pineFiles, base);
    return {
        output, engines, sharedConstants, sharedFunctions,
        declarationType: declType,
        indicatorName: finalName, shorttitle: finalShort,
        maxBoxesCount: maxBoxes, maxLabelsCount: maxLabels, maxLinesCount: maxLines,
        extraTail,
    };
}
export function manifestToDict(manifest) {
    return {
        output: manifest.output,
        declaration_type: manifest.declarationType,
        indicator_name: manifest.indicatorName,
        shorttitle: manifest.shorttitle,
        max_boxes_count: manifest.maxBoxesCount,
        max_labels_count: manifest.maxLabelsCount,
        max_lines_count: manifest.maxLinesCount,
        shared_constants: manifest.sharedConstants,
        shared_functions: manifest.sharedFunctions,
        extra_tail: manifest.extraTail,
        engines: manifest.engines.map(e => ({
            name: e.name, file: e.file, prefix: e.prefix, renames: e.renames,
        })),
    };
}
// ─── Main merge ─────────────────────────────────────────────────────────────
export function mergeEngines(manifest, baseDir) {
    const base = baseDir ?? process.cwd();
    // Phase 1: read, rename, parse sections
    const allSections = {};
    const engineLocals = {};
    for (const engine of manifest.engines) {
        const source = readFileSync(resolve(base, engine.file), 'utf-8');
        engineLocals[engine.name] = extractLocalDecls(source);
        const bodyStart = findBodyStart(source);
        let body = source.split('\n').slice(bodyStart).join('\n');
        body = applyRenames(body, engine.renames);
        allSections[engine.name] = parseSections(body);
    }
    // Phase 2: build output
    const parts = [];
    const engineNames = manifest.engines.map(e => e.name);
    // 1) Header
    parts.push(generateHeader(manifest, engineNames));
    // 2) INPUTS
    parts.push('// ═══════════════════════════════════════════════════════════════════════════');
    parts.push('// INPUTS');
    parts.push('// ═══════════════════════════════════════════════════════════════════════════');
    parts.push('');
    for (const engine of manifest.engines) {
        const sectionLines = allSections[engine.name].INPUTS;
        if (sectionLines.length) {
            parts.push(`// ── ${engine.name} ${'─'.repeat(Math.max(1, 60 - engine.name.length))}──`);
            parts.push(stripSectionMarker(sectionLines));
            parts.push('');
        }
    }
    // 3) CONSTANTS — shared only once
    parts.push('// ═══════════════════════════════════════════════════════════════════════════');
    parts.push('// CONSTANTS');
    parts.push('// ═══════════════════════════════════════════════════════════════════════════');
    const definedConstants = new Set();
    let firstConstantsEmitted = false;
    for (const engine of manifest.engines) {
        const sectionLines = allSections[engine.name].CONSTANTS;
        if (!sectionLines.length)
            continue;
        const cleaned = stripSectionMarker(sectionLines).split('\n');
        if (manifest.sharedConstants.length) {
            if (!firstConstantsEmitted) {
                const shared = cleaned.filter(ln => manifest.sharedConstants.some(s => new RegExp(`\\b${escapeRegExp(s)}\\b`).test(ln)) && ln.includes('var '));
                if (shared.length) {
                    parts.push(shared.join('\n'));
                    for (const s of manifest.sharedConstants)
                        definedConstants.add(s);
                    firstConstantsEmitted = true;
                }
            }
            const nonShared = stripSharedConstants(cleaned, definedConstants);
            const nonEmpty = nonShared.filter(ln => ln.trim());
            if (nonEmpty.length)
                parts.push(nonEmpty.join('\n'));
        }
        else {
            parts.push(cleaned.join('\n'));
        }
    }
    parts.push('');
    // 4) STATE
    parts.push('// ═══════════════════════════════════════════════════════════════════════════');
    parts.push('// STATE');
    parts.push('// ═══════════════════════════════════════════════════════════════════════════');
    for (const engine of manifest.engines) {
        const sectionLines = allSections[engine.name].STATE;
        if (sectionLines.length) {
            parts.push('');
            parts.push(`// ── ${engine.name} ${'─'.repeat(Math.max(1, 60 - engine.name.length))}──`);
            parts.push(stripSectionMarker(sectionLines));
        }
    }
    parts.push('');
    // 5) FUNCTIONS — shared first, then engine-specific
    const definedFunctions = new Set();
    const sharedFuncParts = [];
    const engineFuncParts = [];
    for (const engine of manifest.engines) {
        const sectionLines = allSections[engine.name].FUNCTIONS;
        if (!sectionLines.length)
            continue;
        const contentLines = stripSectionMarker(sectionLines).split('\n');
        if (manifest.sharedFunctions.length) {
            const [shared, specific] = stripSharedFunctions(contentLines, manifest.sharedFunctions, definedFunctions);
            if (shared.length)
                sharedFuncParts.push(...shared);
            if (specific.length) {
                engineFuncParts.push(`// ── ${engine.name} ${'─'.repeat(Math.max(1, 60 - engine.name.length))}──`);
                engineFuncParts.push(...specific);
                engineFuncParts.push('');
            }
        }
        else {
            engineFuncParts.push(`// ── ${engine.name} ${'─'.repeat(Math.max(1, 60 - engine.name.length))}──`);
            engineFuncParts.push(...contentLines);
            engineFuncParts.push('');
        }
    }
    if (sharedFuncParts.length || engineFuncParts.length) {
        parts.push('// ═══════════════════════════════════════════════════════════════════════════');
        parts.push('// FUNCTIONS');
        parts.push('// ═══════════════════════════════════════════════════════════════════════════');
        if (sharedFuncParts.length) {
            parts.push('');
            parts.push('// ── Shared ' + '─'.repeat(49) + '──');
            parts.push(sharedFuncParts.join('\n'));
            parts.push('');
        }
        if (engineFuncParts.length)
            parts.push(engineFuncParts.join('\n'));
    }
    // 6) LOGIC — with auto-resolution of collisions
    const logicTexts = {};
    for (const engine of manifest.engines) {
        const sectionLines = allSections[engine.name].LOGIC;
        if (sectionLines.length)
            logicTexts[engine.name] = stripSectionMarker(sectionLines);
    }
    const engineLocalsEffective = {};
    for (const engine of manifest.engines) {
        const effective = new Set();
        for (const name of engineLocals[engine.name] ?? []) {
            effective.add(engine.renames[name] ?? name);
        }
        engineLocalsEffective[engine.name] = effective;
    }
    const effToEngines = {};
    for (const [eName, names] of Object.entries(engineLocalsEffective)) {
        for (const name of names)
            (effToEngines[name] ??= []).push(eName);
    }
    const collidingLocals = new Set(Object.entries(effToEngines).filter(([, e]) => e.length > 1).map(([n]) => n));
    const enginePrefixMap = Object.fromEntries(manifest.engines.map(e => [e.name, e.prefix]));
    if (collidingLocals.size) {
        for (const eName of Object.keys(logicTexts)) {
            const prefix = enginePrefixMap[eName] ?? '';
            if (!prefix)
                continue;
            const autoRenames = {};
            for (const name of collidingLocals) {
                if (engineLocalsEffective[eName]?.has(name))
                    autoRenames[name] = `${prefix}_${name}`;
            }
            if (Object.keys(autoRenames).length)
                logicTexts[eName] = applyRenames(logicTexts[eName], autoRenames);
        }
    }
    parts.push('// ═══════════════════════════════════════════════════════════════════════════');
    parts.push('// MAIN LOGIC');
    parts.push('// ═══════════════════════════════════════════════════════════════════════════');
    for (const engine of manifest.engines) {
        const text = logicTexts[engine.name];
        if (text) {
            parts.push('');
            parts.push(`// ── ${engine.name} ${'─'.repeat(Math.max(1, 60 - engine.name.length))}──`);
            parts.push(text);
            parts.push('');
        }
    }
    // 7) LIVE_UPDATE
    const liveParts = [];
    for (const engine of manifest.engines) {
        const sectionLines = allSections[engine.name].LIVE_UPDATE;
        if (sectionLines.length) {
            liveParts.push(`// ── ${engine.name} ──`);
            liveParts.push(stripSectionMarker(sectionLines));
            liveParts.push('');
        }
    }
    if (liveParts.length) {
        parts.push('// ═══════════════════════════════════════════════════════════════════════════');
        parts.push('// LIVE UPDATE (every tick)');
        parts.push('// ═══════════════════════════════════════════════════════════════════════════');
        parts.push('');
        parts.push(...liveParts);
    }
    // 8) Extra tail
    if (manifest.extraTail) {
        parts.push('');
        parts.push(manifest.extraTail);
    }
    return parts.join('\n') + '\n';
}

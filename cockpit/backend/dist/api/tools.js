/** Tools API — whitelisted tool execution and MT5 deploy. */
import { Hono } from 'hono';
import { readdirSync, readFileSync, writeFileSync, existsSync, copyFileSync, mkdirSync, statSync, rmSync } from 'node:fs';
import { execSync, spawn } from 'node:child_process';
import { resolve, extname, basename, relative } from 'node:path';
import { getSettings } from '../config.js';
import { tokenize, parse as parsePine } from '@arpabox/tools/pine-lib';
import { generate as generateJS } from '@arpabox/tools/pine2js';
import { generate as generateMQ5 } from '@arpabox/tools/pine2mq5';
import { buildManifestFromFiles, mergeEngines, detectDeclarationType } from '@arpabox/tools/pines2pine';
import { buildSettings } from './pines.js';
const tools = new Hono();
function getToolDefs() {
    return [
        {
            id: 'clean_logs', label: 'Clean Logs', description: 'Remove old backtest logs',
            category: 'maintenance',
            params: [{ name: 'days', type: 'int', required: false, description: 'Remove logs older than N days', default: '30' }],
        },
        {
            id: 'clean_caches', label: 'Clean Caches', description: 'Remove cached candle data',
            category: 'maintenance',
            params: [],
        },
        {
            id: 'pine2js', label: 'Pine → JS', description: 'Transpile Pine Script to JavaScript',
            category: 'transpile',
            params: [{ name: 'input', type: 'string', required: true, description: 'Pine file path (relative to scripts/pines/pine/)' }],
        },
        {
            id: 'pine2mq5', label: 'Pine → MQ5', description: 'Transpile Pine Script to MQL5',
            category: 'transpile',
            params: [{ name: 'input', type: 'string', required: true, description: 'Pine file path (relative to scripts/pines/pine/)' }],
        },
        {
            id: 'pines2pine', label: 'Merge Pines', description: 'Merge multiple Pine engines into one',
            category: 'transpile',
            params: [{ name: 'manifest', type: 'string', required: true, description: 'Manifest TOML file' }],
        },
        {
            id: 'deploy_mt5', label: 'MT5 Deploy', description: 'Deploy MQ5 files to MetaTrader 5',
            category: 'deploy',
            params: [],
        },
        {
            id: 'mt5_terminal', label: 'MT5 Terminal', description: 'Launch or stop MetaTrader 5 terminal',
            category: 'process',
            params: [{ name: 'action', type: 'string', required: true, description: 'start or stop' }],
        },
    ];
}
// ── Whitelist & Validation ──────────────────────────────────────────────────
const SAFE_PATH = /^[\w\-.\/\\]+$/;
const TOOL_IDS = new Set(['clean_logs', 'clean_caches', 'pine2js', 'pine2mq5', 'pines2pine', 'deploy_mt5', 'mt5_terminal']);
// ── GET / — list tools ──────────────────────────────────────────────────────
tools.get('/', (c) => c.json(getToolDefs()));
// ── GET /mt5-status — check if MT5 terminal is running ──────────────────────
tools.get('/mt5-status', (c) => {
    const cfg = getSettings().arpaboxConfig;
    const terminalPath = cfg.mt5?.terminal_path;
    if (!terminalPath)
        return c.json({ running: false, exeFound: false });
    return c.json({ running: isMt5Running(), exeFound: !!getMt5ExePath(terminalPath) });
});
// ── GET /pine-files — list .pine files for transpiler inputs ────────────────
tools.get('/pine-files', (c) => {
    const dir = resolve(getSettings().workspaceRoot, 'scripts/pines/pine');
    if (!existsSync(dir))
        return c.json([]);
    const files = [];
    function walk(d, prefix = '') {
        for (const item of readdirSync(d)) {
            const full = resolve(d, item);
            const rel = prefix ? `${prefix}/${item}` : item;
            if (statSync(full).isDirectory())
                walk(full, rel);
            else if (extname(item) === '.pine') {
                const src = readFileSync(full, 'utf-8');
                files.push({ file: rel, type: detectDeclarationType(src) });
            }
        }
    }
    walk(dir);
    files.sort((a, b) => a.file.localeCompare(b.file));
    return c.json(files);
});
// ── GET /pine-merge-files — list source and output pine files ────────────────
tools.get('/pine-merge-files', (c) => {
    const dir = resolve(getSettings().workspaceRoot, 'scripts/pines/pine');
    if (!existsSync(dir))
        return c.json({ sources: [], outputs: [] });
    const sources = [];
    const outputs = [];
    function walk(d, prefix = '') {
        for (const item of readdirSync(d)) {
            const full = resolve(d, item);
            const rel = prefix ? `${prefix}/${item}` : item;
            if (statSync(full).isDirectory())
                walk(full, rel);
            else if (extname(item) === '.pine') {
                const content = readFileSync(full, 'utf-8');
                const type = detectDeclarationType(content);
                if (prefix)
                    sources.push({ file: rel, type });
                else
                    outputs.push({ file: rel, type });
            }
        }
    }
    walk(dir);
    sources.sort((a, b) => a.file.localeCompare(b.file));
    outputs.sort((a, b) => a.file.localeCompare(b.file));
    return c.json({ sources, outputs });
});
tools.post('/run', async (c) => {
    const req = await c.req.json();
    const toolId = req.tool ?? req.id ?? '';
    if (!TOOL_IDS.has(toolId))
        return c.json({ error: `Unknown tool: ${toolId}` }, 400);
    // Map flat frontend fields into params
    const params = { ...(req.params ?? {}) };
    if (req.file && !params.input)
        params.input = req.file;
    if (req.output_file && !params.manifest)
        params.manifest = req.output_file;
    if (req.target)
        params.target = req.target;
    if (req.subfolder)
        params.subfolder = req.subfolder;
    // Validate path params
    for (const v of Object.values(params)) {
        if (typeof v === 'string' && v.includes('..'))
            return c.json({ error: 'Path traversal not allowed' }, 400);
    }
    const s = getSettings();
    const root = s.workspaceRoot;
    // MT5 Deploy — special handling
    if (toolId === 'deploy_mt5')
        return mt5Deploy(c, s);
    if (toolId === 'mt5_terminal')
        return mt5Terminal(c, s, params.action ?? req.params?.action ?? '');
    try {
        switch (toolId) {
            case 'clean_logs': {
                const logsBase = resolve(root, 'logs');
                const target = params.target?.toLowerCase();
                const platforms = (!target || target === 'all')
                    ? ['etoro', 'metatrader5', 'tradingview', 'simulator']
                    : [target];
                let removed = 0;
                for (const p of platforms) {
                    const btDir = resolve(logsBase, p, 'backtest');
                    if (!existsSync(btDir))
                        continue;
                    for (const d of readdirSync(btDir)) {
                        rmSync(resolve(btDir, d), { recursive: true, force: true });
                        removed++;
                    }
                }
                return c.json({ exit_code: 0, stdout: `Removed ${removed} backtest directories.`, stderr: '' });
            }
            case 'clean_caches': {
                const target2 = params.target?.toLowerCase();
                const cplatforms = (!target2 || target2 === 'all')
                    ? ['etoro', 'metatrader5']
                    : [target2];
                let removed = 0;
                for (const p of cplatforms) {
                    const dir = resolve(root, 'logs', p, 'cache', 'candles');
                    if (!existsSync(dir))
                        continue;
                    for (const f of readdirSync(dir).filter(f => f.endsWith('.json'))) {
                        rmSync(resolve(dir, f), { force: true });
                        removed++;
                    }
                }
                return c.json({ exit_code: 0, stdout: `Removed ${removed} cache files.`, stderr: '' });
            }
            case 'pine2js': {
                const input = params.input ?? '';
                const full = resolve(root, 'scripts/pines/pine', input);
                if (!existsSync(full))
                    return c.json({ exit_code: 1, stdout: '', stderr: `File not found: ${input}` });
                const source = readFileSync(full, 'utf-8');
                const ast = parsePine(tokenize(source));
                const settings = buildSettings(source);
                const js = generateJS(ast, settings);
                const outPath = resolve(root, 'scripts/pines/js', input.replace('.pine', '.js'));
                mkdirSync(resolve(outPath, '..'), { recursive: true });
                writeFileSync(outPath, js, 'utf-8');
                return c.json({ exit_code: 0, stdout: `Written: ${outPath}`, stderr: '' });
            }
            case 'pine2mq5': {
                const input = params.input ?? '';
                const full = resolve(root, 'scripts/pines/pine', input);
                if (!existsSync(full))
                    return c.json({ exit_code: 1, stdout: '', stderr: `File not found: ${input}` });
                const source = readFileSync(full, 'utf-8');
                // Auto-route: strategy → experts, indicator → indicators, library → skip.
                // An explicit subfolder param still wins (back-compat).
                const declType = detectDeclarationType(source);
                if (declType === 'library') {
                    return c.json({ exit_code: 0, stdout: `Skipped (library): ${input}`, stderr: '' });
                }
                const autoSubfolder = declType === 'strategy' ? 'experts' : 'indicators';
                const subfolder = params.subfolder ?? autoSubfolder;
                const ast = parsePine(tokenize(source));
                const mq5 = generateMQ5(ast);
                const outPath = resolve(root, 'scripts/pines/mq5', subfolder, input.replace('.pine', '.mq5'));
                mkdirSync(resolve(outPath, '..'), { recursive: true });
                writeFileSync(outPath, mq5, 'utf-8');
                return c.json({ exit_code: 0, stdout: `Written (${declType} → ${subfolder}): ${outPath}`, stderr: '' });
            }
            case 'pines2pine': {
                const pineBase = resolve(root, 'scripts/pines/pine');
                const outputFile = params.manifest ?? '';
                const sourceFiles = req.files ?? [];
                if (!sourceFiles.length)
                    return c.json({ exit_code: 1, stdout: '', stderr: 'No source files selected' });
                if (!outputFile)
                    return c.json({ exit_code: 1, stdout: '', stderr: 'No output file selected' });
                // Resolve source paths relative to pine dir
                for (const f of sourceFiles) {
                    if (!existsSync(resolve(pineBase, f)))
                        return c.json({ exit_code: 1, stdout: '', stderr: `Source not found: ${f}` });
                }
                const manifest = buildManifestFromFiles(sourceFiles, pineBase, outputFile);
                const merged = mergeEngines(manifest, pineBase);
                const outPath = resolve(pineBase, outputFile);
                writeFileSync(outPath, merged, 'utf-8');
                return c.json({ exit_code: 0, stdout: `Merged into: ${basename(outPath)}`, stderr: '' });
            }
            default:
                return c.json({ error: 'Tool not configured' }, 500);
        }
    }
    catch (e) {
        return c.json({ exit_code: 1, stdout: '', stderr: String(e) });
    }
});
function getMt5ExePath(_terminalPath) {
    // MT5 is installed in Program Files, not in the AppData profile folder.
    // Probe common installation paths; fall back to registry-style conventional location.
    const candidates = [
        'C:\\Program Files\\MetaTrader 5\\terminal64.exe',
        'C:\\Program Files (x86)\\MetaTrader 5\\terminal64.exe',
        'C:\\MetaTrader 5\\terminal64.exe',
    ];
    // Also try the running process path if it's already open
    try {
        const out = execSync('wmic process where "name=\'terminal64.exe\'" get ExecutablePath /value 2>nul', { encoding: 'utf-8' });
        const match = out.match(/ExecutablePath=(.+)/);
        if (match)
            candidates.unshift(match[1].trim());
    }
    catch { /* ignore */ }
    for (const c of candidates) {
        if (existsSync(c))
            return c;
    }
    return null;
}
function isMt5Running() {
    try {
        const out = execSync('tasklist /FI "IMAGENAME eq terminal64.exe" /NH', { encoding: 'utf-8' });
        return out.includes('terminal64.exe');
    }
    catch {
        return false;
    }
}
async function mt5Terminal(c, s, action) {
    const cfg = s.arpaboxConfig;
    const terminalPath = cfg.mt5?.terminal_path;
    if (!terminalPath)
        return c.json({ error: 'MT5 terminal_path not configured in arpabox.toml or arpabox.local.toml' }, 400);
    if (action === 'status') {
        const running = isMt5Running();
        const exe = getMt5ExePath(terminalPath);
        return c.json({ exit_code: 0, stdout: JSON.stringify({ running, exeFound: !!exe }), stderr: '' });
    }
    if (action === 'start') {
        if (isMt5Running())
            return c.json({ exit_code: 0, stdout: 'MetaTrader 5 is already running.', stderr: '' });
        const exe = getMt5ExePath(terminalPath);
        if (!exe)
            return c.json({ exit_code: 1, stdout: '', stderr: `terminal64.exe not found near ${terminalPath}` });
        const child = spawn(exe, [], { detached: true, stdio: 'ignore' });
        child.unref();
        return c.json({ exit_code: 0, stdout: 'MetaTrader 5 launched.', stderr: '' });
    }
    if (action === 'stop') {
        if (!isMt5Running())
            return c.json({ exit_code: 0, stdout: 'MetaTrader 5 is not running.', stderr: '' });
        try {
            execSync('taskkill /IM terminal64.exe /F', { encoding: 'utf-8' });
            return c.json({ exit_code: 0, stdout: 'MetaTrader 5 stopped.', stderr: '' });
        }
        catch (e) {
            return c.json({ exit_code: 1, stdout: '', stderr: `Failed to stop MT5: ${e}` });
        }
    }
    return c.json({ error: 'Invalid action. Use start, stop, or status.' }, 400);
}
// ── MT5 Deploy ──────────────────────────────────────────────────────────────
async function mt5Deploy(c, s) {
    const cfg = s.arpaboxConfig;
    const terminalPath = cfg.mt5?.terminal_path;
    if (!terminalPath)
        return c.json({ error: 'MT5 terminal_path not configured in arpabox.toml or arpabox.local.toml' }, 400);
    // terminal_path already points to MQL5 dir
    const mql5Dir = terminalPath;
    const deployCfg = cfg.deploy ?? {};
    const indicatorsDst = deployCfg.mt5_indicators ?? 'Indicators/ArpaBox';
    const expertsDst = deployCfg.mt5_experts ?? 'Experts/ArpaBox';
    const mq5Src = resolve(s.workspaceRoot, 'scripts/pines/mq5');
    if (!existsSync(mq5Src))
        return c.json({ error: 'No MQ5 source files found' }, 404);
    const targets = [];
    // Recursively collect .mq5 files, preserving subfolder structure under the destination.
    const walkMq5 = (dir, dstRoot, relPath = '') => {
        if (!existsSync(dir))
            return;
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            const srcPath = resolve(dir, entry.name);
            const nextRel = relPath ? `${relPath}/${entry.name}` : entry.name;
            if (entry.isDirectory()) {
                walkMq5(srcPath, dstRoot, nextRel);
            }
            else if (entry.isFile() && entry.name.endsWith('.mq5')) {
                targets.push({ src: srcPath, dst: resolve(mql5Dir, dstRoot, nextRel) });
            }
        }
    };
    // Walk subdirs: experts/ → Experts/ArpaBox, indicators/ → Indicators/ArpaBox
    walkMq5(resolve(mq5Src, 'indicators'), indicatorsDst);
    walkMq5(resolve(mq5Src, 'experts'), expertsDst);
    // Also check root for flat .mq5 files (legacy layout)
    for (const f of readdirSync(mq5Src).filter(f => f.endsWith('.mq5'))) {
        const dest = f.includes('EA')
            ? resolve(mql5Dir, expertsDst, f)
            : resolve(mql5Dir, indicatorsDst, f);
        targets.push({ src: resolve(mq5Src, f), dst: dest });
    }
    if (!targets.length)
        return c.json({ error: 'No .mq5 files to deploy' }, 404);
    const deployed = [];
    const errors = [];
    for (const { src, dst } of targets) {
        try {
            mkdirSync(resolve(dst, '..'), { recursive: true });
            copyFileSync(src, dst);
            deployed.push({ src, dst });
        }
        catch (e) {
            errors.push(`${src}: ${e}`);
        }
    }
    const header = `Target MQL5 directory: ${mql5Dir}`;
    const lines = deployed.map(({ src, dst }) => `✓ ${relative(s.workspaceRoot, src)}  →  ${relative(mql5Dir, dst)}`);
    const stdout = [header, '', ...lines, '', `${deployed.length} file(s) deployed.`].join('\n');
    const stderr = errors.join('\n');
    return c.json({ exit_code: errors.length ? 1 : 0, stdout, stderr });
}
export default tools;

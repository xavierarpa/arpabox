/** Tools menu — Pine Tools, Deploy to MT5, Clean. */
import { existsSync, readdirSync, readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { resolve, relative, basename } from 'node:path';
import { select, checkbox, confirm } from '@inquirer/prompts';
import { resolvePath } from '../config.js';
import { error, success } from '../ui.js';
import { run } from '../spawn.js';
export async function runToolsMenu(cfg) {
    const choice = await select({
        message: 'Tool',
        choices: [
            { value: 'pine', name: '🌲 Pine Tools' },
            { value: 'deploy', name: '📦 Deploy to MT5' },
            { value: 'clean_logs', name: '🧹 Clean logs' },
            { value: 'clean_caches', name: '🧹 Clean caches' },
            { value: 'back', name: '← Back' },
        ],
    });
    if (choice === 'back')
        return;
    switch (choice) {
        case 'pine':
            await pineTools(cfg);
            break;
        case 'deploy':
            await deployMt5(cfg);
            break;
        case 'clean_logs':
            await clean('logs', cfg);
            break;
        case 'clean_caches':
            await clean('caches', cfg);
            break;
    }
}
// ── Pine Tools ──────────────────────────────────────────────────────────────
async function pineTools(cfg) {
    const tool = await select({
        message: 'What to do?',
        choices: [
            { value: 'pines2pine', name: 'pines2pine — Merge Pines' },
            { value: 'pine2mq5', name: 'pine2mq5   — Pine → MQL5' },
            { value: 'pine2ts', name: 'pine2ts    — Pine → TypeScript' },
            { value: 'back', name: '← Back' },
        ],
    });
    if (tool === 'back')
        return;
    if (tool === 'pines2pine')
        await pines2pine(cfg);
    else
        await pineConvert(tool, cfg);
}
async function pines2pine(cfg) {
    const pinesDir = resolvePath(cfg, cfg.pines_dir);
    const pineFiles = findPineFiles(pinesDir, cfg.root).filter(f => {
        // Skip top-level outputs
        const dir = resolve(f, '..');
        return dir !== pinesDir;
    });
    if (pineFiles.length === 0) {
        error(`No .pine files found in ${pinesDir}`);
        return;
    }
    const selected = await checkbox({
        message: 'Select .pine files to merge',
        choices: pineFiles.map(f => ({ value: f, name: relative(cfg.root, f), checked: true })),
    });
    if (!selected || selected.length < 2) {
        error('Need at least 2 .pine files to merge');
        return;
    }
    // Output targets: top-level .pine in pinesDir
    const outputs = readdirSync(pinesDir, { withFileTypes: true })
        .filter(d => d.isFile() && d.name.endsWith('.pine'))
        .map(d => resolve(pinesDir, d.name));
    if (outputs.length === 0) {
        error(`No .pine output targets in ${pinesDir}`);
        return;
    }
    const output = await select({
        message: 'Output .pine to overwrite',
        choices: outputs.map(f => ({ value: relative(cfg.root, f), name: relative(cfg.root, f) })),
    });
    const relFiles = selected.map(f => relative(cfg.root, f));
    try {
        const { buildManifestFromFiles, mergeEngines } = await import('@arpabox/tools/pines2pine');
        const manifest = buildManifestFromFiles(relFiles, cfg.root);
        const merged = mergeEngines(manifest, cfg.root);
        const outPath = resolve(cfg.root, output);
        writeFileSync(outPath, merged, 'utf-8');
        success(`Merged ${relFiles.length} files → ${output}`);
    }
    catch (e) {
        error(`Merge failed: ${e instanceof Error ? e.message : e}`);
    }
}
async function pineConvert(tool, cfg) {
    const pinesDir = resolvePath(cfg, cfg.pines_dir);
    const files = findPineFiles(pinesDir, cfg.root);
    if (files.length === 0) {
        error(`No .pine files found in ${pinesDir}`);
        return;
    }
    const selected = await select({
        message: 'Input .pine file',
        choices: files.map(f => ({ value: f, name: relative(cfg.root, f) })),
    });
    const pinesBase = resolve(pinesDir, '..');
    const srcName = basename(selected);
    let outDir;
    let outFile;
    if (tool === 'pine2ts') {
        outDir = resolve(pinesBase, 'ts');
        outFile = resolve(outDir, srcName.replace(/\.pine$/, '.ts'));
    }
    else {
        const dest = await select({ message: 'MQL5 destination folder', choices: [{ value: 'indicators' }, { value: 'experts' }] });
        outDir = resolve(pinesBase, 'mq5', dest);
        outFile = resolve(outDir, srcName.replace(/\.pine$/, '.mq5'));
    }
    if (!existsSync(outDir))
        mkdirSync(outDir, { recursive: true });
    try {
        const { tokenize } = await import('@arpabox/tools/pine-lib');
        const source = readFileSync(selected, 'utf-8');
        const tokens = tokenize(source);
        const { parse } = await import('@arpabox/tools/pine-lib');
        const ast = parse(tokens);
        let output;
        if (tool === 'pine2ts') {
            // pine2ts uses pine2js generator (JS output is valid TS)
            const { generate } = await import('@arpabox/tools/pine2js');
            output = generate(ast);
        }
        else {
            const { generate } = await import('@arpabox/tools/pine2mq5');
            output = generate(ast);
        }
        writeFileSync(outFile, output, 'utf-8');
        success(`${tool}: ${relative(cfg.root, selected)} → ${relative(cfg.root, outFile)}`);
    }
    catch (e) {
        error(`${tool} failed: ${e instanceof Error ? e.message : e}`);
    }
}
// ── Deploy to MT5 ───────────────────────────────────────────────────────────
async function deployMt5(cfg) {
    if (!cfg.mt5_terminal_path) {
        error('mt5.terminal_path not configured in arpabox.toml or arpabox.local.toml');
        return;
    }
    const mt5 = cfg.mt5_terminal_path;
    const src = resolvePath(cfg, 'scripts/pines/mq5');
    const copies = [
        [resolve(src, 'indicators/ArpaBox_Indicator.mq5'), resolve(mt5, cfg.deploy_mt5_indicators)],
        [resolve(src, 'experts/ArpaBox_Strategy.mq5'), resolve(mt5, cfg.deploy_mt5_experts)],
    ];
    let count = 0;
    for (const [srcFile, destDir] of copies) {
        if (!existsSync(srcFile)) {
            error(`Not found: ${srcFile}`);
            continue;
        }
        if (!existsSync(destDir))
            mkdirSync(destDir, { recursive: true });
        copyFileSync(srcFile, resolve(destDir, basename(srcFile)));
        success(`  ${basename(srcFile)} → ${destDir}`);
        count++;
    }
    if (count)
        success(`${count} file(s) deployed to MT5.`);
    else
        error('No files were deployed.');
}
// ── Clean ───────────────────────────────────────────────────────────────────
async function clean(what, cfg) {
    const targets = what === 'logs'
        ? ['etoro', 'metatrader5', 'tradingview', 'All']
        : ['etoro', 'metatrader5', 'All'];
    const target = await select({ message: `Which ${what} to clean?`, choices: targets.map(t => ({ value: t })) });
    const ok = await confirm({ message: `Are you sure you want to clean ${what} from ${target}?`, default: false });
    if (!ok)
        return;
    const script = what === 'logs' ? 'clean-logs.ts' : 'clean-caches.ts';
    await run({
        cmd: 'npx',
        args: ['tsx', resolvePath(cfg, `scripts/tools/${script}`), target],
        cwd: cfg.root,
    });
}
// ── Helpers ─────────────────────────────────────────────────────────────────
function findPineFiles(dir, _root) {
    if (!existsSync(dir))
        return [];
    const results = [];
    const walk = (d) => {
        for (const entry of readdirSync(d, { withFileTypes: true })) {
            const full = resolve(d, entry.name);
            if (entry.isDirectory())
                walk(full);
            else if (entry.name.endsWith('.pine'))
                results.push(full);
        }
    };
    walk(dir);
    return results.sort();
}
//# sourceMappingURL=tools.js.map
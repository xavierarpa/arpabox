/** Logs menu — browse backtest logs by platform. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { execSync } from 'node:child_process';
import { select } from '@inquirer/prompts';
import { PLATFORMS } from '../config.js';
import { info, error } from '../ui.js';
const IS_WIN = process.platform === 'win32';
export async function runLogsMenu(cfg) {
    // 1. Pick platform with logs
    const platformChoices = [];
    for (const name of Object.keys(PLATFORMS)) {
        const dir = resolve(cfg.root, `logs/${name}/backtest`);
        const count = countLogs(dir);
        if (count > 0)
            platformChoices.push({ value: name, name: `${name}  (${count} logs)` });
    }
    if (platformChoices.length === 0) {
        error('No backtest logs found on any platform.');
        return;
    }
    platformChoices.push({ value: '__back__', name: '← Back' });
    const platform = await select({ message: 'Which platform?', choices: platformChoices });
    if (platform === '__back__')
        return;
    // 2. Pick log
    while (true) {
        const logDir = await pickLog(cfg, platform);
        if (!logDir)
            return;
        await logActions(logDir);
    }
}
function countLogs(dir) {
    if (!existsSync(dir))
        return 0;
    return readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).length;
}
async function pickLog(cfg, platform) {
    const btDir = resolve(cfg.root, `logs/${platform}/backtest`);
    const dirs = readdirSync(btDir, { withFileTypes: true })
        .filter(d => d.isDirectory())
        .map(d => d.name)
        .sort()
        .reverse();
    const choices = dirs.map(name => ({ value: resolve(btDir, name), name: logLabel(resolve(btDir, name)) }));
    choices.push({ value: '__back__', name: '← Back' });
    const result = await select({ message: 'Choose a log:', choices });
    return result === '__back__' ? null : result;
}
function logLabel(logDir) {
    const name = basename(logDir);
    const summaryPath = resolve(logDir, 'summary.json');
    if (!existsSync(summaryPath))
        return name;
    try {
        const data = JSON.parse(readFileSync(summaryPath, 'utf-8'));
        const m = data.metrics ?? {};
        const parts = [name];
        if (m.total_trades != null)
            parts.push(`${m.total_trades}t`);
        if (m.net_pnl != null)
            parts.push(`${m.net_pnl >= 0 ? '+' : ''}${Math.round(m.net_pnl)}`);
        if (m.win_rate != null)
            parts.push(`WR ${Math.round(m.win_rate * 100)}%`);
        return parts.join('  ');
    }
    catch {
        return name;
    }
}
async function logActions(logDir) {
    const action = await select({
        message: `Log: ${basename(logDir)}`,
        choices: [
            { value: 'folder', name: '📂 Open folder' },
            { value: 'back', name: '← Back' },
        ],
    });
    if (action === 'folder') {
        info(`Opening ${basename(logDir)}...`);
        if (IS_WIN)
            execSync(`explorer "${logDir}"`, { stdio: 'ignore' });
        else
            execSync(`open "${logDir}"`, { stdio: 'ignore' });
    }
}
//# sourceMappingURL=logs.js.map
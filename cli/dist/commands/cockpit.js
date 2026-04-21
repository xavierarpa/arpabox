/** Cockpit — launch backend + open frontend. */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync, execSync, spawn } from 'node:child_process';
import { select } from '@inquirer/prompts';
import { info, error, success } from '../ui.js';
const IS_WIN = process.platform === 'win32';
const TERMINAL_STATE_DIR = resolve(tmpdir(), 'arpabox-cli-cockpit');
const BACKEND_TERMINAL_TITLE = 'ArpaBox Backend';
const FRONTEND_TERMINAL_TITLE = 'ArpaBox Frontend';
const BACKEND_TERMINAL_COMMAND = 'node dist/index.js';
const FRONTEND_TERMINAL_COMMAND = 'npx ng serve --open';
/** Ask the backend to gracefully shut down MT5 portables before we force-kill it. */
async function gracefulBackendShutdown(port) {
    try {
        await fetch(`http://localhost:${port}/api/mt5/shutdown-portables`, {
            method: 'POST',
            signal: AbortSignal.timeout(8_000),
        });
    }
    catch { /* backend not running or already dead — ignore */ }
}
function killPort(port) {
    try {
        if (IS_WIN) {
            const out = execSync(`netstat -ano -p TCP | findstr LISTENING | findstr :${port}`, { encoding: 'utf-8', stdio: ['pipe', 'pipe', 'pipe'] });
            const pids = new Set();
            for (const line of out.split('\n')) {
                const parts = line.trim().split(/\s+/);
                const pid = parts[parts.length - 1];
                if (pid && /^\d+$/.test(pid) && pid !== '0')
                    pids.add(pid);
            }
            for (const pid of pids) {
                try {
                    execSync(`taskkill /PID ${pid} /F`, { stdio: 'ignore' });
                }
                catch { /* ignore */ }
            }
        }
        else {
            execSync(`lsof -ti:${port} | xargs kill -9 2>/dev/null`, { stdio: 'ignore' });
        }
    }
    catch { /* port not in use — fine */ }
}
function getTerminalPidFile(root, terminal) {
    const workspaceId = createHash('sha1').update(root).digest('hex').slice(0, 12);
    return resolve(TERMINAL_STATE_DIR, `${workspaceId}-${terminal}.pid`);
}
function saveTerminalPid(root, terminal, pid) {
    mkdirSync(TERMINAL_STATE_DIR, { recursive: true });
    writeFileSync(getTerminalPidFile(root, terminal), String(pid), 'utf-8');
}
function readTerminalPid(root, terminal) {
    const pidFile = getTerminalPidFile(root, terminal);
    if (!existsSync(pidFile))
        return null;
    const rawPid = readFileSync(pidFile, 'utf-8').trim();
    return /^\d+$/.test(rawPid) ? Number(rawPid) : null;
}
function clearTerminalPid(root, terminal) {
    rmSync(getTerminalPidFile(root, terminal), { force: true });
}
function escapePowerShell(value) {
    return value.replace(/'/g, "''");
}
function killTerminalWindowByCommand(commandSnippet) {
    if (!IS_WIN)
        return;
    try {
        execFileSync('powershell.exe', [
            '-NoProfile',
            '-Command',
            `Get-CimInstance Win32_Process -Filter "Name = 'cmd.exe'" | Where-Object { $_.CommandLine -like '*${escapePowerShell(commandSnippet)}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`,
        ], {
            stdio: ['ignore', 'ignore', 'ignore'],
        });
    }
    catch { /* window not running — fine */ }
}
function killManagedTerminal(root, terminal, commandSnippet) {
    if (!IS_WIN)
        return;
    const pid = readTerminalPid(root, terminal);
    if (pid !== null) {
        try {
            execSync(`taskkill /PID ${pid} /T /F`, { stdio: 'ignore' });
        }
        catch { /* stale pid — ignore */ }
    }
    clearTerminalPid(root, terminal);
    killTerminalWindowByCommand(commandSnippet);
}
/**
 * Spawn a command in a new, titled terminal window.
 * On Windows uses `cmd /k` so the window stays open on crash.
 */
function spawnInTerminal(root, terminal, title, cmd, cwd) {
    if (IS_WIN) {
        const pid = Number(execFileSync('powershell.exe', [
            '-NoProfile',
            '-Command',
            `$process = Start-Process -FilePath 'cmd.exe' -ArgumentList @('/k', '"title ${title} && ${cmd}"') -WorkingDirectory '${escapePowerShell(cwd)}' -PassThru; Write-Output $process.Id`,
        ], {
            encoding: 'utf-8',
            stdio: ['ignore', 'pipe', 'pipe'],
        }).trim());
        if (Number.isFinite(pid) && pid > 0) {
            saveTerminalPid(root, terminal, pid);
            return;
        }
        throw new Error(`Failed to capture PID for ${title}`);
    }
    else {
        spawn(cmd, [], {
            cwd,
            shell: true,
            detached: true,
            stdio: 'ignore',
        }).unref();
    }
}
export async function runCockpit(cfg) {
    const action = await select({
        message: 'Cockpit',
        choices: [
            { value: 'both', name: 'Start backend + open frontend' },
            { value: 'backend', name: 'Start backend only' },
            { value: 'frontend', name: 'Open frontend (dev server)' },
            { value: 'kill', name: '☠ Kill servers (ports 4200 + 8000)' },
            { value: 'back', name: '← Back' },
        ],
    });
    if (action === 'back')
        return;
    if (action === 'kill') {
        await gracefulBackendShutdown(8000);
        killManagedTerminal(cfg.root, 'frontend', FRONTEND_TERMINAL_COMMAND);
        killManagedTerminal(cfg.root, 'backend', BACKEND_TERMINAL_COMMAND);
        killPort(4200);
        killPort(8000);
        success('Killed Cockpit frontend/backend processes and terminal windows');
        return;
    }
    if (action === 'both' || action === 'backend') {
        await startBackend(cfg);
    }
    if (action === 'both' || action === 'frontend') {
        await startFrontend(cfg);
    }
}
async function startBackend(cfg) {
    const backendDir = resolve(cfg.root, 'cockpit/backend');
    if (!existsSync(backendDir)) {
        error(`Backend directory not found: ${backendDir}`);
        return;
    }
    const distJs = resolve(backendDir, 'dist/index.js');
    if (!existsSync(distJs)) {
        error("Backend not built — run 'npm run build' in cockpit/backend first");
        return;
    }
    await gracefulBackendShutdown(8000);
    killManagedTerminal(cfg.root, 'backend', BACKEND_TERMINAL_COMMAND);
    killPort(8000);
    info('Starting backend at http://localhost:8000 ...');
    spawnInTerminal(cfg.root, 'backend', BACKEND_TERMINAL_TITLE, 'node dist/index.js', backendDir);
    success('Backend process started');
}
async function startFrontend(cfg) {
    const frontendDir = resolve(cfg.root, 'cockpit/frontend');
    if (!existsSync(frontendDir)) {
        error(`Frontend directory not found: ${frontendDir}`);
        return;
    }
    killManagedTerminal(cfg.root, 'frontend', FRONTEND_TERMINAL_COMMAND);
    killPort(4200);
    info('Starting frontend at http://localhost:4200 ...');
    spawnInTerminal(cfg.root, 'frontend', FRONTEND_TERMINAL_TITLE, 'npx ng serve --open', frontendDir);
    success('Frontend process started');
}
//# sourceMappingURL=cockpit.js.map
/** Cockpit — launch backend + open frontend. */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { execSync, spawn } from 'node:child_process';
import { select } from '@inquirer/prompts';
import { info, error, success } from '../ui.js';
const IS_WIN = process.platform === 'win32';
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
/**
 * Spawn a command in a new, titled terminal window.
 * On Windows uses `cmd /k` so the window stays open on crash.
 */
function spawnInTerminal(title, cmd, cwd) {
    if (IS_WIN) {
        spawn('cmd', ['/c', `start "${title}" /D "${cwd}" cmd /k ${cmd}`], {
            shell: true,
            detached: true,
            stdio: 'ignore',
        }).unref();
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
        killPort(4200);
        killPort(8000);
        success('Killed processes on ports 4200 and 8000');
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
    killPort(8000);
    info('Starting backend at http://localhost:8000 ...');
    spawnInTerminal('ArpaBox Backend', 'node dist/index.js', backendDir);
    success('Backend process started');
}
async function startFrontend(cfg) {
    const frontendDir = resolve(cfg.root, 'cockpit/frontend');
    if (!existsSync(frontendDir)) {
        error(`Frontend directory not found: ${frontendDir}`);
        return;
    }
    killPort(4200);
    info('Starting frontend at http://localhost:4200 ...');
    spawnInTerminal('ArpaBox Frontend', 'npx ng serve --open', frontendDir);
    success('Frontend process started');
}
//# sourceMappingURL=cockpit.js.map
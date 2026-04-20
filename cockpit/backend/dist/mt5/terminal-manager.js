// MT5 Terminal Manager — Provision, launch, monitor, and teardown MT5 instances
//
// Each MT5 account gets its own portable terminal instance with the Bridge EA.
// The EA embeds an HTTP server, so no Python bridge is needed per-account.
import { spawn, execFileSync } from 'node:child_process';
import { cp, mkdir, access, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { generateIniFile, generateSetFile } from './terminal-config.js';
import { checkHealth } from './terminal-health.js';
const BASE_PORT = 8890;
const TIMER_MS = 50;
const HEALTH_INTERVAL_MS = 30_000;
const MT5_INSTALL_DIR = String.raw `C:\Program Files\MetaTrader 5`;
const EA_SOURCE_DIR = join(import.meta.dirname ?? '.', '..', '..', '..', '..', 'scripts', 'platforms', 'metatrader5', 'bridge', 'mql5');
export class TerminalManager {
    instances = new Map();
    processes = new Map();
    healthTimer = null;
    portablesRoot;
    constructor(portablesRoot) {
        this.portablesRoot = portablesRoot;
    }
    // --- Public API ---
    /**
     * Register an externally-running EA instance (manual mode).
     * No portable dir, no process — just records the port/auth so bridgeCall works.
     */
    registerManual(account, port, authToken) {
        if (this.instances.has(account.id)) {
            const existing = this.instances.get(account.id);
            // Update port/auth if changed
            existing.port = port;
            existing.authToken = authToken;
            return existing;
        }
        const instance = {
            account,
            port,
            authToken,
            pid: null,
            portableDir: '',
            status: 'stopped', // will become 'running' after first health check
            lastHealthCheck: null,
            manual: true,
        };
        this.instances.set(account.id, instance);
        return instance;
    }
    async provision(account) {
        const existing = this.instances.get(account.id);
        // If already fully provisioned (has portableDir), return as-is
        if (existing && existing.portableDir) {
            return existing;
        }
        // If a manual/stub instance exists without portableDir, remove it first
        if (existing) {
            this.instances.delete(account.id);
        }
        const port = BASE_PORT + this.instances.size;
        const authToken = randomBytes(16).toString('hex');
        const portableDir = join(this.portablesRoot, `mt5_${account.id}`);
        const instance = {
            account,
            port,
            authToken,
            pid: null,
            portableDir,
            status: 'provisioning',
            lastHealthCheck: null,
        };
        this.instances.set(account.id, instance);
        try {
            await this.setupPortableDir(instance);
            await this.deployEA(instance);
            await this.compileEA(instance);
            await generateIniFile(account, portableDir);
            await generateSetFile(port, authToken, TIMER_MS, portableDir);
            instance.status = 'stopped';
        }
        catch (err) {
            instance.status = 'error';
            throw err;
        }
        return instance;
    }
    async launch(accountId) {
        const instance = this.requireInstance(accountId);
        if (instance.status === 'running')
            return;
        instance.status = 'starting';
        // Use the terminal64.exe inside the portable dir — /portable makes MT5
        // look for data relative to the executable location, not cwd.
        const terminalExe = join(instance.portableDir, 'terminal64.exe');
        const iniPath = join(instance.portableDir, 'config', 'bridge.ini');
        const proc = spawn(terminalExe, ['/portable', `/config:${iniPath}`], {
            cwd: instance.portableDir,
            detached: true,
            stdio: 'ignore',
            windowsVerbatimArguments: true,
        });
        proc.unref();
        instance.pid = proc.pid ?? null;
        this.processes.set(accountId, proc);
        proc.on('exit', (code) => {
            console.log(`[TerminalManager] Terminal ${accountId} launcher exited (code=${code})`);
            // terminal64.exe is a GUI launcher — it exits immediately while the real
            // MT5 window keeps running. Only mark as stopped if the EA isn't healthy.
            instance.pid = null;
            this.processes.delete(accountId);
            if (instance.status !== 'running') {
                instance.status = 'stopped';
            }
        });
        // Wait for EA to come online — first launch may take longer (broker handshake, history download)
        const ready = await this.waitForHealth(instance, 60_000);
        instance.status = ready ? 'running' : 'unhealthy';
    }
    async stop(accountId) {
        const instance = this.instances.get(accountId);
        // Don't kill manual instances — we don't own the process
        if (instance?.manual)
            return;
        const proc = this.processes.get(accountId);
        if (proc && proc.pid) {
            proc.kill();
        }
        if (instance) {
            instance.status = 'stopped';
            instance.pid = null;
        }
        this.processes.delete(accountId);
    }
    getInstance(accountId) {
        return this.instances.get(accountId);
    }
    getUrl(accountId) {
        const inst = this.requireInstance(accountId);
        return `http://127.0.0.1:${inst.port}`;
    }
    getAllInstances() {
        return Array.from(this.instances.values());
    }
    startHealthMonitor() {
        if (this.healthTimer)
            return;
        this.healthTimer = setInterval(() => this.checkAllHealth(), HEALTH_INTERVAL_MS);
    }
    stopHealthMonitor() {
        if (this.healthTimer) {
            clearInterval(this.healthTimer);
            this.healthTimer = null;
        }
    }
    async shutdown() {
        this.stopHealthMonitor();
        for (const id of this.instances.keys()) {
            await this.stop(id);
        }
    }
    // --- Internal ---
    requireInstance(accountId) {
        const inst = this.instances.get(accountId);
        if (!inst)
            throw new Error(`No terminal instance for account ${accountId}`);
        return inst;
    }
    async setupPortableDir(instance) {
        const dir = instance.portableDir;
        await mkdir(dir, { recursive: true });
        // Check if terminal files already exist
        try {
            await access(join(dir, 'terminal64.exe'));
            return; // Already provisioned
        }
        catch { /* not yet copied */ }
        // Copy essential terminal files
        const essentialFiles = ['terminal64.exe', 'metaeditor64.exe', 'metatester64.exe'];
        for (const file of essentialFiles) {
            try {
                await cp(join(MT5_INSTALL_DIR, file), join(dir, file));
            }
            catch {
                // metaeditor/metatester may not be needed at runtime
                if (file === 'terminal64.exe')
                    throw new Error(`Cannot copy ${file} from MT5 install`);
            }
        }
        // Copy DLLs and other supporting directories
        for (const sub of ['config', 'MQL5']) {
            await mkdir(join(dir, sub), { recursive: true });
        }
        // Enable AutoTrading + DLL imports globally — without these, EAs load but OnInit() never executes
        const terminalIni = join(dir, 'config', 'terminal.ini');
        await writeFile(terminalIni, '[Options]\nExpertsEnable=1\n', 'utf-8');
        const commonIni = join(dir, 'config', 'common.ini');
        try {
            await access(commonIni);
            // Already exists (second run) — don't overwrite
        }
        catch {
            await writeFile(commonIni, [
                '[Common]',
                '[Experts]',
                'AllowDllImport=1',
                'Enabled=1',
                '',
            ].join('\n'), 'utf-8');
        }
    }
    async deployEA(instance) {
        const targetMql5 = join(instance.portableDir, 'MQL5');
        // Copy EA source
        const eaTarget = join(targetMql5, 'Experts', 'ArpaBox');
        await mkdir(eaTarget, { recursive: true });
        await cp(join(EA_SOURCE_DIR, 'ArpaBox_Bridge.mq5'), join(eaTarget, 'ArpaBox_Bridge.mq5'));
        // Copy include files
        const includeTarget = join(targetMql5, 'Include', 'ArpaBox');
        await mkdir(includeTarget, { recursive: true });
        const includeSource = join(EA_SOURCE_DIR, 'include', 'ArpaBox');
        const files = await readdir(includeSource);
        for (const file of files) {
            if (file.endsWith('.mqh')) {
                await cp(join(includeSource, file), join(includeTarget, file));
            }
        }
        // Copy standard library from MT5 data folder (Trade/, etc.)
        // The install dir doesn't contain MQL5/ — it lives in AppData.
        const portableInclude = join(targetMql5, 'Include');
        const stdInclude = await this.findMt5DataInclude();
        if (stdInclude) {
            for (const stdDir of ['Trade', 'Object.mqh', 'StdLibErr.mqh']) {
                try {
                    await cp(join(stdInclude, stdDir), join(portableInclude, stdDir), { recursive: true });
                }
                catch { /* skip if missing */ }
            }
        }
    }
    async compileEA(instance) {
        const eaPath = join(instance.portableDir, 'MQL5', 'Experts', 'ArpaBox', 'ArpaBox_Bridge.mq5');
        const includePath = join(instance.portableDir, 'MQL5');
        const metaeditor = join(MT5_INSTALL_DIR, 'MetaEditor64.exe');
        // MetaEditor is a GUI process — Node's spawn/execFile return immediately.
        // Use PowerShell's Start-Process -Wait to truly block until it finishes.
        const psArgs = `/compile:"${eaPath}" /include:"${includePath}" /log`;
        try {
            execFileSync('powershell.exe', [
                '-NoProfile', '-Command',
                `Start-Process -FilePath '${metaeditor}' -ArgumentList '${psArgs}' -Wait -NoNewWindow`,
            ], { timeout: 60_000, stdio: 'ignore' });
        }
        catch (err) {
            throw new Error(`MetaEditor process error: ${err.message}`);
        }
        const ex5 = eaPath.replace('.mq5', '.ex5');
        try {
            await access(ex5);
        }
        catch {
            throw new Error(`EA compilation failed — no .ex5 produced. Check ${eaPath.replace('.mq5', '.log')}`);
        }
    }
    /** Find the MQL5/Include folder in the MT5 data directory (%APPDATA%/MetaQuotes/Terminal/<hash>/). */
    async findMt5DataInclude() {
        const terminalRoot = join(homedir(), 'AppData', 'Roaming', 'MetaQuotes', 'Terminal');
        try {
            const entries = await readdir(terminalRoot, { withFileTypes: true });
            for (const entry of entries) {
                if (!entry.isDirectory() || entry.name === 'Common' || entry.name === 'Community' || entry.name === 'Help')
                    continue;
                const candidate = join(terminalRoot, entry.name, 'MQL5', 'Include');
                try {
                    await access(join(candidate, 'Trade'));
                    return candidate;
                }
                catch { /* not this one */ }
            }
        }
        catch { /* no terminal folder */ }
        return null;
    }
    async waitForHealth(instance, timeoutMs) {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
            const health = await checkHealth(instance);
            if (health?.ok) {
                instance.lastHealthCheck = Date.now();
                return true;
            }
            await new Promise((r) => setTimeout(r, 2000));
        }
        return false;
    }
    async checkAllHealth() {
        for (const instance of this.instances.values()) {
            if (instance.status !== 'running' && instance.status !== 'unhealthy')
                continue;
            const health = await checkHealth(instance);
            const prev = instance.status;
            instance.status = health?.ok ? 'running' : 'unhealthy';
            instance.lastHealthCheck = Date.now();
            if (prev !== instance.status) {
                console.log(`[TerminalManager] ${instance.account.id}: ${prev} → ${instance.status}`);
            }
        }
    }
}

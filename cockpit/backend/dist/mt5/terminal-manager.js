// MT5 Terminal Manager — Provision, launch, monitor, and teardown MT5 instances
//
// Each MT5 account gets its own portable terminal instance with the Bridge EA.
// The EA embeds an HTTP server, so no Python bridge is needed per-account.
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { cp, mkdir, access, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { rmSync } from 'node:fs';
const execFileAsync = promisify(execFile);
import { join } from 'node:path';
import { homedir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { generateIniFile, generateSetFile } from './terminal-config.js';
import { checkHealth } from './terminal-health.js';
const BASE_PORT = 8890;
const TIMER_MS = 50;
const HEALTH_INTERVAL_MS = 5_000;
const MT5_INSTALL_DIR = String.raw `C:\Program Files\MetaTrader 5`;
const EA_SOURCE_DIR = join(import.meta.dirname ?? '.', '..', '..', '..', '..', 'scripts', 'platforms', 'metatrader5', 'bridge', 'mql5');
const PROVISION_MARKER = '.arpabox-portable-ready';
function ensureIniKey(content, section, key, value) {
    const sectionRegex = new RegExp(`(^|\\n)\\[${section}\\]\\n([\\s\\S]*?)(?=\\n\\[|$)`, 'm');
    const match = content.match(sectionRegex);
    if (!match) {
        const suffix = content && !content.endsWith('\n') ? '\n' : '';
        return `${content}${suffix}[${section}]\n${key}=${value}\n`;
    }
    const block = match[0];
    const keyRegex = new RegExp(`^${key}=.*$`, 'm');
    const updatedBlock = keyRegex.test(block)
        ? block.replace(keyRegex, `${key}=${value}`)
        : `${block}${block.endsWith('\n') ? '' : '\n'}${key}=${value}\n`;
    return content.replace(block, updatedBlock);
}
export class TerminalManager {
    instances = new Map();
    processes = new Map();
    healthTimer = null;
    portablesRoot;
    constructor(portablesRoot) {
        this.portablesRoot = portablesRoot;
    }
    getPortableDir(accountId) {
        return join(this.portablesRoot, `mt5_${accountId}`);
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
        // If already fully provisioned (has portableDir), refresh credentials and
        // regenerate ini/set files so the latest password/server propagate to MT5.
        if (existing && existing.portableDir) {
            existing.account = account;
            try {
                await generateIniFile(account, existing.portableDir);
                await generateSetFile(existing.port, existing.authToken, TIMER_MS, existing.portableDir);
            }
            catch (err) {
                console.warn(`[TerminalManager] Failed to refresh config for ${account.id}:`, err);
            }
            return existing;
        }
        // If a manual/stub instance exists without portableDir, remove it first
        if (existing) {
            this.instances.delete(account.id);
        }
        const port = this.allocatePort();
        const authToken = randomBytes(16).toString('hex');
        const portableDir = this.getPortableDir(account.id);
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
        // Always regenerate ini/set with the current account credentials, so password
        // updates and template changes (e.g. [Login] block) propagate even when the
        // portable was provisioned in a previous cockpit run.
        // Manual instances (externally-running EAs) don't carry full credentials and
        // aren't owned by us, so skip regeneration for them.
        if (!instance.manual && 'password' in instance.account && instance.portableDir) {
            try {
                await generateIniFile(instance.account, instance.portableDir);
                await generateSetFile(instance.port, instance.authToken, TIMER_MS, instance.portableDir);
            }
            catch (err) {
                console.warn(`[TerminalManager] Failed to regenerate config for ${accountId}:`, err);
            }
        }
        // If the managed portable is already open, MT5 ignores the new /config startup
        // request and keeps the old EA inputs. Force a restart so the latest bridge.set
        // values (port and auth token) actually take effect.
        await this.killPortableProcess(instance.portableDir);
        // Strip cached login state so the [Login] block in bridge.ini is honored.
        // Without this MT5 prefers the cached `accounts.dat` and pops the Login dialog.
        this.stripLoginCache(instance.portableDir);
        // Use the terminal64.exe inside the portable dir — /portable makes MT5
        // look for data relative to the executable location, not cwd.
        const terminalExe = join(instance.portableDir, 'terminal64.exe');
        const iniPath = join(instance.portableDir, 'config', 'bridge.ini');
        const proc = spawn(terminalExe, ['/portable', `/config:${iniPath}`], {
            cwd: instance.portableDir,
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
        // Wait for EA to come online. 20s is plenty for an already-provisioned
        // portable; longer waits during boot just block other accounts.
        const ready = await this.waitForHealth(instance, 20_000);
        instance.status = ready ? 'running' : 'unhealthy';
    }
    async stop(accountId) {
        const instance = this.instances.get(accountId);
        // Only skip truly external manual instances. Auto-registered managed
        // portables carry a portableDir and should still be stopped.
        if (instance?.manual && !instance.portableDir)
            return;
        if (instance?.portableDir) {
            await this.killPortableProcess(instance.portableDir);
        }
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
    async remove(accountId, options) {
        const instance = this.instances.get(accountId);
        if (!instance)
            return;
        await this.stop(accountId);
        this.instances.delete(accountId);
        this.processes.delete(accountId);
        if (options?.deletePortable && instance.portableDir) {
            await rm(instance.portableDir, { recursive: true, force: true });
        }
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
    async killPortableProcess(portableDir) {
        const terminalExe = join(portableDir, 'terminal64.exe');
        try {
            await execFileAsync('powershell.exe', [
                '-NoProfile',
                '-Command',
                [
                    `$targetExe = ${JSON.stringify(terminalExe)}`,
                    `Get-CimInstance Win32_Process -Filter "Name = 'terminal64.exe'" |`,
                    'Where-Object { $_.ExecutablePath -eq $targetExe } |',
                    'ForEach-Object { Stop-Process -Id $_.ProcessId -Force }',
                ].join(' '),
            ], { timeout: 15_000 });
        }
        catch {
            // Ignore process lookup failures and continue.
        }
    }
    /**
     * Remove cached login state so MT5 honors the [Login] block in bridge.ini.
     * Without this, MT5 prefers `accounts.dat` and pops the Login dialog
     * instead of logging in silently with our provisioned credentials.
     */
    stripLoginCache(portableDir) {
        const targets = [
            join(portableDir, 'config', 'accounts.dat'),
            join(portableDir, 'bases'),
        ];
        for (const target of targets) {
            try {
                rmSync(target, { recursive: true, force: true });
            }
            catch {
                // Best-effort: ignore missing files or locked handles.
            }
        }
    }
    allocatePort() {
        const usedPorts = new Set(Array.from(this.instances.values(), (instance) => instance.port));
        let port = BASE_PORT;
        while (usedPorts.has(port)) {
            port += 1;
        }
        return port;
    }
    async setupPortableDir(instance) {
        const dir = instance.portableDir;
        await mkdir(dir, { recursive: true });
        // Legacy portables built from a minimal directory skeleton never initialize
        // proper chart windows, so only trust directories we provisioned with the
        // cloned-data strategy.
        let alreadyProvisioned = false;
        try {
            await access(join(dir, PROVISION_MARKER));
            alreadyProvisioned = true;
        }
        catch { /* not yet copied */ }
        if (alreadyProvisioned) {
            return;
        }
        await rm(dir, { recursive: true, force: true });
        await mkdir(dir, { recursive: true });
        const dataDir = await this.findMt5DataDir();
        if (!dataDir) {
            throw new Error('No MT5 data directory found under %APPDATA%/MetaQuotes/Terminal');
        }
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
        // Minimal hand-built portable dirs never initialize real chart windows in MT5.
        // Clone a known-good data dir so Profiles/config/temp are in a state MT5 accepts.
        for (const sub of ['bases', 'config', 'MQL5', 'temp', 'Tester']) {
            try {
                await cp(join(dataDir, sub), join(dir, sub), { recursive: true, force: true });
            }
            catch {
                if (sub === 'config' || sub === 'MQL5') {
                    throw new Error(`Cannot clone MT5 data subdirectory: ${sub}`);
                }
            }
        }
        await mkdir(join(dir, 'config'), { recursive: true });
        await mkdir(join(dir, 'MQL5'), { recursive: true });
        // Keep the cloned terminal state but force the flags required by the bridge.
        const terminalIni = join(dir, 'config', 'terminal.ini');
        let terminalContent = '';
        try {
            terminalContent = await readFile(terminalIni, 'utf-8');
        }
        catch { /* create below */ }
        terminalContent = ensureIniKey(terminalContent, 'Options', 'ExpertsEnable', '1');
        await writeFile(terminalIni, terminalContent, 'utf-8');
        const commonIni = join(dir, 'config', 'common.ini');
        let commonContent = '';
        try {
            commonContent = await readFile(commonIni, 'utf-8');
        }
        catch { /* create below */ }
        commonContent = ensureIniKey(commonContent, 'Experts', 'AllowDllImport', '1');
        commonContent = ensureIniKey(commonContent, 'Experts', 'Enabled', '1');
        commonContent = ensureIniKey(commonContent, 'Experts', 'Account', '1');
        commonContent = ensureIniKey(commonContent, 'Experts', 'Profile', '1');
        commonContent = ensureIniKey(commonContent, 'Experts', 'Chart', '0');
        await writeFile(commonIni, commonContent, 'utf-8');
        await writeFile(join(dir, PROVISION_MARKER), 'ok\n', 'utf-8');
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
        const ex5 = eaPath.replace('.mq5', '.ex5');
        // Skip recompile when the .ex5 is already up to date with the .mq5 source.
        // MetaEditor compilation is slow (>30s on cold start), so this is a major
        // startup speedup for already-provisioned terminals.
        try {
            const [ex5Stat, mq5Stat] = await Promise.all([stat(ex5), stat(eaPath)]);
            if (ex5Stat.mtimeMs >= mq5Stat.mtimeMs) {
                return;
            }
        }
        catch {
            // .ex5 missing or unreadable — fall through and compile.
        }
        // MetaEditor is a GUI process — Node's spawn/execFile return immediately.
        // Use PowerShell's Start-Process -Wait to truly block until it finishes.
        // Use the async variant so the Node event loop keeps serving HTTP while compiling.
        const psArgs = `/compile:"${eaPath}" /include:"${includePath}" /log`;
        try {
            await execFileAsync('powershell.exe', [
                '-NoProfile', '-Command',
                `Start-Process -FilePath '${metaeditor}' -ArgumentList '${psArgs}' -Wait -NoNewWindow`,
            ], { timeout: 120_000 });
        }
        catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            throw new Error(`MetaEditor process error: ${msg}`);
        }
        try {
            await access(ex5);
        }
        catch {
            throw new Error(`EA compilation failed — no .ex5 produced. Check ${eaPath.replace('.mq5', '.log')}`);
        }
    }
    /** Find the MT5 data directory under %APPDATA%/MetaQuotes/Terminal/<hash>/. */
    async findMt5DataDir() {
        const terminalRoot = join(homedir(), 'AppData', 'Roaming', 'MetaQuotes', 'Terminal');
        try {
            const entries = await readdir(terminalRoot, { withFileTypes: true });
            const candidates = [];
            for (const entry of entries) {
                if (!entry.isDirectory() || entry.name === 'Common' || entry.name === 'Community' || entry.name === 'Help') {
                    continue;
                }
                const dir = join(terminalRoot, entry.name);
                const commonIni = join(dir, 'config', 'common.ini');
                const chartsDir = join(dir, 'MQL5', 'Profiles', 'Charts');
                try {
                    await access(commonIni);
                    await access(chartsDir);
                    const { mtimeMs } = await stat(commonIni);
                    candidates.push({ dir, mtimeMs });
                }
                catch {
                    // Not a usable MT5 data dir.
                }
            }
            candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
            return candidates[0]?.dir ?? null;
        }
        catch {
            return null;
        }
    }
    async findMt5DataInclude() {
        const dataDir = await this.findMt5DataDir();
        if (!dataDir)
            return null;
        const candidate = join(dataDir, 'MQL5', 'Include');
        try {
            await access(join(candidate, 'Trade'));
            return candidate;
        }
        catch { /* missing include tree */ }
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
            const shouldProbe = instance.status === 'running'
                || instance.status === 'unhealthy'
                || (instance.status === 'stopped' && instance.lastHealthCheck === null);
            if (!shouldProbe)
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

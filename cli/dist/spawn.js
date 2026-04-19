/** Spawn helper — runs command in a visible child process. */
import { spawn } from 'node:child_process';
import { info, error as errMsg } from './ui.js';
/** Run a command attached to the current stdio. Returns exit code. */
export async function run(opts) {
    const { cmd, args = [], cwd } = opts;
    info(`Running: ${cmd} ${args.join(' ')}`);
    const spawnOpts = {
        cwd,
        stdio: 'inherit',
        shell: true,
    };
    if (opts.detached) {
        spawnOpts.detached = true;
        spawnOpts.stdio = 'ignore';
        const child = spawn(cmd, args, spawnOpts);
        child.unref();
        return 0;
    }
    return new Promise((resolve) => {
        const child = spawn(cmd, args, spawnOpts);
        child.on('close', (code) => resolve(code ?? 1));
        child.on('error', (err) => {
            errMsg(`Failed to start: ${err.message}`);
            resolve(1);
        });
    });
}
//# sourceMappingURL=spawn.js.map
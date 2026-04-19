/** Spawn helper — runs command in a visible child process. */

import { spawn, type SpawnOptions } from 'node:child_process';
import { info, error as errMsg } from './ui.js';

export interface SpawnOpts {
  cmd: string;
  args?: string[];
  cwd?: string;
  /** If true, detach and don't wait */
  detached?: boolean;
}

/** Run a command attached to the current stdio. Returns exit code. */
export async function run(opts: SpawnOpts): Promise<number> {
  const { cmd, args = [], cwd } = opts;
  info(`Running: ${cmd} ${args.join(' ')}`);

  const spawnOpts: SpawnOptions = {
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

  return new Promise<number>((resolve) => {
    const child = spawn(cmd, args, spawnOpts);
    child.on('close', (code) => resolve(code ?? 1));
    child.on('error', (err) => {
      errMsg(`Failed to start: ${err.message}`);
      resolve(1);
    });
  });
}

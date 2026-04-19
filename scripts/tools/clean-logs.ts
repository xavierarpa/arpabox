/** Clean backtest log directories. */

import { readdirSync, rmSync, existsSync, statSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LOGS = resolve(__dirname, '..', '..', 'logs');

const TARGETS: Record<string, string> = {
  etoro: resolve(LOGS, 'etoro', 'backtest'),
  tradingview: resolve(LOGS, 'tradingview', 'backtest'),
  metatrader5: resolve(LOGS, 'metatrader5', 'backtest'),
  simulator: resolve(LOGS, 'simulator', 'backtest'),
};

function clean(name: string, dir: string): void {
  let count = 0;
  if (existsSync(dir)) {
    for (const entry of readdirSync(dir)) {
      const full = resolve(dir, entry);
      if (statSync(full).isDirectory()) {
        rmSync(full, { recursive: true, force: true });
        count++;
      }
    }
  }
  console.log(`  ${name}: ${count} folders deleted`);
}

const target = process.argv[2] ?? 'All';

console.log(`Cleaning logs: ${target}\n`);
if (target === 'All') {
  for (const [name, path] of Object.entries(TARGETS)) clean(name, path);
} else if (target in TARGETS) {
  clean(target, TARGETS[target]);
} else {
  console.log(`Unknown target: ${target}`);
}
console.log('\nDone.');

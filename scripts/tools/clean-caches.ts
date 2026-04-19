/** Clean cached candle data. */

import { readdirSync, unlinkSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const LOGS = resolve(__dirname, '..', '..', 'logs');

const TARGETS: Record<string, string> = {
  etoro: resolve(LOGS, 'etoro', 'cache', 'candles'),
  metatrader5: resolve(LOGS, 'metatrader5', 'cache', 'candles'),
};

function clean(name: string, dir: string): void {
  let count = 0;
  if (existsSync(dir)) {
    for (const f of readdirSync(dir)) {
      if (f.endsWith('.json')) {
        unlinkSync(resolve(dir, f));
        count++;
      }
    }
  }
  console.log(`  ${name}: ${count} files deleted`);
}

const target = process.argv[2] ?? 'All';

console.log(`Cleaning cache: ${target}\n`);
if (target === 'All') {
  for (const [name, path] of Object.entries(TARGETS)) clean(name, path);
} else if (target in TARGETS) {
  clean(target, TARGETS[target]);
} else {
  console.log(`Unknown target: ${target}`);
}
console.log('\nDone.');

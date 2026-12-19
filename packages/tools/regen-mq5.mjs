// Regenerate ArpaBox_Strategy.mq5 + ArpaBox_Indicator.mq5 from Pine sources.
import { readFileSync, writeFileSync } from 'node:fs';
import { tokenize, parse } from './dist/pine-lib/index.js';
import { generate } from './dist/pine2mq5/index.js';

const REPO = 'C:/Users/Xavier Arpa/dev/arpabox';
const targets = [
  {
    pine: `${REPO}/scripts/pines/pine/ArpaBox_Strategy.pine`,
    mq5:  `${REPO}/scripts/pines/mq5/experts/ArpaBox_Strategy.mq5`,
  },
  {
    pine: `${REPO}/scripts/pines/pine/ArpaBox_Indicator.pine`,
    mq5:  `${REPO}/scripts/pines/mq5/indicators/ArpaBox_Indicator.mq5`,
  },
];

for (const t of targets) {
  const src = readFileSync(t.pine, 'utf8');
  const tokens = tokenize(src);
  const prog = parse(tokens);
  const out = generate(prog);
  writeFileSync(t.mq5, out, 'utf8');
  console.log(`wrote ${t.mq5} (${out.split('\n').length} lines)`);
}

/** Structured JSONL logger with per-category file rotation. */

import { writeFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export class StructuredLogger {
  private baseDir: string;

  constructor(baseDir: string, environment: string = 'demo') {
    this.baseDir = join(baseDir, environment);
    mkdirSync(this.baseDir, { recursive: true });
  }

  log(category: string, entry: Record<string, unknown>): void {
    const catDir = join(this.baseDir, category);
    mkdirSync(catDir, { recursive: true });

    const today = new Date().toISOString().slice(0, 10);
    const path = join(catDir, `${today}.jsonl`);

    const data = { ...entry };
    if (!data['_ts']) data['_ts'] = new Date().toISOString();

    appendFileSync(path, JSON.stringify(data) + '\n', 'utf-8');
  }

  analysis(entry: Record<string, unknown>): void { this.log('analysis', entry); }
  signal(entry: Record<string, unknown>): void { this.log('signals', entry); }
  order(entry: Record<string, unknown>): void { this.log('orders', entry); }
  position(entry: Record<string, unknown>): void { this.log('positions', entry); }
  state(entry: Record<string, unknown>): void { this.log('state', entry); }
  error(entry: Record<string, unknown>): void { this.log('errors', entry); }
  summary(entry: Record<string, unknown>): void { this.log('summary', entry); }
  info(message: string): void { this.log('info', { message }); }
}

/** Structured JSONL logger with per-category file rotation. */
import { appendFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
export class StructuredLogger {
    baseDir;
    constructor(baseDir, environment = 'demo') {
        this.baseDir = join(baseDir, environment);
        mkdirSync(this.baseDir, { recursive: true });
    }
    log(category, entry) {
        const catDir = join(this.baseDir, category);
        mkdirSync(catDir, { recursive: true });
        const today = new Date().toISOString().slice(0, 10);
        const path = join(catDir, `${today}.jsonl`);
        const data = { ...entry };
        if (!data['_ts'])
            data['_ts'] = new Date().toISOString();
        appendFileSync(path, JSON.stringify(data) + '\n', 'utf-8');
    }
    analysis(entry) { this.log('analysis', entry); }
    signal(entry) { this.log('signals', entry); }
    order(entry) { this.log('orders', entry); }
    position(entry) { this.log('positions', entry); }
    state(entry) { this.log('state', entry); }
    error(entry) { this.log('errors', entry); }
    summary(entry) { this.log('summary', entry); }
    info(message) { this.log('info', { message }); }
}
//# sourceMappingURL=logger.js.map
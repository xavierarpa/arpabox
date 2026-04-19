/** Cache downloaded candle data to avoid redundant API calls. */
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
/** Period → maximum cache validity in milliseconds. */
const TTL = {
    OneMinute: 60_000,
    FiveMinutes: 5 * 60_000,
    FifteenMinutes: 15 * 60_000,
    ThirtyMinutes: 30 * 60_000,
    OneHour: 3_600_000,
    FourHours: 4 * 3_600_000,
    OneDay: 24 * 3_600_000,
    OneWeek: 7 * 24 * 3_600_000,
};
export class CandleCache {
    cacheDir;
    constructor(cacheDir) {
        this.cacheDir = cacheDir;
    }
    get(symbol, period, count) {
        const path = this.path(symbol, period);
        if (!existsSync(path))
            return null;
        let data;
        try {
            data = JSON.parse(readFileSync(path, 'utf-8'));
        }
        catch {
            return null;
        }
        const candles = (data['candles'] ?? []);
        if (candles.length < count)
            return null;
        const fetchedAt = data['fetched_at'];
        const ttl = TTL[period] ?? 3_600_000;
        let ts;
        try {
            ts = new Date(fetchedAt).getTime();
        }
        catch {
            return null;
        }
        if (Date.now() - ts > ttl)
            return null;
        return candles.slice(-count);
    }
    put(symbol, period, candlesRaw) {
        mkdirSync(this.cacheDir, { recursive: true });
        const payload = {
            period,
            count: candlesRaw.length,
            fetched_at: new Date().toISOString(),
            candles: candlesRaw,
        };
        writeFileSync(this.path(symbol, period), JSON.stringify(payload));
    }
    clean() {
        if (!existsSync(this.cacheDir))
            return 0;
        let count = 0;
        for (const f of readdirSync(this.cacheDir)) {
            if (f.endsWith('.json')) {
                unlinkSync(join(this.cacheDir, f));
                count++;
            }
        }
        return count;
    }
    cleanExpired() {
        if (!existsSync(this.cacheDir))
            return 0;
        let count = 0;
        const now = Date.now();
        for (const f of readdirSync(this.cacheDir)) {
            if (!f.endsWith('.json'))
                continue;
            const path = join(this.cacheDir, f);
            try {
                const data = JSON.parse(readFileSync(path, 'utf-8'));
                const period = data['period'] ?? '';
                const ttl = TTL[period] ?? 3_600_000;
                const ts = new Date(data['fetched_at']).getTime();
                if (now - ts > ttl) {
                    unlinkSync(path);
                    count++;
                }
            }
            catch {
                unlinkSync(path);
                count++;
            }
        }
        return count;
    }
    path(symbol, period) {
        return join(this.cacheDir, `${symbol}_${period}.json`);
    }
}
//# sourceMappingURL=candle-cache.js.map
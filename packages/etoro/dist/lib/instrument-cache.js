/**
 * Resolve symbol names to eToro instrumentIds and cache to config/instruments.json.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const __dirname = dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = resolve(__dirname, '../../config/instruments.json');
export class InstrumentCache {
    data = [];
    bySymbol = new Map();
    constructor(configPath) {
        this.load(configPath ?? CONFIG_PATH);
    }
    load(path) {
        if (!existsSync(path))
            return;
        const raw = JSON.parse(readFileSync(path, 'utf-8'));
        const arr = Array.isArray(raw)
            ? raw
            : (raw.instruments ?? []);
        this.data = arr;
        for (const d of arr)
            this.bySymbol.set(d.symbol, d);
    }
    save(path) {
        const p = path ?? CONFIG_PATH;
        let out;
        if (existsSync(p)) {
            const raw = JSON.parse(readFileSync(p, 'utf-8'));
            if (typeof raw === 'object' && !Array.isArray(raw) && 'instruments' in raw) {
                raw.instruments = this.data;
                out = raw;
            }
            else {
                out = this.data;
            }
        }
        else {
            out = this.data;
        }
        writeFileSync(p, JSON.stringify(out, null, 2), 'utf-8');
    }
    // -- public API -------------------------------------------------------
    getId(symbol) {
        return this.bySymbol.get(symbol)?.instrument_id;
    }
    allSymbols() {
        return this.data.map(d => d.symbol);
    }
    resolved(symbols) {
        const entries = symbols
            ? this.data.filter(d => symbols.includes(d.symbol))
            : this.data;
        return entries.every(d => d.instrument_id != null);
    }
    async resolveAll(client, symbols) {
        const entries = symbols
            ? this.data.filter(d => symbols.includes(d.symbol))
            : this.data;
        for (const entry of entries) {
            if (entry.instrument_id != null)
                continue;
            const searchTerms = [entry.symbol];
            if (entry.alias && entry.alias !== entry.symbol)
                searchTerms.push(entry.alias);
            let found = false;
            for (const term of searchTerms) {
                const results = await client.searchInstrument(term);
                const instruments = (results.instruments ?? []);
                if (instruments.length > 0) {
                    entry.instrument_id = instruments[0].instrumentId;
                    this.bySymbol.set(entry.symbol, entry);
                    console.log(`[RESOLVE] ${entry.symbol} → id ${entry.instrument_id}`);
                    found = true;
                    break;
                }
            }
            if (!found)
                console.log(`[RESOLVE] ${entry.symbol} — not found on eToro`);
        }
        this.save();
    }
}

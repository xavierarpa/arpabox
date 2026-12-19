/**
 * Resolve symbol names to eToro instrumentIds and cache to config/instruments.json.
 */

import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { EtoroClient } from './client.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = resolve(__dirname, '../../config/instruments.json');

interface InstrumentEntry {
  symbol: string;
  alias?: string;
  instrument_id?: number;
  type?: string;
  [key: string]: unknown;
}

export class InstrumentCache {
  private data: InstrumentEntry[] = [];
  private bySymbol = new Map<string, InstrumentEntry>();

  constructor(configPath?: string) {
    this.load(configPath ?? CONFIG_PATH);
  }

  private load(path: string): void {
    if (!existsSync(path)) return;
    const raw = JSON.parse(readFileSync(path, 'utf-8'));
    const arr: InstrumentEntry[] = Array.isArray(raw)
      ? raw
      : (raw.instruments ?? []);
    this.data = arr;
    for (const d of arr) this.bySymbol.set(d.symbol, d);
  }

  private save(path?: string): void {
    const p = path ?? CONFIG_PATH;
    let out: unknown;
    if (existsSync(p)) {
      const raw = JSON.parse(readFileSync(p, 'utf-8'));
      if (typeof raw === 'object' && !Array.isArray(raw) && 'instruments' in raw) {
        raw.instruments = this.data;
        out = raw;
      } else {
        out = this.data;
      }
    } else {
      out = this.data;
    }
    writeFileSync(p, JSON.stringify(out, null, 2), 'utf-8');
  }

  // -- public API -------------------------------------------------------

  getId(symbol: string): number | undefined {
    return this.bySymbol.get(symbol)?.instrument_id;
  }

  allSymbols(): string[] {
    return this.data.map(d => d.symbol);
  }

  resolved(symbols?: string[]): boolean {
    const entries = symbols
      ? this.data.filter(d => symbols.includes(d.symbol))
      : this.data;
    return entries.every(d => d.instrument_id != null);
  }

  async resolveAll(client: EtoroClient, symbols?: string[]): Promise<void> {
    const entries = symbols
      ? this.data.filter(d => symbols.includes(d.symbol))
      : this.data;

    for (const entry of entries) {
      if (entry.instrument_id != null) continue;
      const searchTerms = [entry.symbol];
      if (entry.alias && entry.alias !== entry.symbol) searchTerms.push(entry.alias);

      let found = false;
      for (const term of searchTerms) {
        const results = await client.searchInstrument(term);
        const instruments = (results.instruments ?? []) as Array<{ instrumentId: number }>;
        if (instruments.length > 0) {
          entry.instrument_id = instruments[0].instrumentId;
          this.bySymbol.set(entry.symbol, entry);
          console.log(`[RESOLVE] ${entry.symbol} → id ${entry.instrument_id}`);
          found = true;
          break;
        }
      }
      if (!found) console.log(`[RESOLVE] ${entry.symbol} — not found on eToro`);
    }
    this.save();
  }
}

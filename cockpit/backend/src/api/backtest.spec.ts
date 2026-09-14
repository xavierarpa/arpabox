/**
 * Tests for the /backtest/config endpoint.
 *
 * Goals (per TESTER_TODO P3):
 *  - The eToro and MT5 sources stay `enabled: false` until the TS adapters
 *    land. We never want a UI regression that lets users pick a source the
 *    runtime can't satisfy.
 *  - The default source falls back to `yahoo` whenever `arpabox.toml`
 *    requests a source that isn't enabled (otherwise the form would open on
 *    a disabled chip and the Run button would be permanently off).
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Hono } from 'hono';
import backtest from './backtest.js';
import { resetSettings } from '../config.js';

vi.mock('@arpabox/tradingview', () => import(new URL('../../../../packages/tradingview/src/runtime/pine-adapter.ts', import.meta.url).href));

interface ConfigResponse {
  defaults: { source: string; [key: string]: unknown };
  sources: Array<{ id: string; label: string; enabled: boolean }>;
  symbols: Record<string, unknown[]>;
  scripts: string[];
  timeframes: string[];
  sessions: Array<{ value: string; label: string }>;
  range_capabilities: Record<string, string[]>;
  range_periods: string[];
}

function makeApp(): Hono {
  const app = new Hono();
  app.route('/api', backtest);
  return app;
}

async function fetchConfig(app: Hono): Promise<ConfigResponse> {
  const res = await app.request('/api/backtest/config');
  expect(res.status).toBe(200);
  return await res.json() as ConfigResponse;
}

beforeEach(() => {
  // Force a fresh load on every test so changes to arpabox.toml between
  // tests would not be cached. Today the file isn't mutated, but resetting
  // is cheap and keeps the tests independent.
  resetSettings();
});

describe('/api/backtest/config', () => {
  it('lists exactly three sources, all enabled now that eToro + MT5 are wired', async () => {
    const app = makeApp();
    const cfg = await fetchConfig(app);

    expect(cfg.sources.map(s => s.id).sort()).toEqual(['etoro', 'mt5', 'yahoo']);

    const enabled = Object.fromEntries(cfg.sources.map(s => [s.id, s.enabled]));
    expect(enabled).toEqual({ yahoo: true, etoro: true, mt5: true });
  });

  it('default source is one of the known enabled sources', async () => {
    const app = makeApp();
    const cfg = await fetchConfig(app);

    const defaultSource = cfg.defaults.source;
    const defaultIsEnabled = cfg.sources.find(s => s.id === defaultSource)?.enabled;
    expect(defaultIsEnabled).toBe(true);
  });

  it('returns timeframe + session + range metadata expected by the Tester wizard', async () => {
    const app = makeApp();
    const cfg = await fetchConfig(app);

    // Tester reads these arrays directly to populate dropdowns.
    expect(cfg.timeframes).toEqual(['1m', '5m', '15m', '30m', '1H', '4H', '1D', '1W']);
    expect(cfg.sessions.map(s => s.value).sort()).toEqual(['always', 'extended', 'strict']);

    // Per-source range capabilities are surfaced so the form can grey out
    // unsupported range modes.
    expect(cfg.range_capabilities['yahoo']).toEqual(['count', 'period', 'dates']);
    expect(cfg.range_capabilities['etoro']).toEqual(['count']);
    expect(cfg.range_capabilities['mt5']).toEqual(['count']);
  });

  it('always provides a non-empty Yahoo symbol catalogue', async () => {
    const app = makeApp();
    const cfg = await fetchConfig(app);

    const yahooSymbols = cfg.symbols['yahoo'] as Array<{ symbol: string }>;
    expect(Array.isArray(yahooSymbols)).toBe(true);
    expect(yahooSymbols.length).toBeGreaterThan(0);
    expect(yahooSymbols.every(s => typeof s.symbol === 'string' && s.symbol.length > 0)).toBe(true);
  });

  it('offers Pine strategy sources rather than stale generated JavaScript', async () => {
    const cfg = await fetchConfig(makeApp());
    expect(cfg.scripts).toContain('ArpaBox_BoxEngine_Strategy.pine');
    expect(cfg.scripts).toContain('ArpaBox_Strategy.pine');
    expect(cfg.scripts.every(script => script.endsWith('.pine'))).toBe(true);
    expect(cfg.scripts).not.toContain('ArpaBox_Bubbles.pine');
  });
});

describe('/api/backtest/run validation', () => {
  it('rejects an unknown source with HTTP 400', async () => {
    const app = makeApp();
    const res = await app.request('/api/backtest/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ source: 'bogus', symbols: ['GOLD'] }),
    });
    expect(res.status).toBe(400);
  });

  it('rejects a symbol containing shell metacharacters', async () => {
    const app = makeApp();
    const res = await app.request('/api/backtest/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ source: 'yahoo', symbols: ['GOLD;rm -rf /'] }),
    });
    expect(res.status).toBe(400);
  });

  it('rejects an unknown session', async () => {
    const app = makeApp();
    const res = await app.request('/api/backtest/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ source: 'yahoo', symbols: ['GOLD'], session: 'midnight' }),
    });
    expect(res.status).toBe(400);
  });

  it('rejects an unknown timeframe', async () => {
    const app = makeApp();
    const res = await app.request('/api/backtest/run', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ source: 'yahoo', symbols: ['GOLD'], period: '13m' }),
    });
    expect(res.status).toBe(400);
  });
});

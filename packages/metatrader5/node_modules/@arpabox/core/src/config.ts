/**
 * Shared configuration schemas and loader helpers.
 *
 * Platform-specific modules define their own Keys and `loadConfig()`,
 * but reuse these common parameter schemas.
 */

import { z } from 'zod';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

export const StrategyParamsSchema = z.object({
  fib_levels: z.array(z.number()).default([0.5, 0.618, 0.764]),
  risk_pct: z.number().default(0.01),
  max_trades_per_day: z.number().int().default(3),
  zone_tolerance_pct: z.number().default(0.30),
});

export const SessionParamsSchema = z.object({
  london_start: z.string().default('09:00'),
  london_end: z.string().default('10:00'),
  newyork_start: z.string().default('15:30'),
  newyork_end: z.string().default('16:30'),
  timezone: z.string().default('Europe/London'),
  session_mode: z.enum(['strict', 'extended', 'always']).default('strict'),
});

export const AgentParamsSchema = z.object({
  cycle_interval_seconds: z.number().int().default(300),
  environment: z.string().default('demo'),
  daily_loss_limit_pct: z.number().default(0.03),
  pause_hours_on_limit: z.number().int().default(24),
  llm_base_url: z.string().default('http://localhost:11434'),
  llm_model: z.string().default('llama3.1:8b'),
});

export const BacktestParamsSchema = z.object({
  initial_capital: z.number().default(10_000),
  monte_carlo_iterations: z.number().int().default(10_000),
  walk_forward_train_pct: z.number().default(0.70),
});

// ---------------------------------------------------------------------------
// Inferred types
// ---------------------------------------------------------------------------

export type StrategyParams = z.infer<typeof StrategyParamsSchema>;
export type SessionParams = z.infer<typeof SessionParamsSchema>;
export type AgentParams = z.infer<typeof AgentParamsSchema>;
export type BacktestParams = z.infer<typeof BacktestParamsSchema>;

// ---------------------------------------------------------------------------
// Loader
// ---------------------------------------------------------------------------

export interface LoadedParams {
  strategy: StrategyParams;
  sessions: SessionParams;
  agent: AgentParams;
  backtest: BacktestParams;
  instruments: Record<string, unknown>[];
  extras: Record<string, unknown>;
}

/**
 * Load parameters.json + instruments.json from `root/config/`.
 *
 * Core defaults are applied first, then platform-specific overrides on top.
 */
export function loadParamsAndInstruments(
  root: string,
  defaultsPath?: string,
): LoadedParams {
  const KNOWN_KEYS = new Set(['strategy', 'sessions', 'agent', 'backtest']);

  // 1. Core defaults
  let raw: Record<string, unknown> = {};
  if (defaultsPath && existsSync(defaultsPath)) {
    raw = JSON.parse(readFileSync(defaultsPath, 'utf-8'));
  }

  // 2. Platform overrides
  const paramsPath = resolve(root, 'config', 'parameters.json');
  if (existsSync(paramsPath)) {
    const platform = JSON.parse(readFileSync(paramsPath, 'utf-8')) as Record<string, unknown>;
    for (const [key, val] of Object.entries(platform)) {
      const existing = raw[key];
      if (existing && typeof existing === 'object' && !Array.isArray(existing) &&
          val && typeof val === 'object' && !Array.isArray(val)) {
        raw[key] = { ...(existing as Record<string, unknown>), ...(val as Record<string, unknown>) };
      } else {
        raw[key] = val;
      }
    }
  }

  const strategy = StrategyParamsSchema.parse(raw['strategy'] ?? {});
  const sessions = SessionParamsSchema.parse(raw['sessions'] ?? {});
  const agent = AgentParamsSchema.parse(raw['agent'] ?? {});
  const backtest = BacktestParamsSchema.parse(raw['backtest'] ?? {});

  const extras: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!KNOWN_KEYS.has(k)) extras[k] = v;
  }

  // Instruments
  const instrPath = resolve(root, 'config', 'instruments.json');
  let instruments: Record<string, unknown>[] = [];
  if (existsSync(instrPath)) {
    const data = JSON.parse(readFileSync(instrPath, 'utf-8'));
    if (Array.isArray(data)) {
      instruments = data;
    } else if (data && typeof data === 'object' && 'instruments' in data) {
      instruments = (data as { instruments: Record<string, unknown>[] }).instruments;
    }
  }

  return { strategy, sessions, agent, backtest, instruments, extras };
}

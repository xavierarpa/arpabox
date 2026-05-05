/**
 * Strategy loader and SL pre-flight.
 *
 * - `loadStrategyModule` resolves `scripts/pines/js/<file>.js` and dynamically
 *   imports it. The module exports `pineMain(rt)` and `PINE_SETTINGS`.
 * - `preflightStopLoss` reads the original `.pine` source and asserts that
 *   every `strategy.entry` call carries a stop-loss (either as the 5th
 *   positional argument, the `stop=` named argument, or via a paired
 *   `strategy.exit(..., stop=...)` call). This is the single most important
 *   real-money guardrail — a strategy that opens positions without an SL
 *   would otherwise leak unbounded risk.
 */

import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getSettings } from '../config.js';
import type { PineMainFn, PineSettings } from './pine-types.js';

export type { PineMainFn } from './pine-types.js';

export interface LoadedStrategy {
  pineMain: PineMainFn;
  settings: PineSettings;
  declKind: 'strategy' | 'indicator' | 'library';
  jsPath: string;
  pinePath: string;
}

interface LoadedModule {
  pineMain?: PineMainFn;
  PINE_SETTINGS?: PineSettings;
  PINE_DECL_KIND?: LoadedStrategy['declKind'];
}

/**
 * Resolve `<jsName>` to `scripts/pines/js/<jsName>` (auto-appends `.js`)
 * and dynamic-import it. Throws if the file does not exist or is not a
 * strategy.
 *
 * `strategyFile` is whatever the user picked in the wizard; we accept both
 * `ArpaBox_Strategy.js` and `ArpaBox_Strategy.pine` so the UI can stay
 * consistent across pages (some pages call it the JS, some the source).
 */
export async function loadStrategyModule(strategyFile: string): Promise<LoadedStrategy> {
  const root = getSettings().workspaceRoot;
  const stem = strategyFile.replace(/\.(pine|js)$/i, '');
  const jsPath = resolve(root, 'scripts/pines/js', `${stem}.js`);
  const pinePath = resolve(root, 'scripts/pines/pine', `${stem}.pine`);

  if (!existsSync(jsPath)) {
    throw new Error(
      `Compiled strategy not found at ${jsPath}. Run \`arpabox tools pine2js convert\` first.`,
    );
  }

  // Cache-bust on every load so a hot edit + retranspile is picked up by the
  // next session start without restarting the cockpit.
  const url = `${pathToFileURL(jsPath).href}?t=${Date.now()}`;
  // Module loaded dynamically by absolute path; bypass the bundler's static
  // analysis so dev-mode resolution works.
  const mod = (await import(/* @vite-ignore */ url)) as LoadedModule;

  if (typeof mod.pineMain !== 'function') {
    throw new Error(`Strategy ${stem} does not export pineMain()`);
  }

  const declKind = (mod.PINE_DECL_KIND ?? 'strategy') as LoadedStrategy['declKind'];
  if (declKind !== 'strategy') {
    throw new Error(
      `${stem} is a ${declKind}, not a strategy. Operate can only run strategies.`,
    );
  }

  return {
    pineMain: mod.pineMain,
    settings: mod.PINE_SETTINGS ?? { indicator: stem, inputs: [], styles: [] },
    declKind,
    jsPath,
    pinePath,
  };
}

/**
 * Inspect the Pine source for any `strategy.entry(...)` call that lacks a
 * stop-loss. We accept either:
 *   - 5th positional argument
 *   - `stop=...` named argument
 *   - a paired `strategy.exit(..., stop=...)` for the same id elsewhere in the file
 *
 * The check is intentionally conservative: if we cannot read the file or
 * cannot prove SL is set, we **fail closed** (refuse the start). Real money
 * never starts trading on a strategy whose SL we cannot verify.
 */
export function preflightStopLoss(pinePath: string): { ok: true } | { ok: false; reason: string } {
  if (!existsSync(pinePath)) {
    return { ok: false, reason: `Source .pine file missing at ${pinePath}` };
  }
  let src: string;
  try {
    src = readFileSync(pinePath, 'utf-8');
  } catch (err) {
    return { ok: false, reason: `Failed to read ${pinePath}: ${(err as Error).message}` };
  }

  // Strip line comments and string literals so they don't trip the regexes.
  const stripped = src
    .replace(/\/\/.*$/gm, '')
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/'(?:\\.|[^'\\])*'/g, "''");

  // Collect every strategy.entry call's argument blob and the entry id.
  const entryIds: string[] = [];
  const entryRegex = /strategy\.entry\s*\(([^)]*)\)/g;
  let entryMatch: RegExpExecArray | null;
  while ((entryMatch = entryRegex.exec(stripped)) !== null) {
    const args = entryMatch[1];
    const idMatch = args.match(/^\s*(?:id\s*=\s*)?["']?([A-Za-z0-9_]+)["']?/);
    const id = idMatch ? idMatch[1] : '';
    const hasNamedStop = /\bstop\s*=/.test(args);
    const positional = args.split(',').map((p) => p.trim());
    const hasPositionalStop =
      positional.length >= 5 && positional[4].length > 0 && !positional[4].includes('=');
    if (hasNamedStop || hasPositionalStop) continue;
    entryIds.push(id);
  }

  // For entries that did not carry SL inline, accept a paired strategy.exit
  // with stop= on the same id. The id may appear quoted (string literal) or
  // unquoted (Pine variable, e.g. `from_entry=entryId`), so we treat the
  // surrounding quotes as optional and anchor with `\b` to avoid matching a
  // longer identifier such as `entryIdSomething`.
  const unprotected: string[] = [];
  for (const id of entryIds) {
    const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const exitWithStop = new RegExp(
      String.raw`strategy\.exit\s*\([^)]*from_entry\s*=\s*["']?` +
        escaped +
        String.raw`\b["']?[^)]*\bstop\s*=`,
    );
    if (!exitWithStop.test(stripped)) {
      unprotected.push(id || '<unnamed>');
    }
  }

  if (unprotected.length > 0) {
    return {
      ok: false,
      reason:
        `Strategy has entry id(s) without a stop-loss: ${unprotected.join(', ')}. ` +
        `Operate refuses to run unprotected strategies on real money.`,
    };
  }

  return { ok: true };
}

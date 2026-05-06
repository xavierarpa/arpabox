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
export interface EntryInfo {
  /** Entry id literal or Pine variable name (e.g. `entryId`). */
  id: string;
  /** 1-based line number in the source file where the call appears. */
  line: number;
  /** The reason this entry is considered protected, when applicable. */
  protectedBy?: 'positional' | 'named-stop' | 'paired-exit';
}

export interface PreflightOk {
  ok: true;
  entries: EntryInfo[];
}

export interface PreflightFail {
  ok: false;
  reason: string;
  unprotected: EntryInfo[];
  entries: EntryInfo[];
}

export type PreflightResult = PreflightOk | PreflightFail;

function indexToLine(src: string, index: number): number {
  // 1-based line number for `index` inside `src`. Cheap O(n) scan; preflight
  // runs at session-start, so we don't bother caching.
  let line = 1;
  for (let i = 0; i < index && i < src.length; i++) {
    if (src.charCodeAt(i) === 10 /* \n */) line++;
  }
  return line;
}

export function preflightStopLoss(pinePath: string): PreflightResult {
  if (!existsSync(pinePath)) {
    return {
      ok: false,
      reason: `Source .pine file missing at ${pinePath}`,
      unprotected: [],
      entries: [],
    };
  }
  let src: string;
  try {
    src = readFileSync(pinePath, 'utf-8');
  } catch (err) {
    return {
      ok: false,
      reason: `Failed to read ${pinePath}: ${(err as Error).message}`,
      unprotected: [],
      entries: [],
    };
  }

  // Strip line comments and string literals so they don't trip the regexes.
  // Replace with same-length blanks so character offsets keep mapping back to
  // the original file's line numbers.
  const stripped = src
    .replace(/\/\/.*$/gm, (m) => ' '.repeat(m.length))
    .replace(/"(?:\\.|[^"\\])*"/g, (m) => '"' + ' '.repeat(Math.max(0, m.length - 2)) + '"')
    .replace(/'(?:\\.|[^'\\])*'/g, (m) => "'" + ' '.repeat(Math.max(0, m.length - 2)) + "'");

  const entries: EntryInfo[] = [];
  const unprotected: EntryInfo[] = [];

  const entryRegex = /strategy\.entry\s*\(([^)]*)\)/g;
  let entryMatch: RegExpExecArray | null;
  while ((entryMatch = entryRegex.exec(stripped)) !== null) {
    const args = entryMatch[1];
    const idMatch = args.match(/^\s*(?:id\s*=\s*)?["']?([A-Za-z0-9_]+)["']?/);
    const id = idMatch ? idMatch[1] : '<unnamed>';
    const line = indexToLine(stripped, entryMatch.index);
    const hasNamedStop = /\bstop\s*=/.test(args);
    const positional = args.split(',').map((p) => p.trim());
    const hasPositionalStop =
      positional.length >= 5 && positional[4].length > 0 && !positional[4].includes('=');

    let protectedBy: EntryInfo['protectedBy'] | undefined;
    if (hasNamedStop) protectedBy = 'named-stop';
    else if (hasPositionalStop) protectedBy = 'positional';
    else {
      // Look for a paired strategy.exit(...from_entry=<id>... stop=...). The
      // id may appear quoted (string literal) or unquoted (Pine variable),
      // so we treat surrounding quotes as optional and anchor with `\b` to
      // avoid matching a longer identifier such as `entryIdSomething`.
      const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const exitWithStop = new RegExp(
        String.raw`strategy\.exit\s*\([^)]*from_entry\s*=\s*["']?` +
          escaped +
          String.raw`\b["']?[^)]*\bstop\s*=`,
      );
      if (exitWithStop.test(stripped)) protectedBy = 'paired-exit';
    }

    const info: EntryInfo = { id, line, protectedBy };
    entries.push(info);
    if (!protectedBy) unprotected.push(info);
  }

  if (unprotected.length > 0) {
    const summary = unprotected
      .map((e) => `${e.id || '<unnamed>'} (line ${e.line})`)
      .join(', ');
    return {
      ok: false,
      reason:
        `Strategy has entry id(s) without a stop-loss: ${summary}. ` +
        `Operate refuses to run unprotected strategies on real money.`,
      unprotected,
      entries,
    };
  }

  return { ok: true, entries };
}

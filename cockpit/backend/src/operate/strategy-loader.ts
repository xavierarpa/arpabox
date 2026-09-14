/** Compile the selected Pine source, never an unverified pre-existing JS file. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { extractSettings, parseWithErrors, tokenize, type Node, type Program, type StringLit, type IndicatorDecl } from '@arpabox/tools/pine-lib';
import { callArgument, callName, collectCalls, generate, inspectAutonomousStrategy, inspectPineRuntime } from '@arpabox/tools/pine2js';
import { getSettings } from '../config.js';
import type { PineMainFn, PineSettings, PineStrategyOptions, PineRuntimeFactory } from './pine-types.js';

export type { PineMainFn } from './pine-types.js';

export interface LoadedStrategy {
  pineMain: PineMainFn;
  settings: PineSettings;
  declKind: 'strategy' | 'indicator' | 'library';
  /** Logical generated path; existing disk JS is neither read nor executed. */
  jsPath: string;
  pinePath: string;
  runtimePath: string;
  /** Uses the exact module captured by the generated helpers; present on every real load. */
  createRuntime?: PineRuntimeFactory;
  /** SHA-256 of the exact source snapshot and generated code used this session. */
  sourceHash: string;
  codeHash: string;
  /** Original declaration sizing/cost settings, not an execution risk budget. */
  strategyOptions?: PineStrategyOptions;
  executionMode?: 'live' | 'offline';
}

function parseSource(source: string): Program {
  const { program, errors } = parseWithErrors(tokenize(source));
  if (errors.length) throw new Error(`Pine parse failed: ${errors.map(error => error.message).join('; ')}`);
  return program;
}

function sourcePath(root: string, strategyFile: string): { pinePath: string; jsPath: string } {
  if (!strategyFile || !/\.(pine|js)$/i.test(strategyFile)
    || strategyFile.split(/[\\/]/).some(part => !part || part === '.' || part === '..')
    || /[:\0]/.test(strategyFile) || isAbsolute(strategyFile)) {
    throw new Error('Invalid strategy path. Select a .pine source inside scripts/pines/pine.');
  }
  const stem = strategyFile.replace(/\.(pine|js)$/i, '');
  const sourceDir = realpathSync(resolve(root, 'scripts/pines/pine'));
  const pinePath = realpathSync(resolve(sourceDir, `${stem}.pine`));
  const rel = relative(sourceDir, pinePath);
  if (rel.startsWith('..') || isAbsolute(rel)) throw new Error('Strategy source is outside scripts/pines/pine.');
  return { pinePath, jsPath: resolve(root, 'scripts/pines/js', `${stem}.js`) };
}

export async function loadStrategyModule(strategyFile: string): Promise<LoadedStrategy> {
  return compileStrategyModule(strategyFile, true);
}

/** Offline evaluation only. This does not certify live broker safety. */
export async function loadPineSimulationModule(strategyFile: string): Promise<LoadedStrategy> {
  return compileStrategyModule(strategyFile, false);
}

async function compileStrategyModule(strategyFile: string, live: boolean): Promise<LoadedStrategy> {
  const root = getSettings().workspaceRoot;
  const { pinePath, jsPath } = sourcePath(root, strategyFile);
  const source = readFileSync(pinePath, 'utf-8');
  const program = parseSource(source);
  const declarations = program.statements.filter(node => node.kind === 'IndicatorDecl') as IndicatorDecl[];
  if (declarations.length !== 1 || declarations[0].declKind !== 'strategy') throw new Error('Selected Pine source must declare exactly one strategy.');
  const runtimeIssues = inspectPineRuntime(program);
  if (runtimeIssues.length) throw new Error(`Pine runtime validation failed: ${runtimeIssues.slice(0, 8)
    .map(issue => `line ${issue.line}: ${issue.message}`).join('; ')}`);
  const protection = inspectStopLoss(program);
  const unsupported = live ? inspectAutonomousStrategy(program) : [];
  if (unsupported.length) {
    throw new Error(`Unsupported Pine autonomous execution: ${unsupported.slice(0, 8)
      .map(issue => `line ${issue.line}: ${issue.message}`).join('; ')}`);
  }
  if (live && !protection.ok) throw new Error(protection.reason);

  const runtimePath = resolve(root, 'pine-runtime.ts');
  if (!existsSync(runtimePath)) throw new Error('Root Pine runtime source is missing; refusing an unverified JavaScript fallback.');
  const runtime = await import(/* @vite-ignore */ pathToFileURL(runtimePath).href);
  if (typeof runtime.PineRuntime !== 'function') throw new Error('PineRuntime export is missing.');
  const metadata = extractSettings(program);
  const settings: PineSettings = {
    indicator: metadata.indicator,
    inputs: metadata.inputs.map(input => ({ ...input })),
    styles: metadata.styles.map(style => ({ ...style })),
  };
  const code = generate(program, settings as unknown as Record<string, unknown>, {
    moduleFormat: 'cjs', runtimeSpecifier: '@arpabox/pine-runtime', sourceName: strategyFile,
  });
  const mod = { exports: {} as { pineMain?: PineMainFn; PINE_STRATEGY?: PineStrategyOptions } };
  // Only freshly generated code reaches this evaluator. Imports are rejected by
  // the execution-subset check; the sole dependency is the exact runtime above.
  const requireRuntime = (specifier: string): unknown => {
    if (specifier !== '@arpabox/pine-runtime') throw new Error(`Unsupported runtime import: ${specifier}`);
    return runtime;
  };
  new Function('require', 'module', code)(requireRuntime, mod);
  if (typeof mod.exports.pineMain !== 'function') throw new Error('Generated strategy does not export pineMain().');
  const hash = (value: string): string => createHash('sha256').update(value).digest('hex');
  return {
    pineMain: mod.exports.pineMain, settings, declKind: 'strategy', jsPath, pinePath,
    createRuntime: (runtimeSettings, options) => new runtime.PineRuntime(runtimeSettings, options),
    runtimePath, sourceHash: hash(source), codeHash: hash(code), strategyOptions: mod.exports.PINE_STRATEGY ?? {},
    executionMode: live ? 'live' : 'offline',
  };
}

export interface EntryInfo {
  id: string;
  line: number;
  protectedBy?: 'paired-exit';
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

function literalId(node: Node | undefined): string | undefined {
  return node?.kind === 'StringLit' && (node as StringLit).value
    ? (node as StringLit).value : undefined;
}

function inspectStopLoss(program: Program): PreflightResult {
  const calls = collectCalls(program);
  const exits = calls.filter(call => callName(call) === 'strategy.exit');
  const entries: EntryInfo[] = calls.filter(call => callName(call) === 'strategy.entry').map(call => {
    const id = literalId(callArgument(call, 'id', 0));
    const protectedBy = id && exits.some(exit => {
      const stop = callArgument(exit, 'stop', 7);
      const qty = callArgument(exit, 'qty', 2);
      const percent = callArgument(exit, 'qty_percent', 3);
      return literalId(callArgument(exit, 'from_entry', 1)) === id
        && stop && stop.kind !== 'NaLit'
        && !(stop.kind === 'NumberLit' && (stop as Node & { value: number }).value <= 0)
        && (!qty || qty.kind === 'NaLit') && (!percent || percent.kind === 'NaLit');
    }) ? 'paired-exit' as const : undefined;
    return { id: id ?? '<dynamic or missing ID>', line: call.line, protectedBy };
  });
  const unprotected = entries.filter(entry => !entry.protectedBy);
  if (!entries.length || unprotected.length) {
    return {
      ok: false, entries, unprotected,
      reason: !entries.length
        ? 'No strategy.entry calls found; stop-loss protection cannot be verified.'
        : `Entries without a matched full-position strategy.exit stop-loss: ${unprotected.map(entry => `${entry.id} (line ${entry.line})`).join(', ')}. `
          + 'strategy.entry stop= is an entry trigger, not a stop-loss.',
    };
  }
  return { ok: true, entries };
}

/**
 * Static pairing is necessary, not sufficient: the runner must still require a
 * matching finite, correctly sided stop in the same evaluation before sending
 * an entry. A conditional exit elsewhere in the source proves no runtime SL.
 */
export function preflightStopLoss(pinePath: string): PreflightResult {
  try {
    return inspectStopLoss(parseSource(readFileSync(pinePath, 'utf-8')));
  } catch (error) {
    return { ok: false, reason: `Cannot verify Pine stop-loss protection: ${(error as Error).message}`, entries: [], unprotected: [] };
  }
}

export function preflightAutonomousStrategy(pinePath: string): PreflightResult {
  try {
    const program = parseSource(readFileSync(pinePath, 'utf-8'));
    const result = inspectStopLoss(program);
    const runtimeIssues = inspectPineRuntime(program);
    if (runtimeIssues.length) {
      return { ok: false, entries: result.entries, unprotected: result.ok ? [] : result.unprotected,
        reason: `Pine runtime validation failed: ${runtimeIssues.slice(0, 8)
          .map(issue => `line ${issue.line}: ${issue.message}`).join('; ')}` };
    }
    const issues = inspectAutonomousStrategy(program);
    if (issues.length) {
      return {
        ok: false, entries: result.entries,
        unprotected: result.ok ? [] : result.unprotected,
        reason: `Unsupported Pine autonomous execution: ${issues.slice(0, 8)
          .map(issue => `line ${issue.line}: ${issue.message}`).join('; ')}`,
      };
    }
    return result;
  } catch (error) {
    return { ok: false, reason: `Cannot verify Pine execution: ${(error as Error).message}`, entries: [], unprotected: [] };
  }
}

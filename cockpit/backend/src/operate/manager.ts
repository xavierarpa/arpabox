/**
 * LiveSessionManager — singleton that owns every active LiveSessionRunner.
 *
 * The route handlers in `api/operate.ts` delegate lifecycle to this manager
 * after persisting their session record; the manager is the only thing that
 * can construct a runner because it knows how to plug platform-specific
 * adapters (MT5 today, eToro stub) into the generic OrderRouter / QuoteSource
 * interfaces.
 */

import type { OperateSessionSummary } from '../api/operate.js';
import { getSettings } from '../config.js';
import { loadAccount } from './account-loader.js';
import { LiveSessionRunner } from './runner.js';
import { Mt5OrderRouter, Mt5QuoteSource } from './adapters/mt5.js';
import { EtoroOrderRouter, EtoroQuoteSource } from './adapters/etoro.js';
import type { OrderRouter, QuoteSource, Timeframe } from './types.js';

const DEFAULT_MAX_CONCURRENT_SESSIONS = 4;

/**
 * Read `cockpit.operate.maxConcurrentSessions` from the merged workspace
 * config. Falls back to `DEFAULT_MAX_CONCURRENT_SESSIONS` if missing or
 * malformed so the engine never refuses to start because of a config typo.
 */
function getMaxConcurrentSessions(): number {
  const cfg = getSettings().arpaboxConfig as {
    cockpit?: { operate?: { maxConcurrentSessions?: number } };
  };
  const v = cfg?.cockpit?.operate?.maxConcurrentSessions;
  if (typeof v === 'number' && Number.isFinite(v) && v > 0) return Math.floor(v);
  return DEFAULT_MAX_CONCURRENT_SESSIONS;
}

export interface ManagerDeps {
  /** Look up a session by id (delegates to api/operate's SESSIONS map). */
  getSession: (id: string) => OperateSessionSummary | undefined;
  /** Persist the session map to disk. */
  persist: () => void;
}

class LiveSessionManager {
  private readonly runners = new Map<string, LiveSessionRunner>();
  private deps: ManagerDeps | null = null;

  init(deps: ManagerDeps): void {
    this.deps = deps;
  }

  /**
   * Construct adapters, run pre-flight, then start. Errors propagate so the
   * route handler can mark the session 'error' and return 502 cleanly.
   */
  async startSession(session: OperateSessionSummary, timeframe: Timeframe): Promise<void> {
    if (!this.deps) throw new Error('LiveSessionManager not initialised');
    if (this.runners.has(session.id)) {
      throw new Error(`Session ${session.id} is already running in this process`);
    }
    const cap = getMaxConcurrentSessions();
    if (this.runners.size >= cap) {
      throw new Error(
        `Maximum concurrent sessions reached (${cap}). Stop a running session before starting a new one.`,
      );
    }

    const account = loadAccount(session.accountId);
    if (!account) {
      throw new Error(`Account ${session.accountId} not found in arpabox.toml`);
    }
    if (!account.enabled) {
      throw new Error(`Account ${session.accountId} is disabled`);
    }
    if (account.platform === 'mt5' && account.externalEaActive) {
      throw new Error(
        `Account ${session.accountId} is flagged as running an external EA. ` +
          'Disable "external EA active" on the Accounts page before starting an Operate session.',
      );
    }

    let quotes: QuoteSource;
    let router: OrderRouter;
    if (account.platform === 'mt5') {
      quotes = new Mt5QuoteSource(account.id);
      router = new Mt5OrderRouter(account.id, LiveSessionRunner.magic);
    } else if (account.platform === 'etoro') {
      quotes = new EtoroQuoteSource();
      router = new EtoroOrderRouter();
    } else {
      throw new Error(`Unsupported platform: ${account.platform}`);
    }

    const persist = this.deps.persist;
    const runner = new LiveSessionRunner({
      session,
      platform: account.platform,
      environment: account.environment,
      timeframe,
      quotes,
      router,
      persist,
    });

    try {
      await runner.preflight();
    } catch (err) {
      session.status = 'error';
      session.lastError = {
        code: 'preflight-failed',
        message: (err as Error).message,
        at: new Date().toISOString(),
      };
      persist();
      throw err;
    }

    this.runners.set(session.id, runner);
    try {
      await runner.start();
    } catch (err) {
      this.runners.delete(session.id);
      session.status = 'error';
      session.lastError = {
        code: 'start-failed',
        message: (err as Error).message,
        at: new Date().toISOString(),
      };
      persist();
      throw err;
    }
  }

  pauseSession(sessionId: string): boolean {
    const runner = this.runners.get(sessionId);
    if (!runner) return false;
    runner.pause();
    return true;
  }

  resumeSession(sessionId: string): boolean {
    const runner = this.runners.get(sessionId);
    if (!runner) return false;
    runner.resume();
    return true;
  }

  async stopSession(sessionId: string, flatten: boolean): Promise<boolean> {
    const runner = this.runners.get(sessionId);
    if (!runner) return false;
    await runner.stop({ flatten });
    this.runners.delete(sessionId);
    return true;
  }

  hasRunner(sessionId: string): boolean {
    return this.runners.has(sessionId);
  }

  async shutdownAll(): Promise<void> {
    const ids = Array.from(this.runners.keys());
    await Promise.allSettled(
      ids.map((id) =>
        this.stopSession(id, false).catch((err) => {
          console.error(`[operate-manager] shutdown of ${id} failed:`, err);
        }),
      ),
    );
  }
}

let instance: LiveSessionManager | null = null;

export function getOperateManager(): LiveSessionManager {
  if (!instance) instance = new LiveSessionManager();
  return instance;
}

export async function shutdownOperateManager(): Promise<void> {
  if (!instance) return;
  await instance.shutdownAll();
}

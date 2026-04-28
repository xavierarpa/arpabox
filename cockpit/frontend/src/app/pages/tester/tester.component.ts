import {
  Component, ChangeDetectionStrategy, OnInit, inject, signal, computed,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatChipsModule } from '@angular/material/chips';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';

import { ApiService, BacktestConfigResponse, BacktestRun } from '../../core/api.service';

type RunMode = 'manual' | 'bot' | 'agent' | 'ml';
type RunRangeMode = 'count' | 'period' | 'dates';
type RunPhase = 'config' | 'running' | 'done' | 'error';

interface ModeOption {
  id: RunMode;
  label: string;
  description: string;
  icon: string;
  enabled: boolean;
  badge?: string;
}

/**
 * Bars-per-day per timeframe — used by the range-to-count converter.
 * Mirrors the heuristic in `cockpit/backend/src/api/simulator.ts` (`TF_TO_YAHOO`).
 * Keep these two tables in sync.
 */
const TIMEFRAME_BARS_PER_DAY: Record<string, number> = {
  '1m': 1440, '5m': 288, '15m': 96, '30m': 48,
  '1H': 24, '4H': 6, '1D': 1, '1W': 1 / 7,
};

@Component({
  selector: 'app-tester',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule, FormsModule, RouterLink,
    MatCardModule, MatButtonModule, MatIconModule,
    MatFormFieldModule, MatSelectModule, MatInputModule,
    MatChipsModule, MatProgressBarModule, MatTooltipModule,
  ],
  template: `
    <div class="page-header">
      <h1>Tester</h1>
      <p class="subtitle">
        Unified entry for Manual replays and Bot backtests.
        See <code>docs/planning/BACKTEST_SIMULATOR_UNIFICATION.md</code> for the full plan.
      </p>
    </div>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (phase() === 'config' && !loading()) {
      <!-- Step 1 — Mode -->
      <section class="step">
        <h2><span class="step-num">1</span> Mode</h2>
        <div class="mode-grid">
          @for (m of modes; track m.id) {
            <button class="mode-card"
                    [class.selected]="mode() === m.id"
                    [class.disabled]="!m.enabled"
                    [disabled]="!m.enabled"
                    (click)="selectMode(m.id)">
              <mat-icon>{{ m.icon }}</mat-icon>
              <strong>{{ m.label }}</strong>
              @if (m.badge) { <span class="badge">{{ m.badge }}</span> }
              <small>{{ m.description }}</small>
            </button>
          }
        </div>
      </section>

      <!-- Step 2 — Source -->
      <section class="step">
        <h2><span class="step-num">2</span> Data Source</h2>
        <mat-chip-listbox
          [ngModel]="source()"
          (ngModelChange)="selectSource($event)"
          hideSingleSelectionIndicator>
          @for (s of sources(); track s.id) {
            <mat-chip-option [value]="s.id" [disabled]="!s.enabled || !sourceAllowedForMode(s.id)">
              {{ s.label }}
              @if (!s.enabled || !sourceAllowedForMode(s.id)) { <small> · n/a</small> }
            </mat-chip-option>
          }
        </mat-chip-listbox>
      </section>

      <!-- Step 3 — Instruments -->
      <section class="step">
        <h2><span class="step-num">3</span> Instruments</h2>
        <p class="hint">
          @if (mode() === 'manual') { Manual mode allows one instrument. }
          @else { Pick one or more instruments. }
        </p>
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>{{ mode() === 'manual' ? 'Symbol' : 'Symbols' }}</mat-label>
          @if (mode() === 'manual') {
            <mat-select
              [ngModel]="symbolSingle()"
              (ngModelChange)="symbolSingle.set($event)">
              @for (sym of availableSymbols(); track sym.symbol) {
                <mat-option [value]="sym.symbol">{{ sym.label }}</mat-option>
              }
            </mat-select>
          } @else {
            <mat-select
              [ngModel]="symbolMulti()"
              (ngModelChange)="symbolMulti.set($event)"
              multiple>
              @for (sym of availableSymbols(); track sym.symbol) {
                <mat-option [value]="sym.symbol">{{ sym.label }}</mat-option>
              }
            </mat-select>
          }
        </mat-form-field>
      </section>

      <!-- Step 4 — Metadata -->
      <section class="step">
        <h2><span class="step-num">4</span> Metadata</h2>
        <div class="meta-grid">
          <mat-form-field appearance="outline">
            <mat-label>Timeframe</mat-label>
            <mat-select
              [ngModel]="timeframe()"
              (ngModelChange)="timeframe.set($event)">
              @for (tf of timeframes(); track tf) {
                <mat-option [value]="tf">{{ tf }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Range mode</mat-label>
            <mat-select
              [ngModel]="rangeMode()"
              (ngModelChange)="rangeMode.set($event)">
              <mat-option value="count">Last N candles</mat-option>
              <mat-option value="period">Period</mat-option>
              <mat-option value="dates">Date range</mat-option>
            </mat-select>
          </mat-form-field>

          @switch (rangeMode()) {
            @case ('count') {
              <mat-form-field appearance="outline">
                <mat-label>Count</mat-label>
                <input matInput type="number"
                  [ngModel]="count()"
                  (ngModelChange)="count.set(+$event)"
                  min="100" max="50000">
              </mat-form-field>
            }
            @case ('period') {
              <mat-form-field appearance="outline">
                <mat-label>Period</mat-label>
                <mat-select
                  [ngModel]="rangePeriod()"
                  (ngModelChange)="rangePeriod.set($event)">
                  @for (p of rangePeriods(); track p) {
                    <mat-option [value]="p">{{ p }}</mat-option>
                  }
                </mat-select>
              </mat-form-field>
            }
            @case ('dates') {
              <mat-form-field appearance="outline">
                <mat-label>Start (YYYY-MM-DD)</mat-label>
                <input matInput
                  [ngModel]="startDate()"
                  (ngModelChange)="startDate.set($event)">
              </mat-form-field>
              <mat-form-field appearance="outline">
                <mat-label>End (YYYY-MM-DD)</mat-label>
                <input matInput
                  [ngModel]="endDate()"
                  (ngModelChange)="endDate.set($event)">
              </mat-form-field>
            }
          }

          <mat-form-field appearance="outline">
            <mat-label>Capital</mat-label>
            <input matInput type="number"
              [ngModel]="capital()"
              (ngModelChange)="capital.set(+$event)"
              min="100">
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Risk %</mat-label>
            <input matInput type="number"
              [ngModel]="riskPct()"
              (ngModelChange)="riskPct.set(+$event)"
              min="0.01" max="100" step="0.1">
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Max trades</mat-label>
            <input matInput type="number"
              [ngModel]="maxTrades()"
              (ngModelChange)="maxTrades.set(+$event)"
              min="1" max="100">
          </mat-form-field>

          <mat-form-field appearance="outline">
            <mat-label>Session</mat-label>
            <mat-select
              [ngModel]="session()"
              (ngModelChange)="session.set($event)">
              @for (s of sessions(); track s.value) {
                <mat-option [value]="s.value">{{ s.label }}</mat-option>
              }
            </mat-select>
          </mat-form-field>

          @if (mode() === 'bot') {
            <mat-form-field appearance="outline" class="span-2">
              <mat-label>Strategy script</mat-label>
              <mat-select
                [ngModel]="strategy()"
                (ngModelChange)="strategy.set($event)">
                @for (s of scripts(); track s) {
                  <mat-option [value]="s">{{ s }}</mat-option>
                }
              </mat-select>
            </mat-form-field>
          }
        </div>
      </section>

      <!-- Step 5 — Run -->
      <section class="step run-step">
        <h2><span class="step-num">5</span> Run</h2>
        <div class="summary-line">
          <span class="tag tag-mode">{{ mode() }}</span>
          <span class="tag">{{ source() }}</span>
          <span class="tag">{{ summarizedSymbols() }}</span>
          <span class="tag">{{ timeframe() }}</span>
          <span class="tag">{{ rangeSummary() }}</span>
          <span class="tag">\${{ capital() }}</span>
        </div>
        @if (validationError(); as err) {
          <div class="error-msg"><mat-icon>error</mat-icon> {{ err }}</div>
        }
        <button mat-raised-button color="primary" (click)="run()" [disabled]="!!validationError()">
          <mat-icon>play_arrow</mat-icon>
          Run {{ mode() }}
        </button>
      </section>
    }

    <!-- Step 6 — Running... -->
    @if (phase() === 'running') {
      <section class="step running-step">
        <h2><span class="step-num">6</span> Running...</h2>
        <p class="hint">{{ runningHint() }}</p>
        <mat-progress-bar mode="indeterminate" />
        @if (consoleOutput(); as out) {
          <pre class="console">{{ out }}</pre>
        }
      </section>
    }

    <!-- Steps 7 + 8 + 9 — Result actions -->
    @if (phase() === 'done') {
      <section class="step done-step">
        <h2><mat-icon class="ok">check_circle</mat-icon> Run finished</h2>
        @if (resultHint(); as h) { <p class="hint">{{ h }}</p> }
        @if (consoleOutput(); as out) {
          <pre class="console">{{ out }}</pre>
        }
        <div class="actions">
          @if (mode() === 'bot' && savedRun(); as run) {
            <a mat-raised-button color="primary"
               [routerLink]="['/logs', run.platform, run.id, 'report']">
              <mat-icon>bar_chart</mat-icon> Open Report
            </a>
            <a mat-stroked-button
               [routerLink]="['/logs', run.platform, run.id, 'tradeviewer']">
              <mat-icon>candlestick_chart</mat-icon> Open Chart
            </a>
            <a mat-stroked-button routerLink="/logs">
              <mat-icon>list</mat-icon> All logs
            </a>
          }
          <button mat-stroked-button (click)="reset()">
            <mat-icon>refresh</mat-icon> New run
          </button>
        </div>
      </section>
    }

    @if (phase() === 'error') {
      <section class="step error-step">
        <h2><mat-icon class="loss">error</mat-icon> Run failed</h2>
        <pre class="console">{{ errorMsg() }}</pre>
        <div class="actions">
          <a mat-stroked-button routerLink="/logs">
            <mat-icon>list</mat-icon> Open Logs
          </a>
          <button mat-stroked-button (click)="reset()">
            <mat-icon>refresh</mat-icon> New run
          </button>
        </div>
      </section>
    }
  `,
  styles: `
    :host { display: block; }
    .page-header { margin-bottom: 24px; }
    .page-header h1 { margin: 0 0 4px; font-size: 24px; font-weight: 600; }
    .page-header .subtitle { margin: 0; color: var(--ab-text-secondary); font-size: 13px; }
    .page-header code { font-size: 12px; opacity: 0.85; }
    .step {
      background: var(--ab-surface, rgba(255,255,255,0.03));
      border: 1px solid var(--ab-border, rgba(255,255,255,0.1));
      border-radius: 8px;
      padding: 20px;
      margin-bottom: 16px;
    }
    .step h2 {
      margin: 0 0 16px; font-size: 16px; font-weight: 500;
      display: flex; align-items: center; gap: 10px;
    }
    .step-num {
      display: inline-flex; align-items: center; justify-content: center;
      width: 28px; height: 28px; border-radius: 50%;
      background: var(--ab-accent, #6366f1); color: white;
      font-size: 13px; font-weight: 600;
    }
    .hint { color: var(--ab-text-secondary); font-size: 13px; margin: 0 0 12px; }
    .mode-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px;
    }
    .mode-card {
      display: flex; flex-direction: column; align-items: flex-start; gap: 6px;
      padding: 14px; border-radius: 8px; cursor: pointer;
      background: rgba(255,255,255,0.02);
      border: 1px solid var(--ab-border, rgba(255,255,255,0.12));
      color: inherit; text-align: left; font: inherit;
      transition: border-color 120ms, background 120ms;
    }
    .mode-card:hover:not(.disabled) { border-color: var(--ab-accent, #6366f1); }
    .mode-card.selected { border-color: var(--ab-accent, #6366f1); background: rgba(99,102,241,0.08); }
    .mode-card.disabled { opacity: 0.4; cursor: not-allowed; }
    .mode-card mat-icon { font-size: 22px; width: 22px; height: 22px; color: var(--ab-accent, #6366f1); }
    .mode-card strong { font-size: 14px; }
    .mode-card small { font-size: 12px; color: var(--ab-text-secondary); }
    .mode-card .badge {
      font-size: 10px; padding: 1px 6px; border-radius: 6px;
      background: rgba(255,167,38,0.2); color: #ffb74d; text-transform: uppercase;
    }
    .full-width { width: 100%; max-width: 480px; }
    .meta-grid {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px;
    }
    .meta-grid .span-2 { grid-column: span 2; }
    .summary-line { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px; }
    .tag {
      font-size: 12px; padding: 3px 8px; border-radius: 4px;
      background: rgba(255,255,255,0.06); color: var(--ab-text-secondary);
    }
    .tag-mode { background: rgba(99,102,241,0.18); color: #a5a8f8; text-transform: uppercase; }
    .error-msg {
      display: flex; align-items: center; gap: 8px;
      color: var(--ab-loss, #ef5350); margin-bottom: 12px; font-size: 13px;
    }
    .console {
      background: rgba(0,0,0,0.4);
      padding: 12px; border-radius: 6px;
      font-family: 'Consolas', 'Courier New', monospace;
      font-size: 12px; max-height: 320px; overflow: auto;
      white-space: pre-wrap; margin: 12px 0;
    }
    .actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 12px; }
    .ok { color: var(--ab-profit, #4caf50); margin-right: 6px; }
    .loss { color: var(--ab-loss, #ef5350); margin-right: 6px; }
  `,
})
export class TesterComponent implements OnInit {
  private api = inject(ApiService);
  private router = inject(Router);

  protected loading = signal(true);
  protected phase = signal<RunPhase>('config');

  // Step 1 — mode
  protected mode = signal<RunMode>('manual');
  protected modes: ModeOption[] = [
    { id: 'manual', label: 'Manual', description: 'Click trades on the chart',
      icon: 'mouse', enabled: true },
    { id: 'bot', label: 'Bot', description: 'Pine strategy script',
      icon: 'smart_toy', enabled: true },
    { id: 'agent', label: 'Agent', description: 'LLM decides per bar',
      icon: 'psychology', enabled: false, badge: 'Soon' },
    { id: 'ml', label: 'Machine Learning', description: 'Trained model',
      icon: 'memory', enabled: false, badge: 'Soon' },
  ];

  // Step 2 — source
  protected source = signal<string>('yahoo');

  // Step 3 — instruments
  protected symbolSingle = signal<string>('');
  protected symbolMulti = signal<string[]>([]);

  // Step 4 — metadata
  protected timeframe = signal('1H');
  protected rangeMode = signal<RunRangeMode>('count');
  protected count = signal(1000);
  protected rangePeriod = signal('1y');
  protected startDate = signal('');
  protected endDate = signal('');
  protected capital = signal(10_000);
  protected riskPct = signal(1);
  protected maxTrades = signal(3);
  protected session = signal('always');
  protected strategy = signal('');

  // Step 6+ state
  protected runningHint = signal('Starting…');
  protected resultHint = signal('');
  protected consoleOutput = signal('');
  protected errorMsg = signal('');
  protected savedRun = signal<{ platform: string; id: string } | null>(null);

  // Backend config
  private config = signal<BacktestConfigResponse | null>(null);

  protected sources = computed(() => this.config()?.sources ?? []);
  protected timeframes = computed(() => this.config()?.timeframes ?? ['1m', '5m', '15m', '30m', '1H', '4H', '1D', '1W']);
  protected sessions = computed(() => this.config()?.sessions ?? [{ value: 'always', label: 'Always' }]);
  protected scripts = computed(() => this.config()?.scripts ?? []);
  protected rangePeriods = computed(() => this.config()?.range_periods ?? ['1mo', '3mo', '6mo', '1y', '2y', '5y']);
  protected availableSymbols = computed(() => this.config()?.symbols?.[this.source()] ?? []);

  protected summarizedSymbols = computed(() => {
    const syms = this.finalSymbols();
    if (syms.length === 0) return '(none)';
    if (syms.length === 1) return syms[0];
    return `${syms.length} symbols`;
  });

  protected rangeSummary = computed(() => {
    switch (this.rangeMode()) {
      case 'count': return `last ${this.count()}`;
      case 'period': return this.rangePeriod();
      case 'dates': return `${this.startDate() || '?'} → ${this.endDate() || '?'}`;
    }
  });

  protected validationError = computed<string | null>(() => {
    const m = this.mode();
    if (!this.modes.find(x => x.id === m)?.enabled) return 'Selected mode is not yet available';
    if (this.finalSymbols().length === 0) return 'Pick at least one instrument';
    if (m === 'manual' && this.finalSymbols().length > 1) return 'Manual mode allows only one instrument';
    if (m === 'bot' && !this.strategy()) return 'Pick a strategy script for Bot mode';
    if (this.rangeMode() === 'dates') {
      const start = this.startDate();
      const end = this.endDate();
      if (!start || !end) return 'Provide start and end dates';
      const re = /^\d{4}-\d{2}-\d{2}$/;
      if (!re.test(start) || !re.test(end)) return 'Dates must use YYYY-MM-DD format';
      // Reject impossible calendar values (Date parses '2026-13-40' as NaN).
      const startMs = Date.parse(start);
      const endMs = Date.parse(end);
      if (Number.isNaN(startMs) || Number.isNaN(endMs)) return 'Dates contain invalid calendar values';
      if (startMs > endMs) return 'Start date must be on or before end date';
    }
    return null;
  });

  protected finalSymbols = computed(() =>
    this.mode() === 'manual'
      ? (this.symbolSingle() ? [this.symbolSingle()] : [])
      : this.symbolMulti(),
  );

  ngOnInit(): void {
    // Reuse backtest config (sources, symbols, timeframes, scripts, sessions).
    this.api.getBacktestConfig().subscribe({
      next: (cfg) => {
        this.config.set(cfg);
        this.applyDefaults(cfg);
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMsg.set(err?.message ?? 'Failed to load config');
        this.loading.set(false);
      },
    });
  }

  protected selectMode(id: RunMode): void {
    if (!this.modes.find(m => m.id === id)?.enabled) return;
    this.mode.set(id);

    // Bridge the symbol picker between cardinalities so the user doesn't lose
    // their pick when they flip mode:
    //   bot/agent/ml → manual : keep the first multi-symbol as the single one.
    //   manual → bot/agent/ml : seed the multi-list with the single one.
    if (id === 'manual' && this.symbolMulti().length > 0 && !this.symbolSingle()) {
      this.symbolSingle.set(this.symbolMulti()[0]);
    } else if (id !== 'manual' && this.symbolSingle() && this.symbolMulti().length === 0) {
      this.symbolMulti.set([this.symbolSingle()]);
    }

    // If the current source is no longer allowed for this mode, switch to the
    // first source that is both enabled and allowed. selectSource() also
    // resets the symbol pickers, so the user is forced to re-pick.
    if (!this.sourceAllowedForMode(this.source())) {
      const fallback = this.sources().find(
        s => s.enabled && this.sourceAllowedForMode(s.id),
      );
      if (fallback) {
        this.selectSource(fallback.id);
      } else {
        // No allowed source — clear the picker so validationError() flags it
        // instead of silently leaving the previous selection in place.
        this.symbolSingle.set('');
        this.symbolMulti.set([]);
      }
    }
  }

  protected selectSource(id: string): void {
    if (!id || id === this.source()) return;
    const opt = this.sources().find(s => s.id === id);
    if (!opt?.enabled || !this.sourceAllowedForMode(id)) return;
    this.source.set(id);
    // Symbol catalogues differ per source: reset the picker so the user
    // sees the new list and the validation flags “pick one” again.
    this.symbolSingle.set('');
    this.symbolMulti.set([]);
  }

  protected sourceAllowedForMode(srcId: string): boolean {
    // Bot mode currently only supports yahoo (TS runner). Manual supports etoro + yahoo.
    if (this.mode() === 'bot') return srcId === 'yahoo';
    return true;
  }

  protected run(): void {
    if (this.validationError()) return;
    // Guard against double-clicks while a previous run is still in flight
    // (the manual handoff fires a navigate, the bot path waits for HTTP).
    if (this.phase() === 'running') return;
    // Clear stale state from the prior run so a successful retry doesn't keep
    // showing the previous error or stdout.
    this.consoleOutput.set('');
    this.errorMsg.set('');
    this.savedRun.set(null);
    this.resultHint.set('');
    if (this.mode() === 'manual') return this.runManual();
    if (this.mode() === 'bot') return this.runBot();
  }

  /** Step 6+ for Manual: hand off to /simulator with prefilled query params. */
  private runManual(): void {
    // Move into the running phase so the Run button disables (Step 5 disables
    // when validationError() is set; we drive that and the spinner via phase).
    this.phase.set('running');
    this.runningHint.set('Opening simulator…');
    this.router.navigate(['/simulator'], {
      queryParams: {
        source: this.source(),
        symbol: this.finalSymbols()[0],
        timeframe: this.timeframe(),
        // Send the literal count plus the chosen range so the Simulator can
        // render the correct slice. The backend simulator caps at 5000 candles,
        // so we derive an effective count up-front to stay within budget.
        count: this.effectiveCount(),
        range_mode: this.rangeMode(),
        range_period: this.rangePeriod(),
        range_start: this.startDate(),
        range_end: this.endDate(),
        capital: this.capital(),
        risk_pct: this.riskPct(),
        max_trades: this.maxTrades(),
        session: this.session(),
        autorun: 1,
      },
    });
  }

  /**
   * Derive the candle count from the active range mode.
   *
   *  - count  : the user's literal number.
   *  - period : `<n><d|w|mo|m|y>` × barsPerDay heuristic.
   *  - dates  : (endDate − startDate) days × barsPerDay heuristic.
   *
   * The simulator backend caps the request at 5000 candles, so we clamp here.
   */
  private effectiveCount(): number {
    const tf = this.timeframe();
    const barsPerDay = TIMEFRAME_BARS_PER_DAY[tf] ?? 24;
    const cap = (n: number) => Math.min(Math.max(Math.round(n), 100), 5000);

    if (this.rangeMode() === 'count') return cap(this.count());

    if (this.rangeMode() === 'period') {
      const m = /^(\d+)(d|w|mo|m|y)$/i.exec(this.rangePeriod().trim());
      if (!m) return cap(this.count());
      const n = Number(m[1]);
      const unit = m[2].toLowerCase();
      const days = unit === 'd' ? n
                 : unit === 'w' ? n * 7
                 : unit === 'mo' ? n * 30
                 : unit === 'm'  ? n * 30   // ambiguous "1m" treated as month here
                 : unit === 'y'  ? n * 365
                 : n;
      return cap(days * barsPerDay);
    }

    // dates
    const startMs = Date.parse(this.startDate());
    const endMs = Date.parse(this.endDate());
    if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) return cap(this.count());
    const days = (endMs - startMs) / (1000 * 60 * 60 * 24);
    return cap(days * barsPerDay);
  }

  /** Step 6+ for Bot: call /backtest/run, then locate the produced run on /logs. */
  private runBot(): void {
    this.phase.set('running');
    this.runningHint.set(`Running ${this.strategy()} on ${this.summarizedSymbols()}…`);
    this.consoleOutput.set('');

    this.api.runBacktest({
      source: this.source(),
      symbols: this.finalSymbols(),
      strategy: this.strategy(),
      period: this.timeframe(),
      range_mode: this.rangeMode(),
      count: this.count(),
      range_period: this.rangePeriod(),
      range_start: this.startDate(),
      range_end: this.endDate(),
      capital: this.capital(),
      risk_pct: this.riskPct() / 100,
      max_trades: this.maxTrades(),
      session: this.session(),
      use_cache: true,
    }).subscribe({
      next: (res) => {
        this.consoleOutput.set([res.stdout, res.stderr].filter(Boolean).join('\n').trim());
        if (res.exit_code !== 0) {
          this.errorMsg.set(res.stderr || 'Backtest exited with non-zero code');
          this.phase.set('error');
          return;
        }
        // Prefer the runId reported by the backend (parsed from the runner's stdout).
        // Fall back to scanning /logs only if the runner did not emit it (older builds).
        if (res.runId) {
          const platform = res.platform ?? 'tradingview';
          this.savedRun.set({ platform, id: res.runId });
          this.resultHint.set(`Saved as ${platform}/${res.runId}.`);
          this.phase.set('done');
          return;
        }
        this.locateLatestRun();
      },
      error: (err) => {
        this.errorMsg.set(err?.error?.error ?? err?.message ?? 'Backtest request failed');
        this.phase.set('error');
      },
    });
  }

  private locateLatestRun(): void {
    this.runningHint.set('Locating saved report…');
    this.api.getBacktests().subscribe({
      next: (runs: BacktestRun[]) => {
        // Pick the newest run on the platform we expect (tradingview).
        const candidates = runs.filter(r => r.platform === 'tradingview');
        const latest = candidates[0] ?? runs[0];
        if (!latest) {
          this.errorMsg.set('Backtest finished but no run folder was found under logs/.');
          this.phase.set('error');
          return;
        }
        this.savedRun.set({ platform: latest.platform, id: latest.id });
        this.resultHint.set(`Saved as ${latest.platform}/${latest.id}.`);
        this.phase.set('done');
      },
      error: () => {
        this.errorMsg.set('Backtest finished but the logs listing failed.');
        this.phase.set('error');
      },
    });
  }

  protected reset(): void {
    this.phase.set('config');
    this.consoleOutput.set('');
    this.errorMsg.set('');
    this.savedRun.set(null);
    this.resultHint.set('');
  }

  private applyDefaults(cfg: BacktestConfigResponse): void {
    const d = cfg.defaults ?? {};
    const requested = (d['source'] as string) ?? 'yahoo';
    const opt = cfg.sources.find(s => s.id === requested);
    const src = opt?.enabled && this.sourceAllowedForMode(requested)
      ? requested
      : (cfg.sources.find(s => s.enabled && this.sourceAllowedForMode(s.id))?.id ?? 'yahoo');
    this.source.set(src);

    this.timeframe.set((d['period'] as string) ?? '1H');
    this.count.set((d['count'] as number) ?? 1000);
    this.capital.set((d['capital'] as number) ?? 10_000);
    this.riskPct.set(((d['risk_pct'] as number) ?? 0.01) * 100);
    this.maxTrades.set((d['max_trades'] as number) ?? 3);
    this.session.set((d['session'] as string) ?? 'always');

    // Pick the first available script as default for Bot mode.
    if (cfg.scripts.length > 0) {
      this.strategy.set(cfg.scripts[0]);
    }
  }
}

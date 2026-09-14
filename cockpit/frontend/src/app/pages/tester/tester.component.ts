import {
  Component, ChangeDetectionStrategy, OnInit, inject, signal, computed, effect, Injector,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatChipsModule } from '@angular/material/chips';
import { MatCheckboxModule } from '@angular/material/checkbox';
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
  /** Tooltip shown on the card. Useful to explain why disabled modes need to wait. */
  help?: string;
}

type InstrumentOption = BacktestConfigResponse['symbols'][string][number];

interface InstrumentGroupOption {
  value: string;
  label: string;
  count: number;
}

const ALL_INSTRUMENT_GROUP = '__all';
const EMPTY_INSTRUMENT_GROUP = '__empty';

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
    MatChipsModule, MatCheckboxModule, MatProgressBarModule, MatTooltipModule,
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
      <div class="loading-placeholder">
        <mat-progress-bar mode="indeterminate" />
        <p class="hint">Loading Tester config…</p>
      </div>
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
                    [matTooltip]="m.help ?? ''"
                    matTooltipPosition="above"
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
        <div class="instrument-picker">
          <div class="instrument-toolbar">
            <mat-form-field appearance="outline" class="instrument-search">
              <mat-label>Search instruments</mat-label>
              <mat-icon matPrefix>search</mat-icon>
              <input matInput
                [ngModel]="instrumentQuery()"
                (ngModelChange)="instrumentQuery.set($event)">
              @if (instrumentQuery()) {
                <button mat-icon-button matSuffix type="button"
                        aria-label="Clear search"
                        (click)="instrumentQuery.set('')">
                  <mat-icon>close</mat-icon>
                </button>
              }
            </mat-form-field>

            <div class="instrument-actions">
              <span class="instrument-count">
                <strong>{{ selectedInstrumentCount() }}</strong>
                <small>{{ mode() === 'manual' ? 'selected' : 'selected' }}</small>
              </span>
              @if (mode() !== 'manual') {
                <button mat-stroked-button type="button"
                        (click)="selectVisibleInstruments()"
                        [disabled]="filteredSymbols().length === 0">
                  <mat-icon>playlist_add_check</mat-icon>
                  Select visible
                </button>
              }
              <button mat-stroked-button type="button"
                      (click)="clearInstruments()"
                      [disabled]="selectedInstrumentCount() === 0">
                <mat-icon>backspace</mat-icon>
                Clear
              </button>
            </div>
          </div>

          @if (instrumentGroups().length > 0) {
            <mat-chip-listbox class="instrument-groups"
              [ngModel]="instrumentGroup()"
              (ngModelChange)="setInstrumentGroup($event)"
              hideSingleSelectionIndicator>
              <mat-chip-option [value]="allInstrumentGroupValue">
                All {{ availableSymbols().length }}
              </mat-chip-option>
              @for (group of instrumentGroups(); track group.value) {
                <mat-chip-option [value]="group.value">
                  {{ group.label }} {{ group.count }}
                </mat-chip-option>
              }
            </mat-chip-listbox>
          }

          @if (selectedSymbolOptions().length > 0) {
            <div class="selected-instruments" aria-label="Selected instruments">
              @for (sym of selectedSymbolOptions(); track sym.symbol) {
                <button type="button" class="selected-instrument"
                        (click)="removeInstrument(sym.symbol)">
                  <span>{{ sym.label }}</span>
                  <mat-icon>close</mat-icon>
                </button>
              }
            </div>
          }

          <div class="instrument-list" role="listbox" [attr.aria-multiselectable]="mode() !== 'manual'">
            @for (sym of filteredSymbols(); track sym.symbol) {
              <button type="button" class="instrument-row"
                      role="option"
                      [class.selected]="selectedSymbolSet().has(sym.symbol)"
                      [attr.aria-selected]="selectedSymbolSet().has(sym.symbol)"
                      (click)="toggleInstrument(sym.symbol)">
                @if (mode() === 'manual') {
                  <mat-icon class="row-check">
                    {{ selectedSymbolSet().has(sym.symbol) ? 'radio_button_checked' : 'radio_button_unchecked' }}
                  </mat-icon>
                } @else {
                  <mat-checkbox
                    [checked]="selectedSymbolSet().has(sym.symbol)"
                    (click)="$event.stopPropagation()"
                    (change)="toggleInstrument(sym.symbol)" />
                }
                <span class="instrument-main">
                  <strong>{{ sym.symbol }}</strong>
                  <small>{{ sym.label }}</small>
                </span>
                @if (sym.group) {
                  <span class="instrument-group-label">{{ sym.group }}</span>
                }
              </button>
            } @empty {
              <div class="empty-instruments">
                <mat-icon>search_off</mat-icon>
                <span>No instruments found</span>
              </div>
            }
          </div>
        </div>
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
          @if (mode() === 'bot' && strategy()) {
            <span class="tag tag-strategy">{{ strategy() }}</span>
          }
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
        @if (progressTotal() > 0) {
          <mat-progress-bar mode="determinate" [value]="progressPct()" />
          <p class="hint progress-label">{{ progressCurrent() }} / {{ progressTotal() }} ({{ progressPct() }}%)</p>
        } @else {
          <mat-progress-bar mode="indeterminate" />
        }
        @if (mode() === 'bot') {
          <div class="actions">
            <button mat-stroked-button color="warn" (click)="cancelRun()">
              <mat-icon>cancel</mat-icon>
              Cancel
            </button>
          </div>
        }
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
          <button mat-stroked-button (click)="rerun()" [disabled]="!!validationError()"
                  matTooltip="Re-run with the same params">
            <mat-icon>replay</mat-icon> Re-run
          </button>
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
    .instrument-picker {
      display: grid;
      gap: 12px;
      max-width: 980px;
    }
    .instrument-toolbar {
      display: grid;
      grid-template-columns: minmax(240px, 1fr) auto;
      gap: 12px;
      align-items: start;
    }
    .instrument-search { width: 100%; }
    .instrument-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      min-height: 56px;
      flex-wrap: wrap;
    }
    .instrument-actions button { white-space: nowrap; }
    .instrument-count {
      display: inline-flex;
      align-items: baseline;
      gap: 6px;
      padding: 6px 10px;
      border-radius: 6px;
      background: rgba(255,255,255,0.05);
      color: var(--ab-text-secondary);
      min-height: 36px;
    }
    .instrument-count strong { color: var(--ab-text); font-size: 16px; }
    .instrument-count small { font-size: 12px; }
    .instrument-groups {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .selected-instruments {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      min-height: 28px;
      max-height: 82px;
      overflow: auto;
      padding-right: 4px;
    }
    .selected-instrument {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      max-width: min(100%, 280px);
      padding: 5px 8px;
      border-radius: 6px;
      border: 1px solid rgba(76,175,80,0.38);
      background: rgba(76,175,80,0.12);
      color: #b7e4bd;
      font: inherit;
      font-size: 12px;
      cursor: pointer;
    }
    .selected-instrument span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .selected-instrument mat-icon { font-size: 16px; width: 16px; height: 16px; flex: 0 0 auto; }
    .instrument-list {
      display: grid;
      gap: 6px;
      max-height: 340px;
      overflow: auto;
      padding: 4px;
      border: 1px solid var(--ab-border, rgba(255,255,255,0.1));
      border-radius: 8px;
      background: rgba(0,0,0,0.18);
    }
    .instrument-row {
      display: grid;
      grid-template-columns: 28px minmax(0, 1fr) auto;
      align-items: center;
      gap: 10px;
      min-height: 52px;
      padding: 8px 10px;
      border: 1px solid transparent;
      border-radius: 7px;
      background: rgba(255,255,255,0.02);
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .instrument-row:hover { background: rgba(255,255,255,0.05); border-color: rgba(148,163,184,0.32); }
    .instrument-row.selected { background: rgba(59,130,246,0.12); border-color: rgba(147,197,253,0.62); }
    .instrument-main { display: grid; gap: 2px; min-width: 0; }
    .instrument-main strong,
    .instrument-main small {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .instrument-main strong { font-size: 13px; font-weight: 600; }
    .instrument-main small { color: var(--ab-text-secondary); font-size: 12px; }
    .instrument-group-label {
      max-width: 150px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      padding: 3px 7px;
      border-radius: 5px;
      background: rgba(255,255,255,0.06);
      color: var(--ab-text-secondary);
      font-size: 11px;
    }
    .row-check { color: #93c5fd; }
    .empty-instruments {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-height: 96px;
      color: var(--ab-text-secondary);
      font-size: 13px;
    }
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
    .tag-strategy { background: rgba(76,175,80,0.18); color: #a5d6a7; }
    .loading-placeholder { display: flex; flex-direction: column; gap: 8px; padding: 24px 0; }
    .loading-placeholder .hint { text-align: center; margin: 0; }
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
    @media (max-width: 760px) {
      .instrument-toolbar { grid-template-columns: 1fr; }
      .instrument-actions { justify-content: flex-start; min-height: 0; }
      .instrument-row { grid-template-columns: 28px minmax(0, 1fr); }
      .instrument-group-label { grid-column: 2; justify-self: start; max-width: 100%; }
    }
  `,
})
export class TesterComponent implements OnInit {
  private api = inject(ApiService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private injector = inject(Injector);
  protected readonly allInstrumentGroupValue = ALL_INSTRUMENT_GROUP;

  /** localStorage key for form persistence — bump suffix when the schema changes. */
  private static readonly STORAGE_KEY = 'arpabox.tester.form.v1';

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
      icon: 'psychology', enabled: false, badge: 'Not implemented',
      help: 'Unavailable: requires an LLM provider, prompt template and a validated decision endpoint.' },
    { id: 'ml', label: 'Machine Learning', description: 'Trained model',
      icon: 'memory', enabled: false, badge: 'Not implemented',
      help: 'Unavailable: requires a trained model, an artifact picker and a validated inference endpoint.' },
  ];

  // Step 2 — source
  protected source = signal<string>('yahoo');

  // Step 3 — instruments
  protected symbolSingle = signal<string>('');
  protected symbolMulti = signal<string[]>([]);
  protected instrumentQuery = signal('');
  protected instrumentGroup = signal(ALL_INSTRUMENT_GROUP);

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

  // Streaming state for the running phase (driven by SSE).
  protected progressCurrent = signal(0);
  protected progressTotal = signal(0);
  /** Computed percentage 0-100 for <mat-progress-bar mode="determinate">. */
  protected progressPct = computed(() => {
    const t = this.progressTotal();
    if (t <= 0) return 0;
    return Math.min(100, Math.round((this.progressCurrent() / t) * 100));
  });
  /** Active EventSource for SSE — kept so we can close it on cancel/done. */
  private runStream: EventSource | null = null;
  private runStreamRunId: string | null = null;

  // Backend config
  private config = signal<BacktestConfigResponse | null>(null);

  protected sources = computed(() => this.config()?.sources ?? []);
  protected timeframes = computed(() => this.config()?.timeframes ?? ['1m', '5m', '15m', '30m', '1H', '4H', '1D', '1W']);
  protected sessions = computed(() => this.config()?.sessions ?? [{ value: 'always', label: 'Always' }]);
  protected scripts = computed(() => this.config()?.scripts ?? []);
  protected rangePeriods = computed(() => this.config()?.range_periods ?? ['1mo', '3mo', '6mo', '1y', '2y', '5y']);
  protected availableSymbols = computed(() => this.config()?.symbols?.[this.source()] ?? []);
  protected selectedSymbolSet = computed(() => new Set(this.finalSymbols()));
  protected selectedInstrumentCount = computed(() => this.finalSymbols().length);
  protected instrumentGroups = computed<InstrumentGroupOption[]>(() => {
    const counts = new Map<string, InstrumentGroupOption>();
    for (const sym of this.availableSymbols()) {
      const raw = sym.group?.trim() || '';
      const value = raw ? raw : EMPTY_INSTRUMENT_GROUP;
      const existing = counts.get(value);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(value, { value, label: raw || 'Other', count: 1 });
      }
    }
    return [...counts.values()].sort((a, b) => a.label.localeCompare(b.label));
  });
  protected filteredSymbols = computed(() => {
    const query = this.instrumentQuery().trim().toLowerCase();
    const group = this.instrumentGroup();
    return this.availableSymbols().filter((sym) => {
      const rawGroup = sym.group?.trim() || '';
      const groupValue = rawGroup ? rawGroup : EMPTY_INSTRUMENT_GROUP;
      const matchesGroup = group === ALL_INSTRUMENT_GROUP || groupValue === group;
      if (!matchesGroup) return false;
      if (!query) return true;
      return [sym.symbol, sym.label, rawGroup]
        .some(value => value.toLowerCase().includes(query));
    });
  });
  protected selectedSymbolOptions = computed<InstrumentOption[]>(() => {
    const bySymbol = new Map(this.availableSymbols().map(sym => [sym.symbol, sym]));
    return this.finalSymbols().map(symbol => bySymbol.get(symbol) ?? { symbol, label: symbol, group: '' });
  });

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
        // localStorage first (per-user remembered form), then query params win
        // (so a shared link always trumps prior local state).
        this.loadFromStorage();
        this.loadFromQueryParams();
        this.loading.set(false);
        // Begin syncing form state to URL + localStorage on every change.
        // Effect must be registered after the form has its final initial state
        // so we don't write a half-initialised snapshot to disk.
        this.startPersistenceEffect();
      },
      error: (err) => {
        this.errorMsg.set(err?.message ?? 'Failed to load config');
        this.loading.set(false);
      },
    });
  }

  /** Re-issue the same run with the current form state (used by Step 9 button). */
  protected rerun(): void {
    if (this.validationError()) return;
    this.run();
  }

  /**
   * Read shareable wizard params from the URL (`?mode=&source=&symbol=&tf=&strategy=`)
   * and apply them on top of whatever defaults / localStorage produced. Only applies
   * values that pass the same gates as user input (mode enabled, source allowed, etc.).
   */
  private loadFromQueryParams(): void {
    const qp = this.route.snapshot.queryParamMap;
    const m = qp.get('mode') as RunMode | null;
    if (m && this.modes.find(x => x.id === m)?.enabled) this.mode.set(m);

    const src = qp.get('source');
    if (src) {
      const opt = this.sources().find(s => s.id === src);
      if (opt?.enabled && this.sourceAllowedForMode(src)) this.source.set(src);
    }

    const sym = qp.get('symbol');
    if (sym) {
      // For multi-mode, allow comma-separated list.
      const list = sym.split(',').map(s => s.trim()).filter(Boolean);
      if (this.mode() === 'manual') this.symbolSingle.set(list[0] ?? '');
      else this.symbolMulti.set(list);
    }

    const tf = qp.get('tf');
    if (tf && this.timeframes().includes(tf)) this.timeframe.set(tf);

    const strat = qp.get('strategy');
    if (strat && this.scripts().includes(strat)) this.strategy.set(strat);
  }

  /**
   * Restore the full form snapshot from localStorage. Tolerates missing or
   * malformed entries silently — defaults from `applyDefaults()` remain in place.
   */
  private loadFromStorage(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const raw = localStorage.getItem(TesterComponent.STORAGE_KEY);
      if (!raw) return;
      const data = JSON.parse(raw) as Partial<{
        mode: RunMode; source: string;
        symbolSingle: string; symbolMulti: string[];
        timeframe: string; rangeMode: RunRangeMode;
        count: number; rangePeriod: string;
        startDate: string; endDate: string;
        capital: number; riskPct: number;
        maxTrades: number; session: string;
        strategy: string;
      }>;
      if (data.mode && this.modes.find(x => x.id === data.mode)?.enabled) this.mode.set(data.mode);
      if (data.source) {
        const opt = this.sources().find(s => s.id === data.source);
        if (opt?.enabled && this.sourceAllowedForMode(data.source)) this.source.set(data.source);
      }
      if (typeof data.symbolSingle === 'string') this.symbolSingle.set(data.symbolSingle);
      if (Array.isArray(data.symbolMulti)) this.symbolMulti.set(data.symbolMulti);
      if (data.timeframe && this.timeframes().includes(data.timeframe)) this.timeframe.set(data.timeframe);
      if (data.rangeMode === 'count' || data.rangeMode === 'period' || data.rangeMode === 'dates') this.rangeMode.set(data.rangeMode);
      if (Number.isFinite(data.count)) this.count.set(data.count!);
      if (data.rangePeriod) this.rangePeriod.set(data.rangePeriod);
      if (typeof data.startDate === 'string') this.startDate.set(data.startDate);
      if (typeof data.endDate === 'string') this.endDate.set(data.endDate);
      if (Number.isFinite(data.capital)) this.capital.set(data.capital!);
      if (Number.isFinite(data.riskPct)) this.riskPct.set(data.riskPct!);
      if (Number.isFinite(data.maxTrades)) this.maxTrades.set(data.maxTrades!);
      if (data.session) this.session.set(data.session);
      if (data.strategy && this.scripts().includes(data.strategy)) this.strategy.set(data.strategy);
    } catch { /* ignore corrupted storage */ }
  }

  /**
   * Register an `effect()` that mirrors the form into localStorage and the URL
   * (the latter limited to the shareable subset). Called once after init so the
   * first write reflects user intent, not a transient pre-load state.
   */
  private startPersistenceEffect(): void {
    effect(() => {
      // Snapshot every reactive form input.
      const snapshot = {
        mode: this.mode(),
        source: this.source(),
        symbolSingle: this.symbolSingle(),
        symbolMulti: this.symbolMulti(),
        timeframe: this.timeframe(),
        rangeMode: this.rangeMode(),
        count: this.count(),
        rangePeriod: this.rangePeriod(),
        startDate: this.startDate(),
        endDate: this.endDate(),
        capital: this.capital(),
        riskPct: this.riskPct(),
        maxTrades: this.maxTrades(),
        session: this.session(),
        strategy: this.strategy(),
      };
      try {
        localStorage.setItem(TesterComponent.STORAGE_KEY, JSON.stringify(snapshot));
      } catch { /* quota exceeded, etc. — ignore */ }

      // Mirror the shareable subset to the URL via replaceState so the back
      // button doesn't fill up with a history entry per keystroke.
      const symParam = this.mode() === 'manual'
        ? this.symbolSingle()
        : this.symbolMulti().join(',');
      const params: Record<string, string | null> = {
        mode: this.mode(),
        source: this.source(),
        tf: this.timeframe(),
        symbol: symParam || null,
        strategy: this.mode() === 'bot' && this.strategy() ? this.strategy() : null,
      };
      this.router.navigate([], {
        relativeTo: this.route,
        queryParams: params,
        queryParamsHandling: 'merge',
        replaceUrl: true,
      });
    }, { injector: this.injector });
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
    this.instrumentQuery.set('');
    this.instrumentGroup.set(ALL_INSTRUMENT_GROUP);
    // Symbol catalogues differ per source: reset the picker so the user
    // sees the new list and the validation flags “pick one” again.
    this.symbolSingle.set('');
    this.symbolMulti.set([]);
  }

  protected sourceAllowedForMode(_srcId: string): boolean {
    // All three sources (yahoo, etoro, mt5) now have a TS backtester. Manual
    // mode also accepts every source — the per-source range capabilities are
    // surfaced separately by `range_capabilities` from /backtest/config.
    return true;
  }

  protected setInstrumentGroup(value: string | null): void {
    this.instrumentGroup.set(value || ALL_INSTRUMENT_GROUP);
  }

  protected toggleInstrument(symbol: string): void {
    if (this.mode() === 'manual') {
      this.symbolSingle.set(symbol);
      return;
    }

    const selected = new Set(this.symbolMulti());
    if (selected.has(symbol)) selected.delete(symbol);
    else selected.add(symbol);
    this.symbolMulti.set([...selected]);
  }

  protected removeInstrument(symbol: string): void {
    if (this.mode() === 'manual') {
      if (this.symbolSingle() === symbol) this.symbolSingle.set('');
      return;
    }
    this.symbolMulti.set(this.symbolMulti().filter(item => item !== symbol));
  }

  protected clearInstruments(): void {
    this.symbolSingle.set('');
    this.symbolMulti.set([]);
  }

  protected selectVisibleInstruments(): void {
    if (this.mode() === 'manual') {
      const first = this.filteredSymbols()[0];
      if (first) this.symbolSingle.set(first.symbol);
      return;
    }

    const selected = new Set(this.symbolMulti());
    for (const sym of this.filteredSymbols()) selected.add(sym.symbol);
    this.symbolMulti.set([...selected]);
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
    this.progressCurrent.set(0);
    this.progressTotal.set(0);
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

  /** Step 6+ for Bot: start a streaming backtest run and follow it via SSE. */
  private runBot(): void {
    this.phase.set('running');
    this.runningHint.set(`Running ${this.strategy()} on ${this.summarizedSymbols()}…`);
    this.consoleOutput.set('');

    this.api.startBacktest({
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
      next: ({ runId, platform }) => {
        // Show the runId immediately so the user can navigate to /logs even
        // before the run finishes if they want to.
        this.savedRun.set({ platform, id: runId });
        this.attachRunStream(runId, platform);
      },
      error: (err) => {
        this.errorMsg.set(err?.error?.error ?? err?.message ?? 'Backtest request failed');
        this.phase.set('error');
      },
    });
  }

  /** Open an EventSource on the run's SSE endpoint and update UI state per event. */
  private attachRunStream(runId: string, platform: string): void {
    this.closeRunStream();

    const url = this.api.backtestStreamUrl(runId);
    const es = new EventSource(url);
    this.runStream = es;
    this.runStreamRunId = runId;

    const appendLog = (line: string) => {
      // Keep the console buffer bounded so very long runs don't lock up the DOM.
      const prev = this.consoleOutput();
      const next = prev ? `${prev}\n${line}` : line;
      const MAX = 200_000;
      this.consoleOutput.set(next.length > MAX ? next.slice(next.length - MAX) : next);
    };

    es.addEventListener('log', (e: MessageEvent<string>) => {
      try {
        const data = JSON.parse(e.data) as { stream: 'stdout' | 'stderr'; line: string };
        appendLog(data.line);
      } catch { /* ignore malformed event */ }
    });

    es.addEventListener('progress', (e: MessageEvent<string>) => {
      try {
        const data = JSON.parse(e.data) as { current: number; total: number; symbol?: string };
        this.progressCurrent.set(data.current);
        this.progressTotal.set(data.total);
        const symbolPart = data.symbol ? ` ${data.symbol}` : '';
        this.runningHint.set(`Running ${this.strategy()}${symbolPart} (${data.current}/${data.total})…`);
      } catch { /* ignore */ }
    });

    es.addEventListener('done', (e: MessageEvent<string>) => {
      try {
        const data = JSON.parse(e.data) as { exitCode: number; cancelled: boolean };
        this.closeRunStream();
        if (data.cancelled) {
          this.errorMsg.set('Run was cancelled.');
          this.phase.set('error');
          return;
        }
        if (data.exitCode !== 0) {
          this.errorMsg.set(`Backtest exited with code ${data.exitCode}.`);
          this.phase.set('error');
          return;
        }
        this.resultHint.set(`Saved as ${platform}/${runId}.`);
        this.phase.set('done');
      } catch {
        this.closeRunStream();
        this.phase.set('error');
        this.errorMsg.set('Malformed done event from backend.');
      }
    });

    es.onerror = () => {
      // EventSource auto-reconnects; only flag an error if we never finished.
      if (this.phase() === 'running' && this.runStream === es) {
        // Allow a brief grace period for the browser's automatic reconnect.
      }
    };
  }

  private closeRunStream(): void {
    if (this.runStream) {
      this.runStream.close();
      this.runStream = null;
    }
    this.runStreamRunId = null;
  }

  /** Cancel an in-flight bot run; the SSE 'done' event will finalize the UI. */
  protected cancelRun(): void {
    const runId = this.runStreamRunId ?? this.savedRun()?.id;
    if (!runId || this.phase() !== 'running') return;
    this.runningHint.set('Cancelling…');
    this.api.cancelBacktest(runId).subscribe({
      next: () => { /* wait for 'done' SSE event to switch phase */ },
      error: (err) => {
        this.errorMsg.set(err?.error?.error ?? err?.message ?? 'Cancel request failed');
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
    this.closeRunStream();
    this.phase.set('config');
    this.consoleOutput.set('');
    this.errorMsg.set('');
    this.savedRun.set(null);
    this.resultHint.set('');
    this.progressCurrent.set(0);
    this.progressTotal.set(0);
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

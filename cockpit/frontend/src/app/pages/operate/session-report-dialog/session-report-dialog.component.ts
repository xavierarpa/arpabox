import { Component, ChangeDetectionStrategy, DestroyRef, inject, signal, computed } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { DecimalPipe } from '@angular/common';
import { ChartConfiguration } from 'chart.js';
import { ApiService, OperateEvent, OperateSessionSummary } from '../../../core/api.service';
import { ChartCardComponent } from '../../../shared/components/chart-card/chart-card.component';

interface StatePoint {
  ts: number;
  realized: number;
  unrealized: number;
  equity: number;
}

export interface SessionReportDialogData {
  session: OperateSessionSummary;
}

const EQUITY_COLOR = '#4c8bf5';
const REALIZED_COLOR = '#ffffff';
const DRAWDOWN_COLOR = '#ef4444';
const SIGNAL_COLOR = '#22c55e';
const ORDER_COLOR = '#4c8bf5';

/**
 * Read-only dialog that fetches the events.jsonl for a session and renders
 * the same Chart.js stack used by Tester reports:
 *  - equity curve (realized + unrealized)
 *  - running drawdown
 *  - cumulative signal vs order count
 */
@Component({
  selector: 'app-session-report-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    DecimalPipe,
    ChartCardComponent,
  ],
  template: `
    <h2 mat-dialog-title class="report-title">
      <mat-icon>insights</mat-icon>
      Session report
    </h2>

    <mat-dialog-content class="content">
      <p class="strategy-file">{{ data.session.strategyFile }}</p>
      <p class="muted small">
        {{ data.session.status }} / {{ data.session.timeframe ?? 'Unknown timeframe' }} /
        {{ data.session.instruments.join(', ') }}
      </p>
      <p class="muted small">Account: {{ data.session.accountId }} / {{ data.session.environment || 'Unknown environment' }} / {{ data.session.accountCurrency || 'Unknown currency' }}</p>
      <details class="provenance">
        <summary>Execution snapshot</summary>
        <p>Source SHA-256: <code>{{ data.session.strategyHash || 'Unavailable for this session' }}</code></p>
        <p>Compiled code SHA-256: <code>{{ data.session.strategyCodeHash || 'Unavailable for this session' }}</code></p>
        <p>Runtime: <code>{{ data.session.strategyRuntimePath || 'Unavailable for this session' }}</code></p>
      </details>
      @if (loading()) {
        <p class="muted">Loading events…</p>
      } @else if (error()) {
        <p class="error" role="alert">{{ error() }}</p>
      } @else {
        <div class="counters">
          <div><span class="label">Signals</span><span class="value">{{ counts().signals }}</span></div>
          <div><span class="label">Order events</span><span class="value">{{ counts().orders }}</span></div>
          <div><span class="label">Errors</span><span class="value">{{ counts().errors }}</span></div>
          <div>
            <span class="label">Last realized P&amp;L</span>
            <span class="value">{{ lastRealized() === null ? 'Unavailable' : (lastRealized() | number:'1.2-2') }}</span>
          </div>
        </div>

        @if (points().length >= 2) {
          <div class="charts">
            <app-chart-card
              [chartTitle]="'Recorded P&L'"
              [config]="equityConfig()"
              [maxHeight]="240"
            />
            <app-chart-card
              [chartTitle]="'Recorded P&L drawdown'"
              [config]="drawdownConfig()"
              [maxHeight]="220"
            />
            @if (counts().signals > 0 || counts().orders > 0) {
              <app-chart-card
                [chartTitle]="'Signals vs Order Events'"
                [config]="ratesConfig()"
                [maxHeight]="220"
              />
            }
          </div>
        } @else {
          <p class="muted">At least two recorded P&amp;L snapshots are needed to render charts. Missing data is not treated as zero.</p>
        }
        <p class="muted small">
          Based on the events returned by the server, in {{ data.session.accountCurrency || 'account currency' }}. P&amp;L is not account
          balance or equity; order events are not a count of confirmed fills.
          A running session alone does not prove that a trade has executed.
        </p>

        <details class="raw">
          <summary>Raw events ({{ events().length }})</summary>
          <pre>{{ rawText() }}</pre>
        </details>

        <p class="muted small log-path">Log file: <code>{{ path() || 'Unavailable' }}</code></p>
      }
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button mat-button (click)="loadEvents()" [disabled]="loading()">Refresh</button>
      <button mat-button (click)="copyPath()" [disabled]="!path()">
        <mat-icon>content_copy</mat-icon>
        Copy log path
      </button>
      <button mat-stroked-button mat-dialog-close>Close</button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      :host { display: flex; flex-direction: column; min-width: 0; max-height: 100%; }
      .report-title { flex-shrink: 0; }
      .report-title mat-icon { vertical-align: middle; margin-right: 8px; }
      .content { min-width: 0; box-sizing: border-box; }
      .strategy-file { overflow-wrap: anywhere; margin: 0 0 8px; font-weight: 600; }
      .log-path { overflow-wrap: anywhere; }
      .provenance { margin: 0 0 16px; font-size: 11px; color: var(--ab-text-secondary); overflow-wrap: anywhere; }
      mat-dialog-actions { flex-shrink: 0; flex-wrap: wrap; gap: 4px; }
      .counters {
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 12px;
        margin-bottom: 16px;
      }
      .counters > div {
        min-width: 0;
        overflow-wrap: anywhere;
        display: flex;
        flex-direction: column;
        padding: 8px 12px;
        border: 1px solid var(--ab-border);
        border-radius: var(--ab-radius-sm);
        background: var(--ab-surface);
      }
      .label { font-size: 11px; color: var(--ab-text-secondary); text-transform: uppercase; }
      .value { font-size: 18px; font-weight: 700; }
      .charts {
        min-width: 0;
        display: flex;
        flex-direction: column;
        gap: 16px;
        margin-bottom: 16px;
      }
      app-chart-card { display: block; min-width: 0; }
      .raw { margin-top: 8px; }
      .raw pre {
        max-height: 240px; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere;
        background: var(--ab-surface-2, #111);
        color: var(--ab-text);
        padding: 8px; border-radius: 6px;
        font-size: 11px; line-height: 1.4;
      }
      .muted { color: var(--ab-text-secondary); }
      .small { font-size: 11px; }
      .error { color: var(--ab-loss); }
      @media (max-width: 600px) {
        .counters { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
        .value { font-size: 16px; }
      }
    `,
  ],
})
export class SessionReportDialogComponent {
  readonly data = inject<SessionReportDialogData>(MAT_DIALOG_DATA);
  private readonly api = inject(ApiService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly destroyRef = inject(DestroyRef);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly events = signal<OperateEvent[]>([]);
  readonly path = signal<string>('');

  readonly points = computed<StatePoint[]>(() =>
    this.events()
      .flatMap((e) => {
        const realized = e['realizedPnl'];
        const unrealized = e['unrealizedPnl'];
        if (e.category !== 'state' || typeof realized !== 'number' || !Number.isFinite(realized) ||
            typeof unrealized !== 'number' || !Number.isFinite(unrealized)) return [];
        return [{
          ts: Date.parse(String(e.ts)),
          realized,
          unrealized,
          equity: realized + unrealized,
        }];
      })
      .filter((p) => Number.isFinite(p.ts))
      .sort((a, b) => a.ts - b.ts),
  );

  readonly counts = computed(() => {
    let signals = 0, orders = 0, errors = 0;
    for (const e of this.events()) {
      if (e.category === 'signal') signals++;
      else if (e.category === 'order') orders++;
      else if (e.category === 'error') errors++;
    }
    return { signals, orders, errors };
  });

  readonly lastRealized = computed(() => {
    const pts = this.points();
    return pts.length ? pts[pts.length - 1].realized : null;
  });

  readonly equityConfig = computed<ChartConfiguration>(() => {
    const pts = this.points();
    return {
      type: 'line',
      data: {
        labels: pts.map((p) => p.ts),
        datasets: [
          {
            label: 'P&L (realized + unrealized)',
            data: pts.map((p) => p.equity),
            borderColor: EQUITY_COLOR,
            backgroundColor: 'transparent',
            tension: 0.25,
            pointRadius: 0,
            borderWidth: 2,
          },
          {
            label: 'Realized',
            data: pts.map((p) => p.realized),
            borderColor: REALIZED_COLOR,
            backgroundColor: 'transparent',
            borderDash: [4, 4],
            tension: 0.25,
            pointRadius: 0,
            borderWidth: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#bbb' } } },
        scales: {
          x: {
            type: 'time',
            time: { minUnit: 'second', displayFormats: { second: 'HH:mm:ss', minute: 'HH:mm' } },
            ticks: { color: '#888', maxTicksLimit: 6, maxRotation: 0 },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
          y: {
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
        },
      },
    };
  });

  readonly drawdownConfig = computed<ChartConfiguration>(() => {
    const pts = this.points();
    let peak = 0;
    const dd = pts.map((p) => {
      if (p.equity > peak) peak = p.equity;
      return p.equity - peak;
    });
    return {
      type: 'line',
      data: {
        labels: pts.map((p) => p.ts),
        datasets: [
          {
            label: 'Drawdown',
            data: dd,
            borderColor: DRAWDOWN_COLOR,
            backgroundColor: 'rgba(239,68,68,0.15)',
            fill: true,
            tension: 0.25,
            pointRadius: 0,
            borderWidth: 1.5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: {
            type: 'time',
            time: { minUnit: 'second', displayFormats: { second: 'HH:mm:ss', minute: 'HH:mm' } },
            ticks: { color: '#888', maxTicksLimit: 6, maxRotation: 0 },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
          y: {
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
        },
      },
    };
  });

  readonly ratesConfig = computed<ChartConfiguration>(() => {
    const evs = this.events()
      .map((e) => ({ ts: Date.parse(String(e.ts)), category: e.category }))
      .filter((e) => Number.isFinite(e.ts));
    evs.sort((a, b) => a.ts - b.ts);
    let signals = 0, orders = 0;
    const labels: number[] = [];
    const sigSeries: number[] = [];
    const ordSeries: number[] = [];
    for (const e of evs) {
      if (e.category === 'signal') signals++;
      else if (e.category === 'order') orders++;
      else continue;
      labels.push(e.ts);
      sigSeries.push(signals);
      ordSeries.push(orders);
    }
    return {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Signals',
            data: sigSeries,
            borderColor: SIGNAL_COLOR,
            backgroundColor: 'transparent',
            stepped: true,
            pointRadius: 0,
            borderWidth: 1.5,
          },
          {
            label: 'Order events',
            data: ordSeries,
            borderColor: ORDER_COLOR,
            backgroundColor: 'transparent',
            stepped: true,
            pointRadius: 0,
            borderWidth: 1.5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { labels: { color: '#bbb' } } },
        scales: {
          x: {
            type: 'time',
            time: { minUnit: 'second', displayFormats: { second: 'HH:mm:ss', minute: 'HH:mm' } },
            ticks: { color: '#888', maxTicksLimit: 6, maxRotation: 0 },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
          y: {
            ticks: { color: '#888', precision: 0 },
            grid: { color: 'rgba(255,255,255,0.05)' },
            beginAtZero: true,
          },
        },
      },
    };
  });

  readonly rawText = computed(() =>
    this.events()
      .map((e) => JSON.stringify(e))
      .join('\n'),
  );

  constructor() {
    this.loadEvents();
  }

  loadEvents(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getOperateSessionEvents(this.data.session.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (res) => {
        this.events.set(res.events ?? []);
        this.path.set(res.path ?? '');
        this.loading.set(false);
      },
      error: (err: unknown) => {
        const msg = (err as { error?: { error?: string } })?.error?.error ??
          (err instanceof Error ? err.message : 'Failed to load events');
        this.error.set(msg);
        this.loading.set(false);
      },
    });
  }

  async copyPath(): Promise<void> {
    const p = this.path();
    if (!p) return;
    try {
      await navigator.clipboard.writeText(p);
      this.snackBar.open('Log path copied.', 'OK', { duration: 2500 });
    } catch {
      this.snackBar.open('Could not copy. Select the log path in the report and copy it manually.', 'OK', { duration: 5000 });
    }
  }
}

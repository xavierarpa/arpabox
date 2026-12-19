import { Component, ChangeDetectionStrategy, inject, signal, computed } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTabsModule } from '@angular/material/tabs';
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
    MatTabsModule,
    DecimalPipe,
    ChartCardComponent,
  ],
  template: `
    <h2 mat-dialog-title>
      <mat-icon>insights</mat-icon>
      Session report — {{ data.session.strategyFile }}
    </h2>

    <mat-dialog-content class="content">
      @if (loading()) {
        <p class="muted">Loading events…</p>
      } @else if (error()) {
        <p class="error">{{ error() }}</p>
      } @else {
        <div class="counters">
          <div><span class="label">Signals</span><span class="value">{{ counts().signals }}</span></div>
          <div><span class="label">Orders</span><span class="value">{{ counts().orders }}</span></div>
          <div><span class="label">Errors</span><span class="value">{{ counts().errors }}</span></div>
          <div>
            <span class="label">Last realized</span>
            <span class="value">{{ lastRealized() | number:'1.2-2' }}</span>
          </div>
        </div>

        @if (points().length >= 2) {
          <div class="charts">
            <app-chart-card
              [chartTitle]="'Equity Curve'"
              [config]="equityConfig()"
              [maxHeight]="240"
            />
            <app-chart-card
              [chartTitle]="'Drawdown'"
              [config]="drawdownConfig()"
              [maxHeight]="220"
            />
            <app-chart-card
              [chartTitle]="'Signals vs Orders (cumulative)'"
              [config]="ratesConfig()"
              [maxHeight]="220"
            />
          </div>
        } @else {
          <p class="muted">Not enough state events yet to render charts.</p>
        }

        <details class="raw">
          <summary>Raw events ({{ events().length }})</summary>
          <pre>{{ rawText() }}</pre>
        </details>

        <p class="muted small">Log file: <code>{{ path() }}</code></p>
      }
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button mat-button (click)="copyPath()" [disabled]="!path()">
        <mat-icon>content_copy</mat-icon>
        Copy log path
      </button>
      <button mat-stroked-button mat-dialog-close>Close</button>
    </mat-dialog-actions>
  `,
  styles: [
    `
      .content { min-width: 640px; max-width: 880px; }
      .counters {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 12px;
        margin-bottom: 16px;
      }
      .counters > div {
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
        display: flex;
        flex-direction: column;
        gap: 16px;
        margin-bottom: 16px;
      }
      .raw { margin-top: 8px; }
      .raw pre {
        max-height: 240px; overflow: auto;
        background: var(--ab-surface-2, #111);
        color: var(--ab-text);
        padding: 8px; border-radius: 6px;
        font-size: 11px; line-height: 1.4;
      }
      .muted { color: var(--ab-text-secondary); }
      .small { font-size: 11px; }
      .error { color: var(--ab-loss); }
    `,
  ],
})
export class SessionReportDialogComponent {
  readonly data = inject<SessionReportDialogData>(MAT_DIALOG_DATA);
  private readonly api = inject(ApiService);
  private readonly ref = inject(MatDialogRef<SessionReportDialogComponent>);

  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly events = signal<OperateEvent[]>([]);
  readonly path = signal<string>('');

  readonly points = computed<StatePoint[]>(() =>
    this.events()
      .filter((e) => e.category === 'state')
      .map((e) => {
        const realized = typeof e['realizedPnl'] === 'number' ? (e['realizedPnl'] as number) : 0;
        const unrealized =
          typeof e['unrealizedPnl'] === 'number' ? (e['unrealizedPnl'] as number) : 0;
        return {
          ts: Date.parse(String(e.ts)),
          realized,
          unrealized,
          equity: realized + unrealized,
        };
      })
      .filter((p) => Number.isFinite(p.ts)),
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
    return pts.length ? pts[pts.length - 1].realized : 0;
  });

  readonly equityConfig = computed<ChartConfiguration>(() => {
    const pts = this.points();
    return {
      type: 'line',
      data: {
        labels: pts.map((p) => p.ts),
        datasets: [
          {
            label: 'Equity (realized + unrealized)',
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
            ticks: { color: '#888' },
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
    let peak = -Infinity;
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
            ticks: { color: '#888' },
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
            label: 'Orders',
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
            ticks: { color: '#888' },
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
    this.api.getOperateSessionEvents(this.data.session.id).subscribe({
      next: (res) => {
        this.events.set(res.events ?? []);
        this.path.set(res.path ?? '');
        this.loading.set(false);
      },
      error: (err: unknown) => {
        const msg = err instanceof Error ? err.message : 'Failed to load events';
        this.error.set(msg);
        this.loading.set(false);
      },
    });
  }

  copyPath(): void {
    const p = this.path();
    if (!p) return;
    navigator.clipboard?.writeText(p).catch(() => undefined);
  }
}

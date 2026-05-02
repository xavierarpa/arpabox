import {
  Component,
  ChangeDetectionStrategy,
  input,
  computed,
  signal,
  ElementRef,
  viewChild,
  afterRenderEffect,
  OnDestroy,
} from '@angular/core';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Chart, ChartConfiguration, registerables } from 'chart.js';
import 'chartjs-adapter-date-fns';
import { InfoPopoverComponent } from '../../../shared/components/info-popover/info-popover.component';

Chart.register(...registerables);

type TimelineUnit = 'auto' | 'hour' | 'day' | 'week' | 'month' | 'year';
type ResolvedTimelineUnit = Exclude<TimelineUnit, 'auto'>;

interface TimelineTrade {
  symbol: string;
  pnl: number;
  closedAt: string;
}

interface TimelineBucket {
  time: number;
  pnl: number;
  trades: number;
  wins: number;
  losses: number;
  breakEven: number;
}

const DISPLAY_FORMATS: Record<ResolvedTimelineUnit, string> = {
  hour: 'dd MMM yyyy HH:mm',
  day: 'dd MMM yyyy',
  week: 'dd MMM yyyy',
  month: 'MMM yyyy',
  year: 'yyyy',
};

function resolveAutoUnit(trades: TimelineTrade[]): ResolvedTimelineUnit {
  if (trades.length <= 1) return 'day';
  const start = new Date(trades[0].closedAt).getTime();
  const end = new Date(trades[trades.length - 1].closedAt).getTime();
  const rangeDays = Math.max(1, (end - start) / 86_400_000);

  if (rangeDays <= 3) return 'hour';
  if (rangeDays <= 120) return 'day';
  if (rangeDays <= 540) return 'week';
  if (rangeDays <= 365 * 4) return 'month';
  return 'year';
}

function bucketStart(timestamp: number, unit: ResolvedTimelineUnit): number {
  const date = new Date(timestamp);
  date.setMilliseconds(0);
  date.setSeconds(0);

  if (unit === 'hour') {
    date.setMinutes(0);
    return date.getTime();
  }

  date.setHours(0, 0, 0, 0);

  if (unit === 'day') return date.getTime();

  if (unit === 'week') {
    const day = (date.getDay() + 6) % 7;
    date.setDate(date.getDate() - day);
    return date.getTime();
  }

  if (unit === 'month') {
    date.setDate(1);
    return date.getTime();
  }

  date.setMonth(0, 1);
  return date.getTime();
}

function formatBucketTitle(timestamp: number, unit: ResolvedTimelineUnit): string {
  const date = new Date(timestamp);
  if (unit === 'hour') {
    return date.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  }
  if (unit === 'year') {
    return String(date.getFullYear());
  }
  if (unit === 'month') {
    return date.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
  }
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

@Component({
  selector: 'app-account-history-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonToggleModule, MatIconModule, MatTooltipModule, InfoPopoverComponent],
  template: `
    <div class="timeline-card">
      <div class="timeline-header">
        <div class="title-row">
          <h2>Trade Timeline</h2>
          @if (info(); as tooltip) {
            <app-info-popover [text]="tooltip" label="Timeline information" />
          }
        </div>
        <mat-button-toggle-group
          [value]="selectedUnit()"
          (change)="setUnit($event.value)"
          hideSingleSelectionIndicator>
          <mat-button-toggle value="auto">Auto</mat-button-toggle>
          <mat-button-toggle value="hour">Hours</mat-button-toggle>
          <mat-button-toggle value="day">Days</mat-button-toggle>
          <mat-button-toggle value="week">Weeks</mat-button-toggle>
          <mat-button-toggle value="month">Months</mat-button-toggle>
          <mat-button-toggle value="year">Years</mat-button-toggle>
        </mat-button-toggle-group>
        <span class="timeline-mode">Grouped by {{ resolvedUnitLabel() }}</span>
      </div>
      <div class="timeline-wrap" [style.height.px]="height()">
        <canvas #canvas></canvas>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .timeline-card {
      background: var(--ab-surface);
      border-radius: var(--ab-radius);
      padding: 20px;
      border: 1px solid var(--ab-border);
      min-width: 0;
    }

    .timeline-header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 16px;
      flex-wrap: wrap;
    }

    h2 {
      font-size: 1rem;
      color: var(--ab-text);
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin: 0;
    }

    .title-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .info-trigger {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      color: var(--ab-text-muted);
      cursor: help;
      border-radius: 50%;

      &:hover {
        color: var(--ab-text);
        background: rgba(255, 255, 255, 0.05);
      }

      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
    }

    .timeline-mode {
      margin-left: auto;
      color: var(--ab-text-muted);
      font-size: 12px;
      letter-spacing: 0.02em;
    }

    .timeline-wrap {
      position: relative;
      width: 100%;
    }

    .timeline-wrap canvas {
      width: 100% !important;
      height: 100% !important;
      max-height: none !important;
    }
  `,
})
export class AccountHistoryTimelineComponent implements OnDestroy {
  trades = input.required<TimelineTrade[]>();
  height = input(480);
  info = input<string | null>(null);

  protected readonly selectedUnit = signal<TimelineUnit>('auto');
  protected readonly canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart: Chart | null = null;

  protected readonly resolvedUnit = computed<ResolvedTimelineUnit>(() => {
    const unit = this.selectedUnit();
    return unit === 'auto' ? resolveAutoUnit(this.trades()) : unit;
  });

  protected readonly resolvedUnitLabel = computed(() => {
    const unit = this.resolvedUnit();
    return unit === 'hour' ? 'hours' : unit === 'day' ? 'days' : unit === 'week' ? 'weeks' : unit === 'month' ? 'months' : 'years';
  });

  private readonly buckets = computed<TimelineBucket[]>(() => {
    const trades = this.trades();
    const unit = this.resolvedUnit();
    const map = new Map<number, TimelineBucket>();

    for (const trade of trades) {
      const time = new Date(trade.closedAt).getTime();
      if (!Number.isFinite(time)) continue;

      const bucket = bucketStart(time, unit);
      const current = map.get(bucket) ?? {
        time: bucket,
        pnl: 0,
        trades: 0,
        wins: 0,
        losses: 0,
        breakEven: 0,
      };

      current.pnl += trade.pnl;
      current.trades += 1;
      if (trade.pnl > 0) current.wins += 1;
      else if (trade.pnl < 0) current.losses += 1;
      else current.breakEven += 1;

      map.set(bucket, current);
    }

    return Array.from(map.values()).sort((a, b) => a.time - b.time);
  });

  private readonly chartConfig = computed<ChartConfiguration>(() => {
    const buckets = this.buckets();
    const unit = this.resolvedUnit();

    return {
      type: 'bar',
      data: {
        labels: buckets.map((bucket) => new Date(bucket.time).toISOString()),
        datasets: [{
          data: buckets.map((bucket) => bucket.pnl),
          backgroundColor: buckets.map((bucket) => bucket.pnl > 0 ? '#22c55e' : bucket.pnl < 0 ? '#ef4444' : '#666666'),
          borderRadius: 4,
          minBarLength: 2,
          maxBarThickness: 28,
          categoryPercentage: 0.9,
          barPercentage: 0.9,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (items) => {
                const bucket = buckets[items[0]?.dataIndex ?? -1];
                return bucket ? formatBucketTitle(bucket.time, unit) : '';
              },
              label: (ctx) => `Net P&L: ${Number(ctx.raw ?? 0) >= 0 ? '+' : ''}$${Math.abs(Number(ctx.raw ?? 0)).toFixed(2)}`,
              afterBody: (items) => {
                const bucket = buckets[items[0]?.dataIndex ?? -1];
                if (!bucket) return [];
                return [
                  `Trades: ${bucket.trades}`,
                  `Wins: ${bucket.wins} • Losses: ${bucket.losses} • BE: ${bucket.breakEven}`,
                ];
              },
            },
          },
        },
        scales: {
          x: {
            type: 'time',
            offset: true,
            time: {
              unit,
              tooltipFormat: DISPLAY_FORMATS[unit],
              displayFormats: DISPLAY_FORMATS,
            },
            ticks: {
              color: '#888',
              maxRotation: 60,
              autoSkip: true,
            },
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

  constructor() {
    afterRenderEffect(() => {
      const cfg = this.chartConfig();
      const canvas = this.canvasRef().nativeElement;
      this.chart?.destroy();
      this.chart = new Chart(canvas, cfg);
    });
  }

  protected setUnit(value: TimelineUnit): void {
    this.selectedUnit.set(value);
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
  }
}
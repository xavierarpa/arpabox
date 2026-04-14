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
import { Chart, ChartConfiguration } from 'chart.js';
import { BacktestTrade } from '../../../../shared/models/backtest.models';
import { buildGanttData } from '../../../../shared/utils/backtest-charts.util';
import { MatButtonToggleModule } from '@angular/material/button-toggle';

type TimeUnit = 'auto' | 'minute' | 'hour' | 'day' | 'week';

@Component({
  selector: 'app-gantt-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonToggleModule],
  template: `
    <div class="gantt-card">
      <div class="gantt-header">
        <h2>Trade Timeline (Gantt)</h2>
        <mat-button-toggle-group [value]="unit()" (change)="unit.set($event.value)" hideSingleSelectionIndicator>
          <mat-button-toggle value="auto">Auto</mat-button-toggle>
          <mat-button-toggle value="hour">Hours</mat-button-toggle>
          <mat-button-toggle value="day">Days</mat-button-toggle>
          <mat-button-toggle value="week">Weeks</mat-button-toggle>
        </mat-button-toggle-group>
        <div class="gantt-legend">
          <span class="leg win">Win</span>
          <span class="leg loss">Loss</span>
          <span class="leg be">BE</span>
        </div>
      </div>
      <div class="gantt-scroll">
        <canvas #canvas [style.height.px]="canvasHeight()"></canvas>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
      overflow: hidden;
    }
    .gantt-card {
      background: var(--ab-surface);
      border-radius: var(--ab-radius);
      padding: 20px;
      border: 1px solid var(--ab-border);
      overflow: hidden;
      min-width: 0;
    }
    .gantt-header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 12px;
    }
    h2 {
      font-size: 1rem;
      color: var(--ab-text);
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin: 0;
    }
    .gantt-legend {
      margin-left: auto;
      display: flex;
      gap: 12px;
      font-size: 12px;
    }
    .leg {
      display: flex;
      align-items: center;
      gap: 4px;
      &::before {
        content: '';
        display: inline-block;
        width: 12px;
        height: 12px;
        border-radius: 3px;
      }
      &.win::before { background: #22c55e; }
      &.loss::before { background: #ef4444; }
      &.be::before { background: #666666; }
    }
    .gantt-scroll {
      max-height: 500px;
      overflow-y: auto;
      overflow-x: hidden;
      width: 100%;
    }
    .gantt-scroll canvas {
      max-height: none !important;
      width: 100% !important;
    }
  `,
})
export class GanttTimelineComponent implements OnDestroy {
  trades = input.required<BacktestTrade[]>();
  unit = signal<TimeUnit>('auto');

  private canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart: Chart | null = null;

  protected canvasHeight = computed(() => Math.max(200, this.trades().length * 36 + 60));

  private chartConfig = computed<ChartConfiguration>(() => {
    const bars = buildGanttData(this.trades());
    const unit = this.unit();

    const dataPoints = bars.map(b => {
      const start = new Date(b.entry).getTime();
      let end = new Date(b.exit).getTime();
      if (end <= start) end = start + 60_000;
      return [Math.min(start, end), Math.max(start, end)] as [number, number];
    });

    // Compute tight min/max with padding (matching charts.html)
    const allTimes = dataPoints.flat();
    const rawMin = Math.min(...allTimes);
    const rawMax = Math.max(...allTimes);
    const pad = Math.max((rawMax - rawMin) * 0.05, 3_600_000); // at least 1h padding

    const timeOpts: Record<string, unknown> = { tooltipFormat: 'MMM dd HH:mm' };
    if (unit !== 'auto') {
      timeOpts['unit'] = unit;
    }

    return {
      type: 'bar',
      data: {
        labels: bars.map(b => b.label),
        datasets: [{
          data: dataPoints,
          backgroundColor: bars.map(b => b.pnl > 0 ? '#22c55e' : b.pnl < 0 ? '#ef4444' : '#666666'),
          borderRadius: 6,
          barPercentage: 0.55,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1a1a1a',
            titleColor: '#fff',
            bodyColor: '#ccc',
            borderColor: '#333',
            borderWidth: 1,
            callbacks: {
              label: ctx => {
                const bar = bars[ctx.dataIndex];
                const fmt = (ms: number) => {
                  const dt = new Date(ms);
                  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) +
                    ' ' + dt.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
                };
                const raw = ctx.raw as [number, number];
                return `${bar.label} | ${fmt(raw[0])} → ${fmt(raw[1])} | P&L: ${bar.pnl.toFixed(2)} | ${bar.duration}`;
              },
            },
          },
        },
        scales: {
          x: {
            type: 'time',
            min: rawMin - pad,
            max: rawMax + pad,
            time: timeOpts,
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
          y: {
            ticks: { color: '#ccc', font: { size: 10 } },
            grid: { display: false },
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

  ngOnDestroy(): void {
    this.chart?.destroy();
  }
}


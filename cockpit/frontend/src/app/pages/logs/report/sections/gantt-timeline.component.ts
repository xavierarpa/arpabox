import { Component, ChangeDetectionStrategy, input, computed, signal } from '@angular/core';
import { ChartConfiguration } from 'chart.js';
import { ChartCardComponent } from '../../../../shared/components/chart-card/chart-card.component';
import { BacktestTrade } from '../../../../shared/models/backtest.models';
import { buildGanttData } from '../../../../shared/utils/backtest-charts.util';
import { MatButtonToggleModule } from '@angular/material/button-toggle';

type TimeUnit = 'minute' | 'hour' | 'day';

@Component({
  selector: 'app-gantt-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChartCardComponent, MatButtonToggleModule],
  template: `
    <div class="gantt-header">
      <h2>Trade Timeline (Gantt)</h2>
      <mat-button-toggle-group [value]="unit()" (change)="unit.set($event.value)" hideSingleSelectionIndicator>
        <mat-button-toggle value="minute">Min</mat-button-toggle>
        <mat-button-toggle value="hour">Hour</mat-button-toggle>
        <mat-button-toggle value="day">Day</mat-button-toggle>
      </mat-button-toggle-group>
    </div>
    <app-chart-card title="" [config]="config()" [maxHeight]="ganttHeight()" />
  `,
  styles: `
    .gantt-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 8px;
    }
    h2 {
      font-size: 1rem;
      color: var(--ab-text);
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin: 0;
    }
  `,
})
export class GanttTimelineComponent {
  trades = input.required<BacktestTrade[]>();
  unit = signal<TimeUnit>('hour');

  protected ganttHeight = computed(() => Math.max(200, this.trades().length * 28 + 60));

  config = computed<ChartConfiguration>(() => {
    const bars = buildGanttData(this.trades());
    const unit = this.unit();

    return {
      type: 'bar',
      data: {
        labels: bars.map(b => b.label),
        datasets: [{
          data: bars.map(b => [new Date(b.entry).getTime(), new Date(b.exit).getTime()] as [number, number]),
          backgroundColor: bars.map(b => b.pnl > 0 ? '#22c55e' : b.pnl < 0 ? '#ef4444' : '#666666'),
          borderRadius: 4,
          barPercentage: 0.7,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => {
                const bar = bars[ctx.dataIndex];
                return `${bar.duration} | P&L: ${bar.pnl.toFixed(2)}`;
              },
            },
          },
        },
        scales: {
          x: {
            type: 'time',
            time: { unit },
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
}

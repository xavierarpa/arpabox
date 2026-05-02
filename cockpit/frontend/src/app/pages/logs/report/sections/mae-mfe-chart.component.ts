import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { ChartConfiguration } from 'chart.js';
import { ChartCardComponent } from '../../../../shared/components/chart-card/chart-card.component';
import { BacktestTrade } from '../../../../shared/models/backtest.models';
import { buildMaeMfeData } from '../../../../shared/utils/backtest-charts.util';

@Component({
  selector: 'app-mae-mfe-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChartCardComponent],
  template: `
    <app-chart-card [chartTitle]="'MAE & MFE per Trade'" [config]="config()" />
  `,
})
export class MaeMfeChartComponent {
  trades = input.required<BacktestTrade[]>();

  config = computed<ChartConfiguration>(() => {
    const d = buildMaeMfeData(this.trades());
    return {
      type: 'bar',
      data: {
        labels: d.labels,
        datasets: [
          {
            label: 'MFE (Max Favorable)',
            data: d.mfe,
            backgroundColor: '#22c55e',
            borderRadius: 2,
          },
          {
            label: 'MAE (Max Adverse)',
            data: d.mae,
            backgroundColor: '#ef4444',
            borderRadius: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#ccc', padding: 16 },
          },
          tooltip: {
            callbacks: {
              label: ctx => `${ctx.dataset.label}: ${(ctx.raw as number).toFixed(2)}`,
            },
          },
        },
        scales: {
          x: {
            ticks: { color: '#888', maxRotation: 90, font: { size: 9 } },
            grid: { display: false },
          },
          y: {
            title: { display: true, text: 'R-Multiple', color: '#888' },
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
        },
      },
    };
  });
}

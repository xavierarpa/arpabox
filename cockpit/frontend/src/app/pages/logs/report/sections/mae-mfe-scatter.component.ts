import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { ChartConfiguration } from 'chart.js';
import { ChartCardComponent } from '../../../../shared/components/chart-card/chart-card.component';
import { BacktestTrade } from '../../../../shared/models/backtest.models';
import { buildMaeMfeScatterData, ScatterPoint } from '../../../../shared/utils/backtest-charts.util';

@Component({
  selector: 'app-mae-mfe-scatter',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChartCardComponent],
  template: `
    <app-chart-card [chartTitle]="'MAE vs MFE'" [config]="config()" />
  `,
})
export class MaeMfeScatterComponent {
  trades = input.required<BacktestTrade[]>();

  config = computed<ChartConfiguration>(() => {
    const points = buildMaeMfeScatterData(this.trades());
    const maxVal = Math.max(...points.map(p => Math.max(p.x, p.y)), 1);
    return {
      type: 'scatter',
      data: {
        datasets: [
          {
            label: 'Trades',
            data: points.map(p => ({ x: p.x, y: p.y })),
            pointBackgroundColor: points.map(p => p.color),
            pointRadius: 5,
            pointHoverRadius: 7,
          },
          {
            label: '1:1 Line',
            data: [{ x: 0, y: 0 }, { x: maxVal, y: maxVal }],
            type: 'line' as const,
            borderColor: '#ffffff33',
            borderDash: [6, 4],
            borderWidth: 1,
            pointRadius: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => {
                const i = ctx.dataIndex;
                if (ctx.datasetIndex === 1) return '';
                const p = points[i];
                return p ? `${p.label} | MAE: ${p.x.toFixed(2)} | MFE: ${p.y.toFixed(2)}` : '';
              },
            },
          },
        },
        scales: {
          x: {
            title: { display: true, text: '|MAE|', color: '#888' },
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
          y: {
            title: { display: true, text: 'MFE', color: '#888' },
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
        },
      },
    };
  });
}

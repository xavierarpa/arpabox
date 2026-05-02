import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { ChartConfiguration } from 'chart.js';
import { ChartCardComponent } from '../../../../shared/components/chart-card/chart-card.component';
import { DerivedTrade } from '../../../../shared/models/backtest.models';
import { buildPnlPerTradeData } from '../../../../shared/utils/backtest-charts.util';

@Component({
  selector: 'app-pnl-per-trade',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChartCardComponent],
  template: `
    <app-chart-card [chartTitle]="'P&L per Trade'" [config]="config()" [maxHeight]="400" />
  `,
})
export class PnlPerTradeComponent {
  trades = input.required<DerivedTrade[]>();

  config = computed<ChartConfiguration>(() => {
    const d = buildPnlPerTradeData(this.trades());
    return {
      type: 'bar',
      data: {
        labels: d.labels,
        datasets: [{
          data: d.data,
          backgroundColor: d.colors,
          borderRadius: 2,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => `P&L: ${(ctx.raw as number).toFixed(2)}`,
            },
          },
        },
        scales: {
          x: {
            ticks: { color: '#888', maxRotation: 90, font: { size: 9 } },
            grid: { display: false },
          },
          y: {
            title: { display: true, text: 'P&L', color: '#888' },
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
        },
      },
    };
  });
}

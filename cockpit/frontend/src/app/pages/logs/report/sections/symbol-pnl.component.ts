import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { ChartConfiguration } from 'chart.js';
import { ChartCardComponent } from '../../../../shared/components/chart-card/chart-card.component';
import { DerivedTrade } from '../../../../shared/models/backtest.models';
import { buildSymbolPnlData } from '../../../../shared/utils/backtest-charts.util';

@Component({
  selector: 'app-symbol-pnl',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChartCardComponent],
  template: `
    <app-chart-card [chartTitle]="'P&L by Symbol'" [config]="config()" />
  `,
})
export class SymbolPnlComponent {
  trades = input.required<DerivedTrade[]>();

  config = computed<ChartConfiguration>(() => {
    const d = buildSymbolPnlData(this.trades());
    return {
      type: 'bar',
      data: {
        labels: d.labels,
        datasets: [{
          data: d.data,
          backgroundColor: d.colors,
          borderRadius: 4,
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
              label: ctx => `P&L: ${(ctx.raw as number).toFixed(2)}`,
            },
          },
        },
        scales: {
          x: {
            title: { display: true, text: 'Net P&L', color: '#888' },
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
          y: {
            ticks: { color: '#ccc' },
            grid: { display: false },
          },
        },
      },
    };
  });
}

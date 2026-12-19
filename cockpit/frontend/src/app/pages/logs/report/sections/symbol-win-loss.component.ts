import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { ChartConfiguration } from 'chart.js';
import { ChartCardComponent } from '../../../../shared/components/chart-card/chart-card.component';
import { DerivedTrade } from '../../../../shared/models/backtest.models';
import { buildSymbolWinLossData } from '../../../../shared/utils/backtest-charts.util';

@Component({
  selector: 'app-symbol-win-loss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChartCardComponent],
  template: `
    <app-chart-card [chartTitle]="'Wins & Losses by Symbol'" [config]="config()" />
  `,
})
export class SymbolWinLossComponent {
  trades = input.required<DerivedTrade[]>();

  config = computed<ChartConfiguration>(() => {
    const d = buildSymbolWinLossData(this.trades());
    return {
      type: 'bar',
      data: {
        labels: d.labels,
        datasets: [
          {
            label: 'Wins',
            data: d.wins,
            backgroundColor: '#22c55e',
            borderRadius: 4,
          },
          {
            label: 'Losses',
            data: d.losses,
            backgroundColor: '#ef4444',
            borderRadius: 4,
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
        },
        scales: {
          x: {
            stacked: true,
            ticks: { color: '#ccc' },
            grid: { display: false },
          },
          y: {
            stacked: true,
            title: { display: true, text: 'Trades', color: '#888' },
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
        },
      },
    };
  });
}

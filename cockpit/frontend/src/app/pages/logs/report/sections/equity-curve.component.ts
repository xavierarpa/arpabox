import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { ChartConfiguration } from 'chart.js';
import { ChartCardComponent } from '../../../../shared/components/chart-card/chart-card.component';
import { DerivedTrade } from '../../../../shared/models/backtest.models';
import { buildEquityCurveData } from '../../../../shared/utils/backtest-charts.util';

@Component({
  selector: 'app-equity-curve',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChartCardComponent],
  template: `
    <app-chart-card [chartTitle]="'Equity Curve'" [config]="config()" [maxHeight]="400" />
  `,
})
export class EquityCurveComponent {
  trades = input.required<DerivedTrade[]>();
  initialCapital = input.required<number>();

  config = computed<ChartConfiguration>(() => {
    const d = buildEquityCurveData(this.trades(), this.initialCapital());
    return {
      type: 'line',
      data: {
        labels: d.labels,
        datasets: [{
          data: d.data,
          borderColor: '#ffffff',
          backgroundColor: 'transparent',
          pointBackgroundColor: d.colors,
          pointRadius: 4,
          pointHoverRadius: 6,
          tension: 0.3,
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => `Equity: ${(ctx.raw as number).toFixed(2)}`,
            },
          },
        },
        scales: {
          x: {
            title: { display: true, text: 'Trade #', color: '#888' },
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
          y: {
            title: { display: true, text: 'Equity', color: '#888' },
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
        },
      },
    };
  });
}

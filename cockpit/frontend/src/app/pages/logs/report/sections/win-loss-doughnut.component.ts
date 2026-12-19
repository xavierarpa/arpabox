import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { ChartConfiguration } from 'chart.js';
import { ChartCardComponent } from '../../../../shared/components/chart-card/chart-card.component';
import { DerivedTrade } from '../../../../shared/models/backtest.models';
import { buildWinLossData } from '../../../../shared/utils/backtest-charts.util';

@Component({
  selector: 'app-win-loss-doughnut',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChartCardComponent],
  template: `
    <app-chart-card [chartTitle]="'Win / Loss Ratio'" [config]="config()" />
  `,
})
export class WinLossDoughnutComponent {
  trades = input.required<DerivedTrade[]>();

  config = computed<ChartConfiguration>(() => {
    const d = buildWinLossData(this.trades());
    const data = [d.wins, d.losses];
    const labels = ['Wins', 'Losses'];
    const colors = ['#22c55e', '#ef4444'];
    if (d.be > 0) {
      data.push(d.be);
      labels.push('Break-even');
      colors.push('#666666');
    }
    return {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: colors,
          borderColor: '#0a0a0a',
          borderWidth: 3,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#ccc', padding: 16 },
          },
          tooltip: {
            callbacks: {
              label: ctx => {
                const total = (ctx.dataset.data as number[]).reduce((a, b) => a + b, 0);
                const val = ctx.raw as number;
                const pct = total > 0 ? ((val / total) * 100).toFixed(1) : '0';
                return `${ctx.label}: ${val} (${pct}%)`;
              },
            },
          },
        },
      },
    };
  });
}

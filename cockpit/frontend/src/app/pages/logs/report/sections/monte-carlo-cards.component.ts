import { Component, ChangeDetectionStrategy, input, computed } from '@angular/core';
import { StatCardComponent } from '../../../../shared/components/stat-card/stat-card.component';
import { MonteCarlo, StatConfig } from '../../../../shared/models/backtest.models';

@Component({
  selector: 'app-monte-carlo-cards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StatCardComponent],
  template: `
    <div class="section-card">
      <h3>Monte Carlo Simulation ({{ monteCarlo().iterations }} iterations)</h3>
      <div class="mc-grid">
        @for (s of cards(); track s.label) {
          <app-stat-card
            [value]="s.value"
            [label]="s.label"
            [tooltip]="s.tooltip"
            [colorClass]="s.colorClass"
          />
        }
      </div>
    </div>
  `,
  styles: `
    .section-card {
      background: var(--ab-card-bg, #0a0a0a);
      border: 1px solid var(--ab-border, #333);
      border-radius: var(--ab-radius, 8px);
      padding: 16px;
    }
    h3 { margin: 0 0 12px; font-size: 16px; font-weight: 600; color: var(--ab-text, #fff); }
    .mc-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
      gap: 12px;
    }
  `,
})
export class MonteCarloCardsComponent {
  monteCarlo = input.required<MonteCarlo>();
  initialCapital = input.required<number>();

  cards = computed<StatConfig[]>(() => {
    const mc = this.monteCarlo();
    const cap = this.initialCapital();
    const medianFinalEquity = this.mcNumber(mc, 'median_final_equity', 'medianFinalEquity');
    const p5Equity = this.mcNumber(mc, 'p5_equity', 'p5Equity');
    const p95Equity = this.mcNumber(mc, 'p95_equity', 'p95Equity');
    const medianMaxDrawdownPct = this.mcNumber(mc, 'median_max_drawdown_pct', 'medianMaxDrawdownPct');
    const probRuin = this.mcNumber(mc, 'prob_ruin', 'probRuin');
    const pctReturn = ((medianFinalEquity - cap) / cap * 100);
    return [
      { value: medianFinalEquity.toFixed(0), label: 'Median Equity', tooltip: 'Median final equity across simulations', colorClass: pctReturn >= 0 ? 'positive' : 'negative' as const },
      { value: p5Equity.toFixed(0), label: 'P5 Equity', tooltip: '5th percentile — worst-case scenario', colorClass: 'negative' as const },
      { value: p95Equity.toFixed(0), label: 'P95 Equity', tooltip: '95th percentile — best-case scenario', colorClass: 'positive' as const },
      { value: `${medianMaxDrawdownPct.toFixed(2)}%`, label: 'Median Max DD', tooltip: 'Median maximum drawdown across simulations', colorClass: 'negative' as const },
      { value: `${(probRuin * 100).toFixed(1)}%`, label: 'P(Ruin)', tooltip: 'Probability of account ruin', colorClass: probRuin > 0.1 ? 'negative' : 'neutral' as const },
    ];
  });

  private mcNumber(mc: MonteCarlo, snakeKey: string, camelKey: string): number {
    const raw = mc as unknown as Record<string, unknown>;
    const value = raw[snakeKey] ?? raw[camelKey] ?? 0;
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
}

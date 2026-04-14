import { Component, ChangeDetectionStrategy, input } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { DashboardKpi } from '../models/dashboard.models';

interface KpiCard {
  icon: string;
  label: string;
  value: string;
  colorClass: string;
}

@Component({
  selector: 'app-kpi-cards',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, MatIconModule],
  template: `
    <div class="kpi-grid">
      @for (card of cards(); track card.label) {
        <mat-card class="kpi-card">
          <div class="kpi-icon" [class]="card.colorClass">
            <mat-icon>{{ card.icon }}</mat-icon>
          </div>
          <div class="kpi-body">
            <span class="kpi-value">{{ card.value }}</span>
            <span class="kpi-label">{{ card.label }}</span>
          </div>
        </mat-card>
      }
    </div>
  `,
  styles: `
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }
    .kpi-card {
      display: flex;
      align-items: center;
      gap: 16px;
      padding: 20px;
    }
    .kpi-icon {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 48px;
      height: 48px;
      border-radius: 12px;
      flex-shrink: 0;
      mat-icon { font-size: 24px; width: 24px; height: 24px; color: inherit; }
      &.accent { background: rgba(99, 102, 241, 0.15); color: var(--ab-accent); }
      &.profit { background: rgba(34, 197, 94, 0.15); color: var(--ab-profit); }
      &.loss { background: rgba(239, 68, 68, 0.15); color: var(--ab-loss); }
      &.neutral { background: rgba(255, 255, 255, 0.08); color: var(--ab-text-secondary); }
    }
    .kpi-body {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .kpi-value {
      font-size: 22px;
      font-weight: 700;
      font-family: var(--ab-font-mono);
      white-space: nowrap;
    }
    .kpi-label {
      font-size: 12px;
      color: var(--ab-text-secondary);
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }
  `,
})
export class KpiCardsComponent {
  kpi = input.required<DashboardKpi>();

  protected cards = (): KpiCard[] => {
    const k = this.kpi();
    return [
      {
        icon: 'science',
        label: 'Total Runs',
        value: k.total_runs.toString(),
        colorClass: 'accent',
      },
      {
        icon: 'swap_vert',
        label: 'Total Trades',
        value: k.total_trades.toLocaleString(),
        colorClass: 'neutral',
      },
      {
        icon: 'percent',
        label: 'Win Rate',
        value: (k.overall_win_rate * 100).toFixed(1) + '%',
        colorClass: k.overall_win_rate >= 0.5 ? 'profit' : 'loss',
      },
      {
        icon: 'trending_up',
        label: 'Cumulative P&L',
        value: (k.total_pnl >= 0 ? '+' : '') + k.total_pnl.toFixed(2),
        colorClass: k.total_pnl >= 0 ? 'profit' : 'loss',
      },
      {
        icon: 'emoji_events',
        label: 'Wins',
        value: k.total_wins.toLocaleString(),
        colorClass: 'profit',
      },
      {
        icon: 'close',
        label: 'Losses',
        value: k.total_losses.toLocaleString(),
        colorClass: 'loss',
      },
    ];
  };
}

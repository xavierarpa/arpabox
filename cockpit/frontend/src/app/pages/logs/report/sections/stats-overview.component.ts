import { Component, ChangeDetectionStrategy, input } from '@angular/core';
import { StatCardComponent } from '../../../../shared/components/stat-card/stat-card.component';
import { StatConfig } from '../../../../shared/models/backtest.models';

@Component({
  selector: 'app-stats-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [StatCardComponent],
  template: `
    <div class="stats-grid">
      @for (s of stats(); track s.label) {
        <app-stat-card
          [value]="s.value"
          [label]="s.label"
          [tooltip]="s.tooltip"
          [colorClass]="s.colorClass"
        />
      }
    </div>
  `,
  styles: `
    .stats-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
      gap: 12px;
    }
  `,
})
export class StatsOverviewComponent {
  stats = input.required<StatConfig[]>();
}

import { Component, ChangeDetectionStrategy, input } from '@angular/core';
import { MatTooltipModule } from '@angular/material/tooltip';

@Component({
  selector: 'app-stat-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatTooltipModule],
  template: `
    <div class="stat" [matTooltip]="tooltip()">
      <div class="value" [class]="colorClass()">{{ value() }}</div>
      <div class="label">{{ label() }}</div>
    </div>
  `,
  styles: `
    .stat {
      background: var(--ab-surface);
      border-radius: 10px;
      padding: 16px;
      border: 1px solid var(--ab-border);
      text-align: center;
      cursor: help;
    }
    .value {
      font-size: 1.5rem;
      font-weight: 700;
      color: var(--ab-text);
    }
    .label {
      font-size: 0.75rem;
      color: var(--ab-text-secondary);
      margin-top: 4px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .positive { color: var(--ab-profit) !important; }
    .negative { color: var(--ab-loss) !important; }
    .neutral { color: var(--ab-text-muted) !important; }
  `,
})
export class StatCardComponent {
  value = input.required<string>();
  label = input.required<string>();
  tooltip = input('');
  colorClass = input<'positive' | 'negative' | 'neutral'>('neutral');
}

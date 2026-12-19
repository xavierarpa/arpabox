import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { InfoPopoverComponent } from '../../../shared/components/info-popover/info-popover.component';

export interface AccountHistoryHeatmapCell {
  dayIndex: number;
  hour: number;
  pnl: number;
  trades: number;
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

@Component({
  selector: 'app-account-history-heatmap',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, MatTooltipModule, InfoPopoverComponent],
  host: {
    '[attr.title]': 'null',
  },
  template: `
    <div class="heatmap-card">
      <div class="heatmap-header">
        <div>
          <div class="title-row">
            <h2>{{ title() }}</h2>
            @if (info(); as tooltip) {
              <app-info-popover [text]="tooltip" label="Heatmap information" />
            }
          </div>
          <p>{{ subtitle() }}</p>
        </div>
        <div class="legend">
          <span>Loss</span>
          <span class="legend-swatch loss"></span>
          <span class="legend-swatch neutral"></span>
          <span class="legend-swatch profit"></span>
          <span>Profit</span>
        </div>
      </div>

      <div class="heatmap-scroll">
        <div class="heatmap-grid">
          <div class="axis-corner"></div>
          @for (hour of hours; track hour) {
            <div class="hour-label">{{ hour < 10 ? '0' : '' }}{{ hour }}</div>
          }

          @for (row of gridRows(); track row.label) {
            <div class="day-label">{{ row.label }}</div>
            @for (cell of row.cells; track cell.dayIndex + '-' + cell.hour) {
              <div
                class="heatmap-cell"
                [style.background]="cellBackground(cell)"
                [style.border]="cellBorder(cell)"
                [attr.title]="cellTitle(row.label, cell.hour, cell)">
                @if (cell.trades > 0) {
                  <span>{{ cell.trades }}</span>
                }
              </div>
            }
          }
        </div>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .heatmap-card {
      background: var(--ab-surface);
      border-radius: var(--ab-radius);
      padding: 20px;
      border: 1px solid var(--ab-border);
      min-width: 0;
    }

    .heatmap-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 16px;
      flex-wrap: wrap;
    }

    h2 {
      margin: 0;
      font-size: 1rem;
      color: var(--ab-text);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    .title-row {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .info-trigger {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      color: var(--ab-text-muted);
      cursor: help;
      border-radius: 50%;

      &:hover {
        color: var(--ab-text);
        background: rgba(255, 255, 255, 0.05);
      }

      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
    }

    p {
      margin: 6px 0 0;
      color: var(--ab-text-muted);
      font-size: 12px;
    }

    .legend {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--ab-text-muted);
      font-size: 11px;
      white-space: nowrap;
    }

    .legend-swatch {
      width: 16px;
      height: 10px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.08);

      &.loss {
        background: rgba(239, 68, 68, 0.72);
      }

      &.neutral {
        background: rgba(148, 163, 184, 0.24);
      }

      &.profit {
        background: rgba(34, 197, 94, 0.72);
      }
    }

    .heatmap-scroll {
      overflow-x: auto;
      padding-bottom: 4px;
    }

    .heatmap-grid {
      display: grid;
      grid-template-columns: 44px repeat(24, minmax(28px, 1fr));
      gap: 6px;
      min-width: 840px;
      align-items: center;
    }

    .axis-corner {
      height: 22px;
    }

    .hour-label,
    .day-label {
      color: var(--ab-text-muted);
      font-size: 11px;
      text-align: center;
      font-family: var(--ab-font-mono);
    }

    .day-label {
      text-align: left;
      padding-right: 6px;
      font-family: inherit;
      font-weight: 500;
    }

    .heatmap-cell {
      min-height: 28px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      color: #f8fafc;
      font-size: 10px;
      font-weight: 600;
      font-family: var(--ab-font-mono);
    }
  `,
})
export class AccountHistoryHeatmapComponent {
  title = input('P&L Heatmap by Day and Hour');
  subtitle = input('Closed trade time in UTC');
  info = input<string | null>(null);
  cells = input.required<AccountHistoryHeatmapCell[]>();

  protected readonly hours = Array.from({ length: 24 }, (_, hour) => hour);

  private readonly maxAbsPnl = computed(() => {
    let max = 0;
    for (const cell of this.cells()) {
      max = Math.max(max, Math.abs(cell.pnl));
    }
    return max || 1;
  });

  protected readonly gridRows = computed(() => {
    const byKey = new Map<string, AccountHistoryHeatmapCell>();
    for (const cell of this.cells()) {
      byKey.set(`${cell.dayIndex}-${cell.hour}`, cell);
    }

    return DAY_LABELS.map((label, dayIndex) => ({
      label,
      cells: this.hours.map((hour) => byKey.get(`${dayIndex}-${hour}`) ?? {
        dayIndex,
        hour,
        pnl: 0,
        trades: 0,
      }),
    }));
  });

  protected cellBackground(cell: AccountHistoryHeatmapCell): string {
    if (!cell.trades) return 'rgba(255,255,255,0.03)';

    const strength = Math.min(Math.abs(cell.pnl) / this.maxAbsPnl(), 1);
    const mix = 18 + strength * 62;

    if (cell.pnl > 0) return `color-mix(in srgb, #22c55e ${mix}%, rgba(34,197,94,0.06))`;
    if (cell.pnl < 0) return `color-mix(in srgb, #ef4444 ${mix}%, rgba(239,68,68,0.06))`;
    return 'rgba(148,163,184,0.18)';
  }

  protected cellBorder(cell: AccountHistoryHeatmapCell): string {
    if (!cell.trades) return '1px solid rgba(255,255,255,0.04)';
    if (cell.pnl > 0) return '1px solid rgba(34,197,94,0.28)';
    if (cell.pnl < 0) return '1px solid rgba(239,68,68,0.28)';
    return '1px solid rgba(148,163,184,0.24)';
  }

  protected cellTitle(dayLabel: string, hour: number, cell: AccountHistoryHeatmapCell): string {
    const slot = `${dayLabel} ${String(hour).padStart(2, '0')}:00 UTC`;
    if (!cell.trades) return `${slot}\nNo closed trades`;

    const pnlText = cell.pnl > 0
      ? `+$${Math.abs(cell.pnl).toFixed(2)}`
      : cell.pnl < 0
        ? `-$${Math.abs(cell.pnl).toFixed(2)}`
        : '$0.00';

    return `${slot}\nTrades: ${cell.trades}\nNet P&L: ${pnlText}`;
  }
}
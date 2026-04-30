import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';

export interface AccountHistoryCalendarDay {
  date: string;
  pnl: number;
  trades: number;
}

interface CalendarCell extends AccountHistoryCalendarDay {
  inRange: boolean;
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MAX_CALENDAR_DAYS = 180;

function parseUtcDateKey(dateKey: string): Date {
  return new Date(`${dateKey}T00:00:00.000Z`);
}

function addUtcDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

function startOfUtcWeek(date: Date): Date {
  const result = new Date(date);
  result.setUTCHours(0, 0, 0, 0);
  const shift = (result.getUTCDay() + 6) % 7;
  result.setUTCDate(result.getUTCDate() - shift);
  return result;
}

function formatUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatDayLabel(dateKey: string): string {
  return parseUtcDateKey(dateKey).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

@Component({
  selector: 'app-account-history-calendar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, MatTooltipModule],
  template: `
    <div class="calendar-card">
      <div class="calendar-header">
        <div>
          <div class="title-row">
            <h2>{{ title() }}</h2>
            @if (info(); as tooltip) {
              <span class="info-trigger" tabindex="0" [matTooltip]="tooltip" aria-label="Calendar information">
                <mat-icon>info</mat-icon>
              </span>
            }
          </div>
          <p>{{ subtitle() }}</p>
        </div>
        @if (rangeLabel(); as range) {
          <span class="range-pill">{{ range }}</span>
        }
      </div>

      @if (weeks().length) {
        <div class="calendar-summary">
          <div class="summary-pill profit">{{ summaryLabel('Best', bestDay()) }}</div>
          <div class="summary-pill loss">{{ summaryLabel('Worst', worstDay()) }}</div>
        </div>

        <div class="calendar-scroll">
          <div class="calendar-grid">
            <div class="day-labels">
              @for (day of dayLabels; track day) {
                <div class="day-label">{{ day }}</div>
              }
            </div>

            <div class="weeks-strip">
              @for (week of weeks(); track $index) {
                <div class="week-column">
                  @for (cell of week; track cell.date) {
                    <div
                      class="day-cell"
                      [class.out-of-range]="!cell.inRange"
                      [style.background]="cellBackground(cell)"
                      [attr.title]="cellTitle(cell)">
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        </div>
      } @else {
        <p class="empty-state">No closed trades available.</p>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .calendar-card {
      background: var(--ab-surface);
      border-radius: var(--ab-radius);
      padding: 20px;
      border: 1px solid var(--ab-border);
      min-width: 0;
    }

    .calendar-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 12px;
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

    .range-pill,
    .summary-pill {
      display: inline-flex;
      align-items: center;
      border-radius: 999px;
      padding: 4px 10px;
      font-size: 11px;
      border: 1px solid var(--ab-border);
      background: rgba(255, 255, 255, 0.03);
      color: var(--ab-text-secondary);
    }

    .summary-pill.profit {
      color: var(--ab-profit);
      border-color: color-mix(in srgb, var(--ab-profit) 35%, transparent);
    }

    .summary-pill.loss {
      color: var(--ab-loss);
      border-color: color-mix(in srgb, var(--ab-loss) 35%, transparent);
    }

    .calendar-summary {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 14px;
    }

    .calendar-scroll {
      overflow-x: auto;
      padding-bottom: 4px;
    }

    .calendar-grid {
      display: grid;
      grid-template-columns: 40px auto;
      gap: 8px;
      min-width: 680px;
    }

    .day-labels,
    .week-column {
      display: grid;
      grid-template-rows: repeat(7, 14px);
      gap: 4px;
    }

    .day-label {
      font-size: 11px;
      color: var(--ab-text-muted);
      line-height: 14px;
    }

    .weeks-strip {
      display: flex;
      gap: 4px;
    }

    .day-cell {
      width: 14px;
      height: 14px;
      border-radius: 4px;
      border: 1px solid rgba(255, 255, 255, 0.06);

      &.out-of-range {
        opacity: 0.35;
      }
    }

    .empty-state {
      margin: 0;
      color: var(--ab-text-muted);
      font-size: 12px;
    }
  `,
})
export class AccountHistoryCalendarComponent {
  title = input('Best / Worst Trading Days Calendar');
  subtitle = input('Daily realized P&L');
  info = input<string | null>(null);
  days = input.required<AccountHistoryCalendarDay[]>();

  protected readonly dayLabels = DAY_LABELS;

  private readonly sortedDays = computed(() => [...this.days()].sort((left, right) => left.date.localeCompare(right.date)));

  private readonly maxAbsPnl = computed(() => {
    let max = 0;
    for (const day of this.days()) {
      max = Math.max(max, Math.abs(day.pnl));
    }
    return max || 1;
  });

  protected readonly bestDay = computed(() => {
    const entries = this.days().filter((day) => day.trades > 0);
    if (!entries.length) return null;
    return entries.reduce((best, entry) => entry.pnl > best.pnl ? entry : best);
  });

  protected readonly worstDay = computed(() => {
    const entries = this.days().filter((day) => day.trades > 0);
    if (!entries.length) return null;
    return entries.reduce((worst, entry) => entry.pnl < worst.pnl ? entry : worst);
  });

  protected readonly rangeLabel = computed(() => {
    const entries = this.sortedDays();
    if (!entries.length) return '';
    return `${formatDayLabel(entries[0].date)} → ${formatDayLabel(entries[entries.length - 1].date)}`;
  });

  protected readonly weeks = computed<CalendarCell[][]>(() => {
    const entries = this.sortedDays();
    if (!entries.length) return [];

    const byDate = new Map(entries.map((entry) => [entry.date, entry]));
    const firstActual = parseUtcDateKey(entries[0].date);
    const lastActual = parseUtcDateKey(entries[entries.length - 1].date);
    const cappedFirst = entries.length > MAX_CALENDAR_DAYS
      ? addUtcDays(lastActual, -(MAX_CALENDAR_DAYS - 1))
      : firstActual;

    const start = startOfUtcWeek(cappedFirst);
    const end = addUtcDays(startOfUtcWeek(lastActual), 6);
    const weeks: CalendarCell[][] = [];
    let cursor = new Date(start);

    while (cursor <= end) {
      const week: CalendarCell[] = [];
      for (let index = 0; index < 7; index++) {
        const key = formatUtcDateKey(cursor);
        const entry = byDate.get(key);
        week.push({
          date: key,
          pnl: entry?.pnl ?? 0,
          trades: entry?.trades ?? 0,
          inRange: cursor >= cappedFirst && cursor <= lastActual,
        });
        cursor = addUtcDays(cursor, 1);
      }
      weeks.push(week);
    }

    return weeks;
  });

  protected cellBackground(cell: CalendarCell): string {
    if (!cell.inRange) return 'rgba(255,255,255,0.015)';
    if (!cell.trades) return 'rgba(255,255,255,0.03)';

    const strength = Math.min(Math.abs(cell.pnl) / this.maxAbsPnl(), 1);
    const mix = 16 + strength * 66;

    if (cell.pnl > 0) return `color-mix(in srgb, #22c55e ${mix}%, rgba(34,197,94,0.05))`;
    if (cell.pnl < 0) return `color-mix(in srgb, #ef4444 ${mix}%, rgba(239,68,68,0.05))`;
    return 'rgba(148,163,184,0.18)';
  }

  protected cellTitle(cell: CalendarCell): string {
    const dateLabel = formatDayLabel(cell.date);
    if (!cell.trades) return `${dateLabel}\nNo closed trades`;

    const pnlText = cell.pnl > 0
      ? `+$${Math.abs(cell.pnl).toFixed(2)}`
      : cell.pnl < 0
        ? `-$${Math.abs(cell.pnl).toFixed(2)}`
        : '$0.00';

    return `${dateLabel}\nTrades: ${cell.trades}\nNet P&L: ${pnlText}`;
  }

  protected summaryLabel(prefix: string, day: AccountHistoryCalendarDay | null): string {
    if (!day) return `${prefix}: —`;
    const pnlText = day.pnl > 0
      ? `+$${Math.abs(day.pnl).toFixed(2)}`
      : day.pnl < 0
        ? `-$${Math.abs(day.pnl).toFixed(2)}`
        : '$0.00';
    return `${prefix}: ${formatDayLabel(day.date)} (${pnlText})`;
  }
}
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { InfoPopoverComponent } from '../../../shared/components/info-popover/info-popover.component';

export interface AccountHistoryCalendarDay {
  date: string;
  pnl: number;
  trades: number;
  wins?: number;
  losses?: number;
  breakEven?: number;
  grossProfit?: number;
  grossLossAbs?: number;
}

interface CalendarCell extends AccountHistoryCalendarDay {
  inRange: boolean;
}

interface CalendarLegendTone {
  fill: string;
  border: string;
}

const DAY_LABELS = ['Mon', '', 'Wed', '', 'Fri', '', ''];
const MAX_CALENDAR_DAYS = 371;
const EMPTY_TONE: CalendarLegendTone = { fill: 'transparent', border: 'rgba(255,255,255,0.16)' };
const BREAK_EVEN_TONE: CalendarLegendTone = { fill: 'rgba(148,163,184,0.22)', border: 'rgba(148,163,184,0.42)' };
const PROFIT_TONES: CalendarLegendTone[] = [
  { fill: '#0e4429', border: '#175739' },
  { fill: '#006d32', border: '#0b7c3f' },
  { fill: '#26a641', border: '#2fb34b' },
  { fill: '#39d353', border: '#47df61' },
];
const LOSS_TONES: CalendarLegendTone[] = [
  { fill: '#4c0519', border: '#6b1128' },
  { fill: '#7f1d1d', border: '#9e2626' },
  { fill: '#b91c1c', border: '#cf2a2a' },
  { fill: '#ef4444', border: '#f35f5f' },
];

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

function formatMonthLabel(dateKey: string): string {
  return parseUtcDateKey(dateKey).toLocaleDateString('en-GB', {
    month: 'short',
    timeZone: 'UTC',
  });
}

function formatPnl(value: number): string {
  if (value > 0) return `+$${Math.abs(value).toFixed(2)}`;
  if (value < 0) return `-$${Math.abs(value).toFixed(2)}`;
  return '$0.00';
}

@Component({
  selector: 'app-account-history-calendar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, MatTooltipModule, InfoPopoverComponent],
  host: {
    '[attr.title]': 'null',
  },
  template: `
    <div class="calendar-card">
      <div class="calendar-header">
        <div>
          <div class="title-row">
            <h2>{{ title() }}</h2>
            @if (info(); as tooltip) {
              <app-info-popover [text]="tooltip" label="Calendar information" />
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
            <div class="months-spacer"></div>

            <div class="months-strip">
              @for (month of monthLabels(); track $index) {
                <div class="month-label">{{ month }}</div>
              }
            </div>

            <div class="day-labels">
              @for (day of dayLabels; track $index) {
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
                      [style.background]="cellFill(cell)"
                      [style.border-color]="cellBorder(cell)"
                      [matTooltip]="cellTooltip(cell)"
                      matTooltipPosition="above"
                      [attr.aria-label]="cellTooltip(cell)">
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        </div>

        <div class="calendar-footer">
          <span class="footer-note">Hover a day to inspect the daily summary.</span>

          <div class="legend-wrap">
            <span class="legend-label">No trades</span>
            <span class="legend-swatch" [style.background]="emptyTone.fill" [style.border-color]="emptyTone.border"></span>
            <span class="legend-label">Loss</span>
            @for (tone of lossLegend; track $index) {
              <span class="legend-swatch" [style.background]="tone.fill" [style.border-color]="tone.border"></span>
            }
            <span class="legend-label">Profit</span>
            @for (tone of profitLegend; track $index) {
              <span class="legend-swatch" [style.background]="tone.fill" [style.border-color]="tone.border"></span>
            }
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
      grid-template-rows: auto auto;
      gap: 8px;
      min-width: 820px;
      align-items: start;
    }

    .months-spacer {
      min-height: 16px;
    }

    .months-strip {
      display: flex;
      gap: 4px;
      min-height: 16px;
      align-items: flex-end;
    }

    .month-label {
      width: 14px;
      flex: 0 0 14px;
      font-size: 11px;
      line-height: 14px;
      color: var(--ab-text-secondary);
      white-space: nowrap;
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
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-sizing: border-box;

      &.out-of-range {
        opacity: 0.2;
      }
    }

    .calendar-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-top: 14px;
      flex-wrap: wrap;
    }

    .footer-note,
    .legend-label {
      font-size: 11px;
      color: var(--ab-text-muted);
    }

    .legend-wrap {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    .legend-swatch {
      width: 12px;
      height: 12px;
      border-radius: 4px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      box-sizing: border-box;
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
  protected readonly emptyTone = EMPTY_TONE;
  protected readonly profitLegend = PROFIT_TONES;
  protected readonly lossLegend = LOSS_TONES;

  private readonly sortedDays = computed(() => [...this.days()].sort((left, right) => left.date.localeCompare(right.date)));

  private readonly maxPositivePnl = computed(() => {
    let max = 0;
    for (const day of this.days()) {
      if (day.pnl > 0) max = Math.max(max, day.pnl);
    }
    return max || 1;
  });

  private readonly maxLossAbs = computed(() => {
    let max = 0;
    for (const day of this.days()) {
      if (day.pnl < 0) max = Math.max(max, Math.abs(day.pnl));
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

  protected readonly monthLabels = computed<string[]>(() => {
    const weeks = this.weeks();
    return weeks.map((week, index) => {
      const monthStartCell = week.find((cell) => cell.inRange && cell.date.slice(8, 10) === '01');
      if (monthStartCell) return formatMonthLabel(monthStartCell.date);

      if (index === 0) {
        const firstVisible = week.find((cell) => cell.inRange);
        return firstVisible ? formatMonthLabel(firstVisible.date) : '';
      }

      return '';
    });
  });

  protected cellFill(cell: CalendarCell): string {
    return this.cellTone(cell).fill;
  }

  protected cellBorder(cell: CalendarCell): string {
    return this.cellTone(cell).border;
  }

  protected cellTooltip(cell: CalendarCell): string {
    const dateLabel = formatDayLabel(cell.date);
    if (!cell.inRange) return `${dateLabel} • Outside visible history window`;
    if (!cell.trades) return `${dateLabel} • No closed trades`;

    const segments = [
      dateLabel,
      `${cell.trades} ${cell.trades === 1 ? 'trade' : 'trades'}`,
      `Net ${formatPnl(cell.pnl)}`,
      `Avg/trade ${formatPnl(cell.pnl / cell.trades)}`,
    ];

    if (cell.wins != null || cell.losses != null || cell.breakEven != null) {
      segments.push(`W/L/BE ${cell.wins ?? 0}/${cell.losses ?? 0}/${cell.breakEven ?? 0}`);
    }

    if ((cell.grossProfit ?? 0) > 0) {
      segments.push(`Gross profit +$${Math.abs(cell.grossProfit ?? 0).toFixed(2)}`);
    }

    if ((cell.grossLossAbs ?? 0) > 0) {
      segments.push(`Gross loss -$${Math.abs(cell.grossLossAbs ?? 0).toFixed(2)}`);
    }

    return segments.join(' • ');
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

  private cellTone(cell: CalendarCell): CalendarLegendTone {
    if (!cell.inRange) return { fill: 'rgba(255,255,255,0.015)', border: 'rgba(255,255,255,0.05)' };
    if (!cell.trades) return EMPTY_TONE;
    if (cell.pnl === 0) return BREAK_EVEN_TONE;

    const isProfit = cell.pnl > 0;
    const max = isProfit ? this.maxPositivePnl() : this.maxLossAbs();
    const ratio = Math.min(Math.abs(cell.pnl) / max, 1);
    const level = Math.min(3, Math.max(0, Math.ceil(ratio * 4) - 1));
    return isProfit ? PROFIT_TONES[level] : LOSS_TONES[level];
  }
}
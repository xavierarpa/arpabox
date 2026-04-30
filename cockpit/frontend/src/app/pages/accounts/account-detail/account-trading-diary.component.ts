import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ChartConfiguration } from 'chart.js';
import { AccountHistoryCalendarComponent, AccountHistoryCalendarDay } from './account-history-calendar.component';
import { ChartCardComponent } from '../../../shared/components/chart-card/chart-card.component';

export type TradingDiarySide = 'buy' | 'sell' | 'other';

export interface TradingDiaryTrade {
  id: string;
  symbol: string;
  pnl: number;
  size: number;
  closedAt: string;
  side: TradingDiarySide;
  session: 'Asia' | 'London' | 'New York' | 'Off-hours';
  dayIndex: number;
  hour: number;
  dateKey: string;
}

type TradingDiaryTab = 'daily-pnl' | 'daily-summary' | 'charts';

interface DailySummaryRow {
  dateKey: string;
  trades: number;
  buyTrades: number;
  sellTrades: number;
  totalSize: number;
  avgSize: number;
  netPnl: number;
}

interface DiaryStatCard {
  label: string;
  value: string;
  tone: 'neutral' | 'profit' | 'loss';
}

function fmtMoney(value: number | null | undefined, sign = false): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const prefix = sign && value >= 0 ? '+$' : value < 0 ? '-$' : '$';
  return `${prefix}${Math.abs(value).toFixed(2)}`;
}

function fmtDate(dateKey: string): string {
  if (!dateKey) return '—';
  return new Date(`${dateKey}T00:00:00.000Z`).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: '2-digit',
    timeZone: 'UTC',
  });
}

function colorTone(value: number): 'neutral' | 'profit' | 'loss' {
  if (!Number.isFinite(value) || value === 0) return 'neutral';
  return value > 0 ? 'profit' : 'loss';
}

function sizeBucketLabel(start: number, end: number, last: boolean): string {
  const left = fmtMoney(start);
  const right = fmtMoney(end);
  return last ? `${left}+` : `${left} - ${right}`;
}

@Component({
  selector: 'app-account-trading-diary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, MatTooltipModule, AccountHistoryCalendarComponent, ChartCardComponent],
  template: `
    <section class="diary-section">
      <div class="section-title-row">
        <div class="title-with-info">
          <h2>Trading Diary</h2>
          <span class="info-trigger" tabindex="0" [matTooltip]="help.overview" aria-label="Trading diary information">
            <mat-icon>info</mat-icon>
          </span>
        </div>
      </div>

      <div class="diary-top-grid">
        <div class="diary-panel">
          <div class="panel-header">
            <div class="title-with-info">
              <h3>Statistics</h3>
              <span class="info-trigger" tabindex="0" [matTooltip]="help.statistics" aria-label="Statistics information">
                <mat-icon>info</mat-icon>
              </span>
            </div>
          </div>

          <div class="stats-grid">
            @for (card of statsCards(); track card.label) {
              <div class="stat-card">
                <div class="stat-label">{{ card.label }}</div>
                <div class="stat-value"
                     [class.profit]="card.tone === 'profit'"
                     [class.loss]="card.tone === 'loss'">
                  {{ card.value }}
                </div>
              </div>
            }
          </div>
        </div>

        <div class="diary-panel">
          <div class="panel-header">
            <div class="title-with-info">
              <h3>Daily Summary</h3>
              <span class="info-trigger" tabindex="0" [matTooltip]="help.dailySummary" aria-label="Daily summary information">
                <mat-icon>info</mat-icon>
              </span>
            </div>
          </div>

          @if (dailyRows().length) {
            <div class="summary-table-wrap preview">
              <table class="summary-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th class="right">Trades</th>
                    <th class="right">Avg size</th>
                    <th class="right">Result</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of previewRows(); track row.dateKey) {
                    <tr>
                      <td class="mono accent">{{ fmtDate(row.dateKey) }}</td>
                      <td class="right">{{ row.trades }}</td>
                      <td class="right mono">{{ fmtMoney(row.avgSize) }}</td>
                      <td class="right mono" [class.profit]="row.netPnl > 0" [class.loss]="row.netPnl < 0">{{ fmtMoney(row.netPnl, true) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <p class="empty-state">No daily summary available.</p>
          }
        </div>
      </div>

      <div class="diary-tabs" role="tablist" aria-label="Trading diary views">
        <button type="button" class="diary-tab" role="tab"
                [class.active]="tab() === 'daily-pnl'"
                [attr.aria-selected]="tab() === 'daily-pnl'"
                (click)="setTab('daily-pnl')">
          P&amp;L Diario
        </button>
        <button type="button" class="diary-tab" role="tab"
                [class.active]="tab() === 'daily-summary'"
                [attr.aria-selected]="tab() === 'daily-summary'"
                (click)="setTab('daily-summary')">
          Resumen Diario
        </button>
        <button type="button" class="diary-tab" role="tab"
                [class.active]="tab() === 'charts'"
                [attr.aria-selected]="tab() === 'charts'"
                (click)="setTab('charts')">
          Gráficos
        </button>
      </div>

      @if (tab() === 'daily-pnl') {
        <app-account-history-calendar
          [days]="calendarDays()"
          title="P&amp;L Diario"
          subtitle="Calendario del resultado neto diario con el historial actual"
          [info]="help.dailyPnlCalendar">
        </app-account-history-calendar>
      } @else if (tab() === 'daily-summary') {
        <div class="diary-panel full-width">
          <div class="panel-header">
            <div class="title-with-info">
              <h3>Resumen Diario Detallado</h3>
              <span class="info-trigger" tabindex="0" [matTooltip]="help.dailySummaryDetailed" aria-label="Detailed daily summary information">
                <mat-icon>info</mat-icon>
              </span>
            </div>
          </div>

          @if (dailyRows().length) {
            <div class="summary-table-wrap detailed">
              <table class="summary-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th class="right">Trades</th>
                    <th class="right">Buy</th>
                    <th class="right">Sell</th>
                    <th class="right">Total size</th>
                    <th class="right">Avg size</th>
                    <th class="right">Result</th>
                  </tr>
                </thead>
                <tbody>
                  @for (row of dailyRows(); track row.dateKey) {
                    <tr>
                      <td class="mono accent">{{ fmtDate(row.dateKey) }}</td>
                      <td class="right">{{ row.trades }}</td>
                      <td class="right">{{ row.buyTrades }}</td>
                      <td class="right">{{ row.sellTrades }}</td>
                      <td class="right mono">{{ fmtMoney(row.totalSize) }}</td>
                      <td class="right mono">{{ fmtMoney(row.avgSize) }}</td>
                      <td class="right mono" [class.profit]="row.netPnl > 0" [class.loss]="row.netPnl < 0">{{ fmtMoney(row.netPnl, true) }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          } @else {
            <p class="empty-state">No daily summary available.</p>
          }
        </div>
      } @else {
        <div class="diary-charts-grid">
          <app-chart-card
            title="Hora de Cierre (UTC)"
            [config]="closeHourChart()"
            [maxHeight]="320"
            [info]="help.closeHourChart">
          </app-chart-card>

          <app-chart-card
            title="Compra vs Venta"
            [config]="buySellChart()"
            [maxHeight]="320"
            [info]="help.buySellChart">
          </app-chart-card>

          <app-chart-card
            title="Tamaño de Trade"
            [config]="tradeSizeChart()"
            [maxHeight]="320"
            [info]="help.tradeSizeChart">
          </app-chart-card>

          <app-chart-card
            title="Símbolo"
            [config]="symbolBreakdownChart()"
            [maxHeight]="320"
            [info]="help.symbolChart">
          </app-chart-card>
        </div>
      }
    </section>
  `,
  styles: `
    :host {
      display: block;
      min-width: 0;
    }

    .diary-section {
      display: flex;
      flex-direction: column;
      gap: 16px;
      min-width: 0;
    }

    .section-title-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .title-with-info {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }

    h2,
    h3 {
      margin: 0;
      color: var(--ab-text);
    }

    h2 {
      font-size: 1rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }

    h3 {
      font-size: 1.25rem;
      font-weight: 600;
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
      flex-shrink: 0;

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

    .diary-top-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      gap: 16px;

      @media (max-width: 1100px) {
        grid-template-columns: 1fr;
      }
    }

    .diary-panel {
      background: var(--ab-surface);
      border-radius: var(--ab-radius);
      padding: 20px;
      border: 1px solid var(--ab-border);
      min-width: 0;
    }

    .diary-panel.full-width {
      width: 100%;
    }

    .panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 16px;
    }

    .stats-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;

      @media (max-width: 760px) {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }

      @media (max-width: 520px) {
        grid-template-columns: 1fr;
      }
    }

    .stat-card {
      padding: 14px;
      border-radius: 12px;
      background: color-mix(in srgb, var(--ab-surface-alt) 68%, transparent);
      border: 1px solid rgba(255, 255, 255, 0.04);
    }

    .stat-label {
      font-size: 12px;
      color: var(--ab-text-muted);
      margin-bottom: 8px;
    }

    .stat-value {
      font-size: 22px;
      font-weight: 600;
      font-family: var(--ab-font-mono);
    }

    .diary-tabs {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px;
      border: 1px solid var(--ab-border);
      border-radius: 14px;
      background: var(--ab-surface);
      width: fit-content;
      max-width: 100%;
      flex-wrap: wrap;
    }

    .diary-tab {
      appearance: none;
      border: 0;
      border-radius: 10px;
      background: transparent;
      color: var(--ab-text-muted);
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.04em;
      padding: 10px 14px;
      cursor: pointer;

      &:hover {
        color: var(--ab-text);
        background: rgba(255, 255, 255, 0.04);
      }

      &.active {
        background: color-mix(in srgb, var(--ab-accent) 18%, transparent);
        color: var(--ab-text);
        box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--ab-accent) 38%, transparent);
      }
    }

    .summary-table-wrap {
      overflow: auto;
      border: 1px solid var(--ab-border);
      border-radius: 12px;
    }

    .summary-table-wrap.preview {
      max-height: 420px;
    }

    .summary-table-wrap.detailed {
      max-height: 560px;
    }

    .summary-table {
      width: 100%;
      border-collapse: collapse;
      min-width: 560px;
      font-size: 13px;
      white-space: nowrap;

      th,
      td {
        padding: 12px 14px;
        border-bottom: 1px solid var(--ab-border);
      }

      th {
        position: sticky;
        top: 0;
        z-index: 1;
        text-align: left;
        font-size: 11px;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: var(--ab-text-muted);
        background: var(--ab-surface-alt);
      }

      tr:last-child td {
        border-bottom: 0;
      }

      .right {
        text-align: right;
      }
    }

    .mono {
      font-family: var(--ab-font-mono);
    }

    .accent {
      color: #3ea6ff;
    }

    .profit {
      color: var(--ab-profit);
    }

    .loss {
      color: var(--ab-loss);
    }

    .diary-charts-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;

      @media (max-width: 900px) {
        grid-template-columns: 1fr;
      }
    }

    .empty-state {
      margin: 0;
      color: var(--ab-text-muted);
      font-size: 12px;
    }
  `,
})
export class AccountTradingDiaryComponent {
  trades = input.required<TradingDiaryTrade[]>();
  protected readonly tab = signal<TradingDiaryTab>('daily-pnl');

  protected readonly help = {
    overview: 'This block turns the closed-trade history into a diary view: summary metrics, daily rollups, a calendar of realized P&L, and small breakdown charts for timing, side, size, and symbols.',
    statistics: 'Statistics are computed only from the currently available closed trades. They do not use open positions, future candles, or any external market feed.',
    dailySummary: 'Preview of the most recent active trading days. Each row groups all closed trades for that UTC day.',
    dailySummaryDetailed: 'Detailed day-by-day rollup of the available closed-trade history. Buy/Sell counts are inferred from the closed trade side where available.',
    dailyPnlCalendar: 'Calendar heatmap of realized P&L by UTC day. Cell color intensity reflects the magnitude of the day result, and the tooltip shows daily trade count and net P&L.',
    closeHourChart: 'Breakdown of realized P&L by close hour in UTC. This shows when trades are being closed profitably or unprofitably within the available history.',
    buySellChart: 'Net realized P&L split by trade direction. Use it to see whether long or short trades are currently contributing more to results.',
    tradeSizeChart: 'Trades are grouped into size buckets using the notional size already present in the history payload. Bars show the net realized P&L generated by each size tier.',
    symbolChart: 'Compact symbol breakdown of realized P&L using the current history window. This is a quicker diagnostic view than the larger symbol chart above.',
  };

  protected readonly dailyRows = computed<DailySummaryRow[]>(() => {
    const byDay = new Map<string, { trades: number; buyTrades: number; sellTrades: number; totalSize: number; netPnl: number }>();

    for (const trade of this.trades()) {
      if (!trade.dateKey) continue;
      const current = byDay.get(trade.dateKey) ?? { trades: 0, buyTrades: 0, sellTrades: 0, totalSize: 0, netPnl: 0 };
      current.trades += 1;
      current.totalSize += trade.size;
      current.netPnl += trade.pnl;
      if (trade.side === 'buy') current.buyTrades += 1;
      if (trade.side === 'sell') current.sellTrades += 1;
      byDay.set(trade.dateKey, current);
    }

    return Array.from(byDay.entries())
      .map(([dateKey, value]) => ({
        dateKey,
        trades: value.trades,
        buyTrades: value.buyTrades,
        sellTrades: value.sellTrades,
        totalSize: value.totalSize,
        avgSize: value.trades ? value.totalSize / value.trades : 0,
        netPnl: value.netPnl,
      }))
      .sort((left, right) => right.dateKey.localeCompare(left.dateKey));
  });

  protected readonly previewRows = computed(() => this.dailyRows().slice(0, 10));

  protected readonly calendarDays = computed<AccountHistoryCalendarDay[]>(() =>
    this.dailyRows()
      .map((row) => ({ date: row.dateKey, pnl: row.netPnl, trades: row.trades }))
      .sort((left, right) => left.date.localeCompare(right.date)),
  );

  protected readonly statsCards = computed<DiaryStatCard[]>(() => {
    const trades = this.trades();
    const days = this.dailyRows();
    const wins = trades.filter((trade) => trade.pnl > 0).map((trade) => trade.pnl);
    const losses = trades.filter((trade) => trade.pnl < 0).map((trade) => trade.pnl);
    const symbols = new Set(trades.map((trade) => trade.symbol));
    const avgPnl = trades.length ? trades.reduce((sum, trade) => sum + trade.pnl, 0) / trades.length : 0;
    const avgDaily = days.length ? days.reduce((sum, day) => sum + day.netPnl, 0) / days.length : 0;
    const bestDay = days.reduce<DailySummaryRow | null>((best, row) => !best || row.netPnl > best.netPnl ? row : best, null);
    const worstDay = days.reduce<DailySummaryRow | null>((worst, row) => !worst || row.netPnl < worst.netPnl ? row : worst, null);

    return [
      { label: 'Closed Trades', value: String(trades.length), tone: 'neutral' },
      { label: 'Active Days', value: String(days.length), tone: 'neutral' },
      { label: 'Avg P&L / Trade', value: fmtMoney(avgPnl, true), tone: colorTone(avgPnl) },
      { label: 'Avg Daily P&L', value: fmtMoney(avgDaily, true), tone: colorTone(avgDaily) },
      { label: 'Avg Win', value: fmtMoney(wins.length ? wins.reduce((sum, value) => sum + value, 0) / wins.length : 0, true), tone: wins.length ? 'profit' : 'neutral' },
      { label: 'Avg Loss', value: fmtMoney(losses.length ? losses.reduce((sum, value) => sum + value, 0) / losses.length : 0, true), tone: losses.length ? 'loss' : 'neutral' },
      { label: 'Best Day', value: bestDay ? fmtMoney(bestDay.netPnl, true) : '—', tone: bestDay ? colorTone(bestDay.netPnl) : 'neutral' },
      { label: 'Worst Day', value: worstDay ? fmtMoney(worstDay.netPnl, true) : '—', tone: worstDay ? colorTone(worstDay.netPnl) : 'neutral' },
      { label: 'Active Symbols', value: String(symbols.size), tone: 'neutral' },
    ];
  });

  protected readonly closeHourChart = computed<ChartConfiguration>(() => {
    const buckets = Array.from({ length: 24 }, (_, hour) => ({
      label: `${String(hour).padStart(2, '0')}:00`,
      pnl: 0,
      trades: 0,
    }));

    for (const trade of this.trades()) {
      const bucket = buckets[trade.hour];
      if (!bucket) continue;
      bucket.pnl += trade.pnl;
      bucket.trades += 1;
    }

    return {
      type: 'bar',
      data: {
        labels: buckets.map((bucket) => bucket.label),
        datasets: [{
          data: buckets.map((bucket) => bucket.pnl),
          backgroundColor: buckets.map((bucket) => bucket.pnl > 0 ? '#36d7cc' : bucket.pnl < 0 ? '#ef4444' : '#666666'),
          borderRadius: 4,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `Net P&L: ${fmtMoney(Number(ctx.raw ?? 0), true)}`,
              afterBody: (items) => {
                const bucket = buckets[items[0]?.dataIndex ?? -1];
                return bucket ? [`Trades: ${bucket.trades}`] : [];
              },
            },
          },
        },
        scales: {
          x: {
            ticks: { color: '#aaa', maxRotation: 65, minRotation: 65 },
            grid: { display: false },
          },
          y: {
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
        },
      },
    };
  });

  protected readonly buySellChart = computed<ChartConfiguration>(() => {
    const rows = [
      { label: 'Sell', pnl: 0 },
      { label: 'Buy', pnl: 0 },
      { label: 'Other', pnl: 0 },
    ];

    for (const trade of this.trades()) {
      if (trade.side === 'buy') rows[1].pnl += trade.pnl;
      else if (trade.side === 'sell') rows[0].pnl += trade.pnl;
      else rows[2].pnl += trade.pnl;
    }

    const filtered = rows.filter((row) => row.label !== 'Other' || row.pnl !== 0);

    return {
      type: 'bar',
      data: {
        labels: filtered.map((row) => row.label),
        datasets: [{
          data: filtered.map((row) => row.pnl),
          backgroundColor: filtered.map((row) => row.pnl > 0 ? '#16a34a' : row.pnl < 0 ? '#c1121f' : '#666666'),
          borderRadius: 4,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `Net P&L: ${fmtMoney(Number(ctx.raw ?? 0), true)}`,
            },
          },
        },
        scales: {
          x: {
            ticks: { color: '#ccc' },
            grid: { display: false },
          },
          y: {
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
        },
      },
    };
  });

  protected readonly tradeSizeChart = computed<ChartConfiguration>(() => {
    const trades = this.trades().filter((trade) => Number.isFinite(trade.size) && trade.size > 0);
    if (!trades.length) {
      return {
        type: 'bar',
        data: { labels: [], datasets: [{ data: [] }] },
      };
    }

    const sizes = trades.map((trade) => trade.size);
    const min = Math.min(...sizes);
    const max = Math.max(...sizes);
    const bucketCount = Math.min(6, Math.max(3, Math.ceil(Math.sqrt(trades.length))));
    const step = max === min ? max || 1 : (max - min) / bucketCount;
    const buckets = Array.from({ length: bucketCount }, (_, index) => ({
      start: min + step * index,
      end: index === bucketCount - 1 ? max : min + step * (index + 1),
      pnl: 0,
      trades: 0,
    }));

    for (const trade of trades) {
      const index = step === 0 ? 0 : Math.min(bucketCount - 1, Math.floor((trade.size - min) / step));
      buckets[index].pnl += trade.pnl;
      buckets[index].trades += 1;
    }

    return {
      type: 'bar',
      data: {
        labels: buckets.map((bucket, index) => sizeBucketLabel(bucket.start, bucket.end, index === bucketCount - 1)),
        datasets: [{
          data: buckets.map((bucket) => bucket.pnl),
          backgroundColor: buckets.map((bucket) => bucket.pnl > 0 ? '#36d7cc' : bucket.pnl < 0 ? '#ef4444' : '#666666'),
          borderRadius: 4,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `Net P&L: ${fmtMoney(Number(ctx.raw ?? 0), true)}`,
              afterBody: (items) => {
                const bucket = buckets[items[0]?.dataIndex ?? -1];
                return bucket ? [`Trades: ${bucket.trades}`] : [];
              },
            },
          },
        },
        scales: {
          x: {
            ticks: { color: '#aaa', maxRotation: 90, minRotation: 90 },
            grid: { display: false },
          },
          y: {
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
        },
      },
    };
  });

  protected readonly symbolBreakdownChart = computed<ChartConfiguration>(() => {
    const rows = Array.from(this.trades().reduce((map, trade) => {
      map.set(trade.symbol, (map.get(trade.symbol) ?? 0) + trade.pnl);
      return map;
    }, new Map<string, number>()).entries())
      .map(([symbol, pnl]) => ({ symbol, pnl }))
      .sort((left, right) => right.pnl - left.pnl)
      .slice(0, 8);

    return {
      type: 'bar',
      data: {
        labels: rows.map((row) => row.symbol),
        datasets: [{
          data: rows.map((row) => row.pnl),
          backgroundColor: rows.map((row) => row.pnl > 0 ? '#16a34a' : row.pnl < 0 ? '#c1121f' : '#666666'),
          borderRadius: 4,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `Net P&L: ${fmtMoney(Number(ctx.raw ?? 0), true)}`,
            },
          },
        },
        scales: {
          x: {
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
          y: {
            ticks: { color: '#ccc' },
            grid: { display: false },
          },
        },
      },
    };
  });

  protected setTab(tab: TradingDiaryTab): void {
    this.tab.set(tab);
  }

  protected readonly fmtDate = fmtDate;
  protected readonly fmtMoney = fmtMoney;
}

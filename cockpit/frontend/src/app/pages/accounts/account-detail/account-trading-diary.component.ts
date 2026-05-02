import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { InfoPopoverComponent } from '../../../shared/components/info-popover/info-popover.component';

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

export interface TradingDiaryStatCard {
  label: string;
  value: string;
  tone: 'neutral' | 'profit' | 'loss';
}

interface DailySummaryRow {
  dateKey: string;
  trades: number;
  buyTrades: number;
  sellTrades: number;
  totalSize: number;
  avgSize: number;
  netPnl: number;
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

@Component({
  selector: 'app-account-trading-diary',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [InfoPopoverComponent],
  template: `
    <section class="diary-section">
      @if (showSectionTitle()) {
        <div class="section-title-row">
          <div class="title-with-info">
            <h2>Trading Diary</h2>
            <app-info-popover [text]="help.overview" label="Trading diary information" />
          </div>
        </div>
      }

      @if (showStatistics()) {
        <div class="diary-panel full-width">
          <div class="panel-header">
            <div class="title-with-info">
              <h3>Statistics</h3>
              <app-info-popover [text]="help.statistics" label="Statistics information" />
            </div>
          </div>

          <div class="stats-grid">
            @for (card of combinedStatsCards(); track card.label) {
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
      }

      @if (showDetailedSummary()) {
        <div class="diary-panel full-width">
          <div class="panel-header">
            <div class="title-with-info">
              <h3>Resumen Diario Detallado</h3>
              <app-info-popover [text]="help.dailySummaryDetailed" label="Detailed daily summary information" />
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
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;

      @media (max-width: 1180px) {
        grid-template-columns: repeat(3, minmax(0, 1fr));
      }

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

    .summary-table-wrap {
      overflow: auto;
      border: 1px solid var(--ab-border);
      border-radius: 12px;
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

    .empty-state {
      margin: 0;
      color: var(--ab-text-muted);
      font-size: 12px;
    }
  `,
})
export class AccountTradingDiaryComponent {
  trades = input.required<TradingDiaryTrade[]>();
  extraStats = input<TradingDiaryStatCard[]>([]);
  showSectionTitle = input(true);
  showStatistics = input(true);
  showDetailedSummary = input(true);

  protected readonly help = {
    overview: 'This block turns the closed-trade history into a diary view with summary metrics and day-by-day rollups based on the currently available history window.',
    statistics: 'This section combines account-level snapshot metrics with trading-diary metrics computed from the currently available closed-trade history. Duplicate labels are collapsed automatically.',
    dailySummaryDetailed: 'Detailed day-by-day rollup of the available closed-trade history. Buy/Sell counts are inferred from the closed trade side where available.',
  };

  protected readonly dailyRows = computed<DailySummaryRow[]>(() => {
    const byDay = new Map<string, { trades: number; buyTrades: number; sellTrades: number; totalSize: number; netPnl: number }>();

    for (const trade of this.trades()) {
      if (!trade.dateKey) continue;

      const current = byDay.get(trade.dateKey) ?? {
        trades: 0,
        buyTrades: 0,
        sellTrades: 0,
        totalSize: 0,
        netPnl: 0,
      };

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

  protected readonly statsCards = computed<TradingDiaryStatCard[]>(() => {
    const trades = this.trades();
    const days = this.dailyRows();
    const wins = trades.filter((trade) => trade.pnl > 0).map((trade) => trade.pnl);
    const losses = trades.filter((trade) => trade.pnl < 0).map((trade) => trade.pnl);
    const symbols = new Set(trades.map((trade) => trade.symbol));
    const avgPnl = trades.length ? trades.reduce((sum, trade) => sum + trade.pnl, 0) / trades.length : 0;
    const avgDaily = days.length ? days.reduce((sum, day) => sum + day.netPnl, 0) / days.length : 0;
    const bestTrade = trades.reduce<typeof trades[number] | null>((best, trade) => !best || trade.pnl > best.pnl ? trade : best, null);
    const worstTrade = trades.reduce<typeof trades[number] | null>((worst, trade) => !worst || trade.pnl < worst.pnl ? trade : worst, null);

    return [
      { label: 'Closed Trades', value: String(trades.length), tone: 'neutral' },
      { label: 'Active Days', value: String(days.length), tone: 'neutral' },
      { label: 'Avg P&L / Trade', value: fmtMoney(avgPnl, true), tone: colorTone(avgPnl) },
      { label: 'Avg Daily P&L', value: fmtMoney(avgDaily, true), tone: colorTone(avgDaily) },
      {
        label: 'Avg Win',
        value: fmtMoney(wins.length ? wins.reduce((sum, value) => sum + value, 0) / wins.length : 0, true),
        tone: wins.length ? 'profit' : 'neutral',
      },
      {
        label: 'Avg Loss',
        value: fmtMoney(losses.length ? losses.reduce((sum, value) => sum + value, 0) / losses.length : 0, true),
        tone: losses.length ? 'loss' : 'neutral',
      },
      {
        label: 'Best',
        value: bestTrade ? fmtMoney(bestTrade.pnl, true) : '—',
        tone: bestTrade ? colorTone(bestTrade.pnl) : 'neutral',
      },
      {
        label: 'Worst',
        value: worstTrade ? fmtMoney(worstTrade.pnl, true) : '—',
        tone: worstTrade ? colorTone(worstTrade.pnl) : 'neutral',
      },
      { label: 'Active Symbols', value: String(symbols.size), tone: 'neutral' },
    ];
  });

  protected readonly combinedStatsCards = computed<TradingDiaryStatCard[]>(() => {
    const seen = new Set<string>();

    return [...this.extraStats(), ...this.statsCards()].filter((card) => {
      const key = card.label.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  });

  protected readonly fmtDate = fmtDate;
  protected readonly fmtMoney = fmtMoney;
}

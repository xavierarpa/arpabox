import { Component, ChangeDetectionStrategy, input, computed, signal } from '@angular/core';
import { DerivedTrade } from '../../../../shared/models/backtest.models';
import { formatDuration } from '../../../../shared/utils/backtest-charts.util';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';

type SortKey = keyof DerivedTrade | 'index';
type SortDir = 'asc' | 'desc';

interface Column {
  key: SortKey;
  label: string;
  align?: 'right' | 'center';
  format?: (t: DerivedTrade, i: number) => string;
  colorFn?: (t: DerivedTrade) => string;
}

@Component({
  selector: 'app-trade-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, MatButtonModule],
  templateUrl: './trade-table.component.html',
  styleUrl: './trade-table.component.scss',
})
export class TradeTableComponent {
  trades = input.required<DerivedTrade[]>();

  protected sortKey = signal<SortKey>('index');
  protected sortDir = signal<SortDir>('asc');

  protected readonly columns: Column[] = [
    { key: 'index', label: '#', align: 'center', format: (_t, i) => `${i + 1}` },
    { key: 'symbol', label: 'Symbol' },
    { key: 'dir', label: 'Dir', format: t => t.dir === 'LONG' ? '▲ LONG' : '▼ SHORT',
      colorFn: t => t.dir === 'LONG' ? 'var(--ab-profit)' : 'var(--ab-loss)' },
    { key: 'entry', label: 'Entry', align: 'right', format: t => t.entry.toFixed(5) },
    { key: 'sl_initial', label: 'SL', align: 'right', format: t => t.sl_initial.toFixed(5) },
    { key: 'exit', label: 'Exit', align: 'right', format: t => t.exit.toFixed(5) },
    { key: 'pnl', label: 'P&L', align: 'right',
      format: t => (t.pnl >= 0 ? '+' : '') + t.pnl.toFixed(2),
      colorFn: t => t.pnl > 0 ? 'var(--ab-profit)' : t.pnl < 0 ? 'var(--ab-loss)' : 'var(--ab-text-muted)' },
    { key: 'r_multiple', label: 'R', align: 'right',
      format: t => t.r_multiple.toFixed(2) + 'R',
      colorFn: t => t.r_multiple > 0 ? 'var(--ab-profit)' : t.r_multiple < 0 ? 'var(--ab-loss)' : 'var(--ab-text-muted)' },
    { key: 't_in', label: 'Duration', align: 'right',
      format: t => formatDuration(t.t_in, t.t_out) },
    { key: 'reason', label: 'Reason' },
  ];

  protected sortedTrades = computed(() => {
    const trades = this.trades();
    const key = this.sortKey();
    const dir = this.sortDir();

    const indexed = trades.map((t, i) => ({ trade: t, index: i }));

    indexed.sort((a, b) => {
      let va: number | string;
      let vb: number | string;

      if (key === 'index') {
        va = a.index;
        vb = b.index;
      } else {
        va = a.trade[key] as number | string;
        vb = b.trade[key] as number | string;
      }

      if (typeof va === 'string' && typeof vb === 'string') {
        return dir === 'asc' ? va.localeCompare(vb) : vb.localeCompare(va);
      }
      return dir === 'asc' ? (va as number) - (vb as number) : (vb as number) - (va as number);
    });

    return indexed;
  });

  protected toggleSort(key: SortKey): void {
    if (this.sortKey() === key) {
      this.sortDir.set(this.sortDir() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortKey.set(key);
      this.sortDir.set('asc');
    }
  }

  protected getSortIcon(key: SortKey): string {
    if (this.sortKey() !== key) return '';
    return this.sortDir() === 'asc' ? 'arrow_upward' : 'arrow_downward';
  }

  protected getCellValue(col: Column, trade: DerivedTrade, index: number): string {
    return col.format ? col.format(trade, index) : String(trade[col.key as keyof DerivedTrade]);
  }

  protected getCellColor(col: Column, trade: DerivedTrade): string | null {
    return col.colorFn ? col.colorFn(trade) : null;
  }
}

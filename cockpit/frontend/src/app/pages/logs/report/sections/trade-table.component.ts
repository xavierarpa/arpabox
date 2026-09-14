import { Component, ChangeDetectionStrategy, input, computed, signal, OnInit } from '@angular/core';
import { DerivedTrade } from '../../../../shared/models/backtest.models';
import { formatDuration } from '../../../../shared/utils/backtest-charts.util';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatTooltipModule } from '@angular/material/tooltip';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';

type SortKey = keyof DerivedTrade | 'index';
type SortDir = 'asc' | 'desc';

interface Column {
  key: SortKey;
  label: string;
  tooltip?: string;
  align?: 'right' | 'center';
  format?: (t: DerivedTrade, i: number) => string;
  colorFn?: (t: DerivedTrade) => string;
}

interface ColumnState {
  key: string;
  visible: boolean;
}

const STORAGE_KEY = 'ab-trade-table-columns';

@Component({
  selector: 'app-trade-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, MatButtonModule, MatTooltipModule, DragDropModule],
  templateUrl: './trade-table.component.html',
  styleUrl: './trade-table.component.scss',
})
export class TradeTableComponent implements OnInit {
  trades = input.required<DerivedTrade[]>();

  protected sortKey = signal<SortKey>('index');
  protected sortDir = signal<SortDir>('asc');
  protected configOpen = signal(false);

  protected readonly allColumns: Column[] = [
    { key: 'index', label: '#', align: 'center', tooltip: 'Trade number (sorted by entry time)', format: (_t, i) => `${i + 1}` },
    { key: 'symbol', label: 'Symbol', tooltip: 'Instrument traded' },
    { key: 'dir', label: 'Dir', tooltip: 'Trade direction', format: t => t.dir === 'LONG' ? '▲ LONG' : '▼ SHORT',
      colorFn: t => t.dir === 'LONG' ? 'var(--ab-profit)' : 'var(--ab-loss)' },
    { key: 'entry', label: 'Entry', align: 'right', tooltip: 'Entry price', format: t => t.entry.toFixed(5) },
    { key: 'sl_initial', label: 'SL', align: 'right', tooltip: 'Initial stop-loss price', format: t => t.sl_initial.toFixed(5) },
    { key: 'tp_initial', label: 'TP', align: 'right', tooltip: 'Initial take-profit price', format: t => t.tp_initial ? t.tp_initial.toFixed(5) : '—' },
    { key: 'exit', label: 'Exit', align: 'right', tooltip: 'Exit price', format: t => t.exit.toFixed(5) },
    { key: 'lot_size', label: 'Quantity', align: 'right', tooltip: 'Reported strategy units, not necessarily broker lots. A ~ prefix marks a legacy 1%-risk estimate.',
      format: t => t.lot_size ? (t.quantity_source === 'estimated' ? '~' : '') + t.lot_size.toFixed(4) : '—' },
    { key: 'risk_price', label: 'SL distance', align: 'right', tooltip: 'Absolute entry-to-initial-stop distance in price units, not assumed Forex pips.',
      format: t => t.risk_price > 0 ? t.risk_price.toFixed(5) : '—' },
    { key: 'rr_ratio', label: 'R:R', align: 'right', tooltip: 'Reward:Risk — from TP if set, otherwise realized from exit',
      format: t => t.rr_ratio ? t.rr_ratio.toFixed(2) : '—' },
    { key: 'mae', label: 'MAE', align: 'right', tooltip: 'Max Adverse Excursion — worst drawdown during trade (in R)',
      format: t => t.mae ? t.mae.toFixed(2) + 'R' : '—',
      colorFn: () => 'var(--ab-loss)' },
    { key: 'mfe', label: 'MFE', align: 'right', tooltip: 'Max Favorable Excursion — best unrealized profit during trade (in R)',
      format: t => t.mfe ? t.mfe.toFixed(2) + 'R' : '—',
      colorFn: () => 'var(--ab-profit)' },
    { key: 'pnl', label: 'P&L', align: 'right', tooltip: 'Reported net P&L when present. A ~ prefix marks an estimate, not a recorded execution result.',
      format: t => (t.pnl_source === 'estimated' ? '~' : '') + (t.pnl >= 0 ? '+' : '') + t.pnl.toFixed(2),
      colorFn: t => t.pnl > 0 ? 'var(--ab-profit)' : t.pnl < 0 ? 'var(--ab-loss)' : 'var(--ab-text-muted)' },
    { key: 'r_multiple', label: 'R', align: 'right', tooltip: 'R-multiple — profit normalized by initial risk',
      format: t => t.risk_price > 0 || (t.risk_amount ?? 0) > 0 ? t.r_multiple.toFixed(2) + 'R' : '—',
      colorFn: t => t.r_multiple > 0 ? 'var(--ab-profit)' : t.r_multiple < 0 ? 'var(--ab-loss)' : 'var(--ab-text-muted)' },
    { key: 'sl_count', label: 'SL Moves', align: 'center', tooltip: 'Number of stop-loss adjustments (trails, BE moves)',
      format: t => String(t.sl_count) },
    { key: 'tp_count', label: 'TP Moves', align: 'center', tooltip: 'Number of take-profit adjustments',
      format: t => String(t.tp_count) },
    { key: 'entry_date', label: 'Entry Date', align: 'right', tooltip: 'Entry date (UTC). Shows time if intraday' },
    { key: 'exit_date', label: 'Exit Date', align: 'right', tooltip: 'Exit date (UTC). Shows time if intraday' },
    { key: 'day_of_week', label: 'Day', tooltip: 'Day of week at entry (UTC)' },
    { key: 'cumulative_r', label: 'Cum. R', align: 'right', tooltip: 'Cumulative R-multiples — running equity in risk units',
      format: t => (t.cumulative_r >= 0 ? '+' : '') + t.cumulative_r.toFixed(2) + 'R',
      colorFn: t => t.cumulative_r > 0 ? 'var(--ab-profit)' : t.cumulative_r < 0 ? 'var(--ab-loss)' : 'var(--ab-text-muted)' },
    { key: 'duration_ms', label: 'Duration', align: 'right', tooltip: 'Trade duration from entry to exit',
      format: t => formatDuration(t.t_in, t.t_out) },
    { key: 'reason', label: 'Reason', tooltip: 'Exit reason (SL hit, TP hit, End of data, etc.)' },
  ];

  /** Ordered column keys + visibility — drives both table and config panel */
  protected columnOrder = signal<ColumnState[]>([]);

  /** Map for O(1) column lookup */
  private columnMap = new Map<string, Column>();

  /** Visible columns in user-defined order */
  protected visibleColumns = computed(() => {
    const order = this.columnOrder();
    return order
      .filter(s => s.visible)
      .map(s => this.columnMap.get(s.key)!)
      .filter(Boolean);
  });

  /** Config panel items (all columns in order, with visibility) */
  protected configItems = computed(() => {
    const order = this.columnOrder();
    return order.map(s => ({
      ...s,
      label: this.columnMap.get(s.key)?.label ?? s.key,
    }));
  });

  ngOnInit(): void {
    for (const col of this.allColumns) {
      this.columnMap.set(col.key as string, col);
    }
    this.columnOrder.set(this.loadColumnState());
  }

  protected toggleConfig(): void {
    this.configOpen.update(v => !v);
  }

  protected toggleColumnVisibility(key: string): void {
    this.columnOrder.update(order =>
      order.map(s => s.key === key ? { ...s, visible: !s.visible } : s),
    );
    this.saveColumnState();
  }

  protected onColumnDrop(event: CdkDragDrop<ColumnState[]>): void {
    this.columnOrder.update(order => {
      const copy = [...order];
      moveItemInArray(copy, event.previousIndex, event.currentIndex);
      return copy;
    });
    this.saveColumnState();
  }

  protected deselectAll(): void {
    this.columnOrder.update(order =>
      order.map(s => ({ ...s, visible: false })),
    );
    this.saveColumnState();
  }

  private static readonly ANALYSIS_PRESET = new Set([
    'index', 'symbol', 'dir', 'mae', 'mfe', 'sl_count', 'tp_count', 'r_multiple', 'duration_ms', 'reason',
  ]);

  protected presetAnalysis(): void {
    this.columnOrder.update(order =>
      order.map(s => ({ ...s, visible: TradeTableComponent.ANALYSIS_PRESET.has(s.key) })),
    );
    this.saveColumnState();
  }

  protected resetColumns(): void {
    const defaultState = this.allColumns.map(c => ({ key: c.key as string, visible: true }));
    this.columnOrder.set(defaultState);
    localStorage.removeItem(STORAGE_KEY);
  }

  private loadColumnState(): ColumnState[] {
    const defaultState = this.allColumns.map(c => ({ key: c.key as string, visible: true }));
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState;
      const saved: ColumnState[] = JSON.parse(raw);
      // Validate: keep only known keys, append any new columns
      const knownKeys = new Set(this.allColumns.map(c => c.key as string));
      const validSaved = saved
        .map(s => s.key === 'risk_pips' ? { ...s, key: 'risk_price' } : s)
        .filter(s => knownKeys.has(s.key));
      const savedKeys = new Set(validSaved.map(s => s.key));
      const missing = defaultState.filter(s => !savedKeys.has(s.key));
      return [...validSaved, ...missing];
    } catch {
      return defaultState;
    }
  }

  private saveColumnState(): void {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(this.columnOrder()));
  }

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

import { Component, ChangeDetectionStrategy, input, output, computed, signal } from '@angular/core';
import { MatTableModule } from '@angular/material/table';
import { MatSortModule, Sort } from '@angular/material/sort';
import { InstrumentSummary } from '../../../../shared/models/backtest.models';

interface Row {
  symbol: string;
  trades: number;
  winRate: number;
  netPnl: number;
  profitFactor: number;
  sharpe: number;
  maxDd: number;
  expectancy: number;
  riskOfRuin: number;
}

@Component({
  selector: 'app-instrument-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatTableModule, MatSortModule],
  template: `
    <div class="section-card">
      <h3>Instrument Comparison</h3>
      <div class="table-wrap">
        <table mat-table [dataSource]="rows()" matSort (matSortChange)="sortData($event)">
          <ng-container matColumnDef="symbol">
            <th mat-header-cell *matHeaderCellDef mat-sort-header>Symbol</th>
            <td mat-cell *matCellDef="let r">
              <a class="symbol-link" (click)="symbolSelected.emit(r.symbol)">{{ r.symbol }}</a>
            </td>
          </ng-container>
          <ng-container matColumnDef="trades">
            <th mat-header-cell *matHeaderCellDef mat-sort-header>Trades</th>
            <td mat-cell *matCellDef="let r">{{ r.trades }}</td>
          </ng-container>
          <ng-container matColumnDef="winRate">
            <th mat-header-cell *matHeaderCellDef mat-sort-header>Win %</th>
            <td mat-cell *matCellDef="let r" [class]="r.winRate >= 50 ? 'positive' : 'negative'">
              {{ r.winRate.toFixed(1) }}%
            </td>
          </ng-container>
          <ng-container matColumnDef="netPnl">
            <th mat-header-cell *matHeaderCellDef mat-sort-header>Net P&L</th>
            <td mat-cell *matCellDef="let r" [class]="r.netPnl >= 0 ? 'positive' : 'negative'">
              {{ r.netPnl.toFixed(2) }}
            </td>
          </ng-container>
          <ng-container matColumnDef="profitFactor">
            <th mat-header-cell *matHeaderCellDef mat-sort-header>PF</th>
            <td mat-cell *matCellDef="let r">{{ r.profitFactor.toFixed(2) }}</td>
          </ng-container>
          <ng-container matColumnDef="sharpe">
            <th mat-header-cell *matHeaderCellDef mat-sort-header>Sharpe</th>
            <td mat-cell *matCellDef="let r">{{ r.sharpe.toFixed(2) }}</td>
          </ng-container>
          <ng-container matColumnDef="maxDd">
            <th mat-header-cell *matHeaderCellDef mat-sort-header>Max DD %</th>
            <td mat-cell *matCellDef="let r" class="negative">{{ r.maxDd.toFixed(2) }}%</td>
          </ng-container>
          <ng-container matColumnDef="expectancy">
            <th mat-header-cell *matHeaderCellDef mat-sort-header>Expect.</th>
            <td mat-cell *matCellDef="let r" [class]="r.expectancy >= 0 ? 'positive' : 'negative'">
              {{ r.expectancy.toFixed(2) }}
            </td>
          </ng-container>
          <ng-container matColumnDef="riskOfRuin">
            <th mat-header-cell *matHeaderCellDef mat-sort-header>RoR</th>
            <td mat-cell *matCellDef="let r" [class]="r.riskOfRuin > 0.5 ? 'negative' : 'neutral'">
              {{ r.riskOfRuin.toFixed(2) }}
            </td>
          </ng-container>

          <tr mat-header-row *matHeaderRowDef="columns"></tr>
          <tr mat-row *matRowDef="let row; columns: columns;"></tr>
        </table>
      </div>
    </div>
  `,
  styles: `
    :host { display: block; }
    .section-card {
      background: var(--ab-card-bg, #0a0a0a);
      border: 1px solid var(--ab-border, #333);
      border-radius: var(--ab-radius, 8px);
      padding: 16px;
    }
    h3 { margin: 0 0 12px; font-size: 16px; font-weight: 600; color: var(--ab-text, #fff); }
    .table-wrap { overflow-x: auto; }

    table {
      width: 100%;
      background: transparent;
    }
    ::ng-deep .mat-mdc-table { background: transparent !important; }
    ::ng-deep .mat-mdc-header-row { background: var(--ab-surface, #0a0a0a) !important; }
    ::ng-deep .mat-mdc-header-cell {
      color: var(--ab-text-secondary, #ccc) !important;
      border-bottom-color: var(--ab-border, #333) !important;
      font-weight: 600;
    }
    ::ng-deep .mat-mdc-row {
      background: transparent !important;
      &:hover { background: var(--ab-surface-hover, #1a1a1a) !important; }
    }
    ::ng-deep .mat-mdc-cell {
      color: var(--ab-text, #fff) !important;
      border-bottom-color: var(--ab-border, #333) !important;
    }
    ::ng-deep .mat-sort-header-arrow { color: var(--ab-text-secondary, #ccc) !important; }

    .positive { color: var(--ab-profit, #22c55e) !important; }
    .negative { color: var(--ab-loss, #ef4444) !important; }
    .neutral { color: var(--ab-text, #fff) !important; }
    .symbol-link {
      color: var(--ab-accent, #3b82f6);
      cursor: pointer;
      text-decoration: none;
      &:hover { text-decoration: underline; }
    }
  `,
})
export class InstrumentTableComponent {
  instrumentSummaries = input.required<Record<string, InstrumentSummary>>();
  symbolSelected = output<string>();

  readonly columns = ['symbol', 'trades', 'winRate', 'netPnl', 'profitFactor', 'sharpe', 'maxDd', 'expectancy', 'riskOfRuin'];

  private sortState = signal<Sort>({ active: 'netPnl', direction: 'desc' });

  rows = computed<Row[]>(() => {
    const data = this.instrumentSummaries();
    const sort = this.sortState();
    const rows: Row[] = Object.entries(data).map(([symbol, s]) => ({
      symbol,
      trades: this.metricNumber(s.metrics, 'total_trades', 'totalTrades'),
      winRate: this.metricNumber(s.metrics, 'win_rate', 'winRate') * 100,
      netPnl: this.metricNumber(s.metrics, 'net_pnl', 'netPnl'),
      profitFactor: this.metricNumber(s.metrics, 'profit_factor', 'profitFactor'),
      sharpe: this.metricNumber(s.metrics, 'sharpe_ratio', 'sharpeRatio'),
      maxDd: this.metricNumber(s.metrics, 'max_drawdown_pct', 'maxDrawdownPct'),
      expectancy: this.metricNumber(s.metrics, 'expectancy', 'expectancy'),
      riskOfRuin: this.metricNumber(s.metrics, 'risk_of_ruin', 'riskOfRuin'),
    }));
    return this.applySorting(rows, sort);
  });

  sortData(sort: Sort): void {
    this.sortState.set(sort);
  }

  private applySorting(rows: Row[], sort: Sort): Row[] {
    const { active, direction } = sort;
    if (!active || !direction) return rows;
    const dir = direction === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = a[active as keyof Row];
      const vb = b[active as keyof Row];
      if (typeof va === 'string') return dir * va.localeCompare(vb as string);
      return dir * ((va as number) - (vb as number));
    });
  }

  private metricNumber(metrics: InstrumentSummary['metrics'], snakeKey: string, camelKey: string): number {
    const raw = metrics as unknown as Record<string, unknown>;
    const value = raw[snakeKey] ?? raw[camelKey] ?? 0;
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
}

import { Component, ChangeDetectionStrategy, inject, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { DatePipe, DecimalPipe } from '@angular/common';
import { forkJoin, Subscription } from 'rxjs';
import { ApiService } from '../../../core/api.service';
import {
  AccountEntry,
  EtoroClientPortfolio,
  EtoroPosition,
  getPlatformDef,
} from '../models/account.models';

type SortKey = string;
type SortDir = 'asc' | 'desc';

interface PosColumn {
  key: string;
  label: string;
  align?: 'right' | 'center';
  getValue: (p: EtoroPosition) => number | string;
}

@Component({
  selector: 'app-account-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatIconModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    DecimalPipe,
    DatePipe,
  ],
  templateUrl: './account-detail.component.html',
  styleUrl: './account-detail.component.scss',
})
export class AccountDetailComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);

  private refreshTimer: ReturnType<typeof setInterval> | null = null;
  private refreshSub: Subscription | null = null;
  private accountId = '';

  /** Refresh interval in milliseconds (30 s). */
  private static readonly REFRESH_MS = 30_000;

  loading = signal(true);
  error = signal('');
  account = signal<AccountEntry | null>(null);
  pnlEnv = signal('');
  isReadonly = signal(false);
  portfolio = signal<EtoroClientPortfolio | null>(null);

  platformDef = computed(() => {
    const acc = this.account();
    return acc ? getPlatformDef(acc.platform) : undefined;
  });

  /** Available Cash = credit - pending order amounts */
  availableCash = computed(() => {
    const p = this.portfolio();
    if (!p) return null;
    let pending = 0;
    for (const o of p.ordersForOpen ?? []) {
      if ((o.mirrorID ?? 0) === 0) pending += o.amount;
    }
    for (const o of p.orders ?? []) {
      pending += o.amount;
    }
    return p.credit - pending;
  });

  /** Total Invested */
  totalInvested = computed(() => {
    const p = this.portfolio();
    if (!p) return null;
    let total = 0;
    for (const pos of p.positions) total += pos.amount;
    for (const m of p.mirrors ?? []) {
      for (const pos of m.positions ?? []) total += pos.amount;
      total += (m.availableAmount ?? 0) - (m.closedPositionsNetProfit ?? 0);
    }
    for (const o of p.ordersForOpen ?? []) {
      if ((o.mirrorID ?? 0) === 0) {
        total += o.amount + (o.totalExternalCosts ?? 0);
      }
    }
    for (const o of p.orders ?? []) total += o.amount;
    return total;
  });

  /** Unrealized PnL */
  unrealizedPnl = computed(() => {
    const p = this.portfolio();
    if (!p) return null;
    let total = 0;
    for (const pos of p.positions) total += pos.unrealizedPnL?.pnL ?? 0;
    for (const m of p.mirrors ?? []) {
      for (const pos of m.positions ?? []) total += pos.unrealizedPnL?.pnL ?? 0;
      total += m.closedPositionsNetProfit ?? 0;
    }
    return total;
  });

  /** Equity = available cash + invested + unrealized */
  equity = computed(() => {
    const cash = this.availableCash();
    const invested = this.totalInvested();
    const unreal = this.unrealizedPnl();
    if (cash == null || invested == null || unreal == null) return null;
    return cash + invested + unreal;
  });

  positions = computed<EtoroPosition[]>(() => {
    const p = this.portfolio();
    if (!p) return [];
    const all = [...p.positions];
    for (const m of p.mirrors ?? []) {
      all.push(...(m.positions ?? []));
    }
    return all;
  });

  orders = computed(() => {
    const p = this.portfolio();
    if (!p) return [];
    return [...p.orders, ...p.stockOrders, ...p.entryOrders];
  });

  hasPositions = computed(() => this.positions().length > 0);

  // ── Sorting ─────────────────────────────────────────────────────────────
  readonly posColumns: PosColumn[] = [
    { key: 'symbol', label: 'Instrument', getValue: p => p.symbolFull || p.instrumentDisplayName || String(p.instrumentID) },
    { key: 'side', label: 'Side', align: 'center', getValue: p => p.isBuy ? 'BUY' : 'SELL' },
    { key: 'amount', label: 'Amount', align: 'right', getValue: p => p.amount },
    { key: 'units', label: 'Units', align: 'right', getValue: p => p.units },
    { key: 'leverage', label: 'Lev.', align: 'center', getValue: p => p.leverage },
    { key: 'openRate', label: 'Open', align: 'right', getValue: p => p.openRate },
    { key: 'closeRate', label: 'Current', align: 'right', getValue: p => p.unrealizedPnL?.closeRate ?? 0 },
    { key: 'sl', label: 'SL', align: 'right', getValue: p => (!p.isNoStopLoss && p.stopLossRate) ? p.stopLossRate : 0 },
    { key: 'tp', label: 'TP', align: 'right', getValue: p => (!p.isNoTakeProfit && p.takeProfitRate) ? p.takeProfitRate : 0 },
    { key: 'pnl', label: 'P&L', align: 'right', getValue: p => p.unrealizedPnL?.pnL ?? 0 },
    { key: 'pnlPct', label: 'P&L %', align: 'right', getValue: p => p.amount ? (p.unrealizedPnL?.pnL ?? 0) / p.amount * 100 : 0 },
    { key: 'openDate', label: 'Opened', getValue: p => p.openDateTime },
    { key: 'fees', label: 'Fees', align: 'right', getValue: p => (p.totalFees ?? 0) + (p.totalExternalFees ?? 0) },
  ];

  sortKey = signal<SortKey>('pnl');
  sortDir = signal<SortDir>('desc');

  sortedPositions = computed(() => {
    const list = this.positions();
    const key = this.sortKey();
    const dir = this.sortDir();
    const col = this.posColumns.find(c => c.key === key);
    if (!col) return list;

    return [...list].sort((a, b) => {
      const va = col.getValue(a);
      const vb = col.getValue(b);
      const d = dir === 'asc' ? 1 : -1;
      if (typeof va === 'string' && typeof vb === 'string') return d * va.localeCompare(vb);
      return d * ((va as number) - (vb as number));
    });
  });

  toggleSort(key: string): void {
    if (this.sortKey() === key) {
      this.sortDir.set(this.sortDir() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortKey.set(key);
      this.sortDir.set('desc');
    }
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.router.navigate(['/accounts']);
      return;
    }
    this.accountId = id;
    this.loadData(id);
    this.refreshTimer = setInterval(() => this.refreshData(), AccountDetailComponent.REFRESH_MS);
  }

  ngOnDestroy(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    this.refreshSub?.unsubscribe();
  }

  goBack(): void {
    this.router.navigate(['/accounts']);
  }

  pnlClass(value: number | null): string {
    if (value == null || value === 0) return '';
    return value > 0 ? 'profit' : 'loss';
  }

  private loadData(id: string): void {
    this.loading.set(true);
    this.error.set('');

    forkJoin({
      accounts: this.api.getAccounts(),
      info: this.api.getAccountInfo(id),
    }).subscribe({
      next: ({ accounts, info }) => {
        const acc = accounts.find(a => a.id === id);
        if (!acc) {
          this.error.set('Account not found');
          this.loading.set(false);
          return;
        }
        this.account.set(acc);
        this.pnlEnv.set(info.environment);
        this.isReadonly.set(info.readonly ?? false);
        this.portfolio.set(info.pnl.clientPortfolio);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err?.error?.error ?? 'Failed to load account data');
        this.loading.set(false);
      },
    });
  }

  /** Silent refresh — updates data without showing the loading spinner. */
  private refreshData(): void {
    if (!this.accountId) return;
    this.refreshSub?.unsubscribe();
    this.refreshSub = this.api.getAccountInfo(this.accountId).subscribe({
      next: (info) => {
        this.pnlEnv.set(info.environment);
        this.isReadonly.set(info.readonly ?? false);
        this.portfolio.set(info.pnl.clientPortfolio);
      },
      // Silently ignore refresh errors — stale data stays visible
    });
  }
}

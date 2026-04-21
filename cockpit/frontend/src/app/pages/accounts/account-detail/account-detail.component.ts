import { Component, ChangeDetectionStrategy, inject, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { DatePipe, DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { catchError, forkJoin, of, Subscription } from 'rxjs';
import { ApiService } from '../../../core/api.service';
import {
  AccountEntry,
  AccountInfoResponse,
  EtoroClientPortfolio,
  EtoroClosedTrade,
  EtoroClosedTradesResponse,
  EtoroPosition,
  MT5AccountInfo,
  MT5InfoResponse,
  MT5Position,
  MT5Order,
  MT5ClosedDeal,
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
    MatSnackBarModule,
    DecimalPipe,
    DatePipe,
    FormsModule,
  ],
  templateUrl: './account-detail.component.html',
  styleUrl: './account-detail.component.scss',
})
export class AccountDetailComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly snackBar = inject(MatSnackBar);

  private refreshTimer: ReturnType<typeof setInterval> | null = null;
  private refreshSub: Subscription | null = null;
  private accountId = '';

  readonly refreshOptions = [
    { label: '5s', value: 5_000 },
    { label: '10s', value: 10_000 },
    { label: '30s', value: 30_000 },
    { label: '60s', value: 60_000 },
    { label: 'Off', value: 0 },
  ];
  refreshInterval = signal(+(localStorage.getItem('arpabox.refreshInterval') ?? 30_000));
  lastUpdated = signal<Date | null>(null);
  lastUpdatedText = signal('');
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  loading = signal(true);
  error = signal('');
  account = signal<AccountEntry | null>(null);
  pnlEnv = signal('');
  isReadonly = signal(false);
  portfolio = signal<EtoroClientPortfolio | null>(null);
  etoroClosedTrades = signal<EtoroClosedTrade[]>([]);

  // MT5-specific state
  mt5AccountInfo = signal<MT5AccountInfo | null>(null);
  mt5Positions = signal<MT5Position[]>([]);
  mt5Orders = signal<MT5Order[]>([]);
  mt5ClosedDeals = signal<MT5ClosedDeal[]>([]);
  closingTicket = signal<number | null>(null);
  closingAll = signal(false);
  cancelingOrderId = signal<number | null>(null);

  /** Which platform is this account? */
  isMT5 = computed(() => this.account()?.platform === 'mt5');

  platformDef = computed(() => {
    const acc = this.account();
    return acc ? getPlatformDef(acc.platform) : undefined;
  });

  /** Available Cash = credit - pending order amounts (eToro) or marginFree (MT5) */
  availableCash = computed(() => {
    if (this.isMT5()) return this.mt5AccountInfo()?.marginFree ?? null;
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

  /** Total Invested (eToro) or margin used (MT5) */
  totalInvested = computed(() => {
    if (this.isMT5()) return this.mt5AccountInfo()?.margin ?? null;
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
    if (this.isMT5()) {
      const info = this.mt5AccountInfo();
      if (!info) return null;
      return info.equity - info.balance;
    }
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

  /** Equity = available cash + invested + unrealized (eToro) or direct equity (MT5) */
  equity = computed(() => {
    if (this.isMT5()) return this.mt5AccountInfo()?.equity ?? null;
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

  hasPositions = computed(() => this.isMT5() ? this.mt5Positions().length > 0 : this.positions().length > 0);

  // ── Side Distribution ───────────────────────────────────────────────────
  sideDistribution = computed(() => {
    if (this.isMT5()) {
      const pos = this.mt5Positions();
      let longAmt = 0, shortAmt = 0, longCount = 0, shortCount = 0;
      for (const p of pos) {
        const notional = p.volume * p.priceOpen;
        if (p.type === 'buy') { longAmt += notional; longCount++; }
        else { shortAmt += notional; shortCount++; }
      }
      const total = longAmt + shortAmt;
      return {
        long: { amount: longAmt, pct: total ? longAmt / total * 100 : 0, count: longCount },
        short: { amount: shortAmt, pct: total ? shortAmt / total * 100 : 0, count: shortCount },
      };
    }
    const pos = this.positions();
    let longAmt = 0, shortAmt = 0, longCount = 0, shortCount = 0;
    for (const p of pos) {
      if (p.isBuy) { longAmt += p.amount; longCount++; }
      else { shortAmt += p.amount; shortCount++; }
    }
    const total = longAmt + shortAmt;
    return {
      long: { amount: longAmt, pct: total ? longAmt / total * 100 : 0, count: longCount },
      short: { amount: shortAmt, pct: total ? shortAmt / total * 100 : 0, count: shortCount },
    };
  });

  // ── Risk Overview ───────────────────────────────────────────────────────
  riskOverview = computed(() => {
    if (this.isMT5()) {
      const pos = this.mt5Positions();
      let noSL = 0, totalMaxLoss = 0;
      for (const p of pos) {
        const hasSL = p.sl > 0;
        if (!hasSL) { noSL++; totalMaxLoss += p.volume * p.priceOpen; continue; }
        const dist = Math.abs(p.priceOpen - p.sl);
        totalMaxLoss += dist * p.volume;
      }
      const eq = this.equity();
      return {
        positionsWithoutSL: noSL,
        totalMaxLoss,
        maxLossPctOfEquity: eq ? totalMaxLoss / eq * 100 : 0,
      };
    }
    const pos = this.positions();
    let noSL = 0, totalMaxLoss = 0;
    for (const p of pos) {
      const hasSL = !p.isNoStopLoss && (p.stopLossRate ?? 0) > 0;
      if (!hasSL) { noSL++; totalMaxLoss += p.amount; continue; }
      const dist = Math.abs(p.openRate - p.stopLossRate!) / p.openRate;
      totalMaxLoss += p.amount * dist * p.leverage;
    }
    const eq = this.equity();
    return {
      positionsWithoutSL: noSL,
      totalMaxLoss,
      maxLossPctOfEquity: eq ? totalMaxLoss / eq * 100 : 0,
    };
  });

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

  readonly mt5PosColumns: { key: string; label: string; align?: 'right' | 'center'; getValue: (p: MT5Position) => number | string }[] = [
    { key: 'symbol', label: 'Symbol', getValue: p => p.symbol },
    { key: 'side', label: 'Side', align: 'center', getValue: p => p.type === 'buy' ? 'BUY' : 'SELL' },
    { key: 'volume', label: 'Volume', align: 'right', getValue: p => p.volume },
    { key: 'priceOpen', label: 'Open', align: 'right', getValue: p => p.priceOpen },
    { key: 'priceCurrent', label: 'Current', align: 'right', getValue: p => p.priceCurrent },
    { key: 'sl', label: 'SL', align: 'right', getValue: p => p.sl },
    { key: 'tp', label: 'TP', align: 'right', getValue: p => p.tp },
    { key: 'profit', label: 'Profit', align: 'right', getValue: p => p.profit },
    { key: 'swap', label: 'Swap', align: 'right', getValue: p => p.swap },
    { key: 'commission', label: 'Comm.', align: 'right', getValue: p => p.commission },
    { key: 'time', label: 'Opened', getValue: p => p.time },
  ];

  readonly mt5ClosedDealColumns: { key: string; label: string; align?: 'right' | 'center'; getValue: (d: MT5ClosedDeal) => number | string }[] = [
    { key: 'symbol', label: 'Symbol', getValue: d => d.symbol },
    { key: 'type', label: 'Side', align: 'center', getValue: d => d.type === 'buy' ? 'BUY' : d.type === 'sell' ? 'SELL' : d.type },
    { key: 'volume', label: 'Volume', align: 'right', getValue: d => d.volume },
    { key: 'price', label: 'Close', align: 'right', getValue: d => d.price },
    { key: 'profit', label: 'Profit', align: 'right', getValue: d => d.profit },
    { key: 'swap', label: 'Swap', align: 'right', getValue: d => d.swap },
    { key: 'commission', label: 'Comm.', align: 'right', getValue: d => d.commission },
    { key: 'net', label: 'Net', align: 'right', getValue: d => d.net },
    { key: 'time', label: 'Closed', getValue: d => d.time },
  ];

  readonly etoroClosedTradeColumns: { key: string; label: string; align?: 'right' | 'center'; getValue: (t: EtoroClosedTrade) => number | string }[] = [
    { key: 'symbol', label: 'Instrument', getValue: t => t.symbolFull || t.instrumentDisplayName },
    { key: 'side', label: 'Side', align: 'center', getValue: t => t.isBuy ? 'BUY' : 'SELL' },
    { key: 'amount', label: 'Amount', align: 'right', getValue: t => t.amount },
    { key: 'openRate', label: 'Open', align: 'right', getValue: t => t.openRate },
    { key: 'closeRate', label: 'Close', align: 'right', getValue: t => t.closeRate },
    { key: 'netProfit', label: 'Net', align: 'right', getValue: t => t.netProfit },
    { key: 'totalFees', label: 'Fees', align: 'right', getValue: t => t.totalFees },
    { key: 'closeDateTime', label: 'Closed', getValue: t => t.closeDateTime },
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

  sortedMt5Positions = computed(() => {
    const list = this.mt5Positions();
    const key = this.sortKey();
    const dir = this.sortDir();
    const col = this.mt5PosColumns.find(c => c.key === key);
    if (!col) return list;

    return [...list].sort((a, b) => {
      const va = col.getValue(a);
      const vb = col.getValue(b);
      const d = dir === 'asc' ? 1 : -1;
      if (typeof va === 'string' && typeof vb === 'string') return d * va.localeCompare(vb);
      return d * ((va as number) - (vb as number));
    });
  });

  sortedMt5ClosedDeals = computed(() => {
    const list = this.mt5ClosedDeals();
    const key = this.sortKey();
    const dir = this.sortDir();
    const col = this.mt5ClosedDealColumns.find(c => c.key === key);
    if (!col) return list;

    return [...list].sort((a, b) => {
      const va = col.getValue(a);
      const vb = col.getValue(b);
      const d = dir === 'asc' ? 1 : -1;
      if (typeof va === 'string' && typeof vb === 'string') return d * va.localeCompare(vb);
      return d * ((va as number) - (vb as number));
    });
  });

  sortedEtoroClosedTrades = computed(() => {
    const list = this.etoroClosedTrades();
    const key = this.sortKey();
    const dir = this.sortDir();
    const col = this.etoroClosedTradeColumns.find(c => c.key === key);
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
    this.startRefreshTimer();
    this.tickTimer = setInterval(() => this.updateLastUpdatedText(), 1_000);
  }

  ngOnDestroy(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.refreshSub?.unsubscribe();
  }

  goBack(): void {
    this.router.navigate(['/accounts']);
  }

  pnlClass(value: number | null): string {
    if (value == null || value === 0) return '';
    return value > 0 ? 'profit' : 'loss';
  }

  /** SL is 'in profit' when it protects gains (above open for BUY, below open for SELL). */
  slClass(pos: EtoroPosition): string {
    if (pos.isNoStopLoss || !pos.stopLossRate) return '';
    if (pos.isBuy) return pos.stopLossRate > pos.openRate ? 'profit' : '';
    return pos.stopLossRate < pos.openRate ? 'profit' : '';
  }

  /** MT5: SL is 'in profit' when it protects gains. */
  mt5SlInProfit(pos: MT5Position): boolean {
    if (!pos.sl) return false;
    if (pos.type === 'buy') return pos.sl > pos.priceOpen; // BUY: SL above open
    return pos.sl < pos.priceOpen; // SELL: SL below open
  }

  closePosition(ticket: number): void {
    if (this.closingTicket() !== null || this.closingAll()) return;
    this.closingTicket.set(ticket);
    this.api.closeAccountPosition(this.accountId, ticket).subscribe({
      next: () => {
        this.closingTicket.set(null);
        this.snackBar.open('Position closed successfully', 'OK', { duration: 3000 });
        this.refreshData();
      },
      error: (err) => {
        this.closingTicket.set(null);
        this.snackBar.open(err?.error?.error ?? 'Close position failed', 'Dismiss', { duration: 5000 });
      },
    });
  }

  partialCloseEtoroPosition(pos: EtoroPosition): void {
    if (this.isMT5() || this.closingTicket() !== null || this.closingAll()) return;
    const raw = prompt(`Units to close (max ${pos.units}):`, String(pos.units / 2));
    if (raw == null) return;
    const unitsToDeduct = Number(raw);
    if (!Number.isFinite(unitsToDeduct) || unitsToDeduct <= 0 || unitsToDeduct > pos.units) {
      this.snackBar.open('Invalid partial close amount', 'Dismiss', { duration: 4000 });
      return;
    }

    this.closingTicket.set(pos.positionID);
    this.api.closeAccountPosition(this.accountId, pos.positionID, unitsToDeduct).subscribe({
      next: () => {
        this.closingTicket.set(null);
        this.snackBar.open(`Closed ${unitsToDeduct} units`, 'OK', { duration: 3000 });
        this.refreshData();
      },
      error: (err) => {
        this.closingTicket.set(null);
        this.snackBar.open(err?.error?.error ?? 'Partial close failed', 'Dismiss', { duration: 5000 });
      },
    });
  }

  closeAllPositions(): void {
    if (this.closingAll() || this.closingTicket() !== null) return;
    this.closingAll.set(true);
    this.api.closeAllAccountPositions(this.accountId).subscribe({
      next: (result) => {
        this.closingAll.set(false);
        const failed = result.failed ?? 0;
        this.snackBar.open(failed > 0 ? `Close all finished with ${failed} failure(s)` : 'All positions closed', 'OK', { duration: 4000 });
        this.refreshData();
      },
      error: (err) => {
        this.closingAll.set(false);
        this.snackBar.open(err?.error?.error ?? 'Close all failed', 'Dismiss', { duration: 5000 });
      },
    });
  }

  cancelOrder(orderId: number): void {
    if (this.cancelingOrderId() !== null) return;
    this.cancelingOrderId.set(orderId);
    this.api.cancelAccountOrder(this.accountId, orderId).subscribe({
      next: () => {
        this.cancelingOrderId.set(null);
        this.snackBar.open('Order cancelled successfully', 'OK', { duration: 3000 });
        this.refreshData();
      },
      error: (err) => {
        this.cancelingOrderId.set(null);
        this.snackBar.open(err?.error?.error ?? 'Cancel order failed', 'Dismiss', { duration: 5000 });
      },
    });
  }

  onRefreshIntervalChange(value: number): void {
    this.refreshInterval.set(value);
    localStorage.setItem('arpabox.refreshInterval', String(value));
    this.startRefreshTimer();
  }

  private startRefreshTimer(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    const ms = this.refreshInterval();
    if (ms > 0) {
      this.refreshTimer = setInterval(() => this.refreshData(), ms);
    }
  }

  private updateLastUpdatedText(): void {
    const d = this.lastUpdated();
    if (!d) return;
    const sec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (sec < 5) this.lastUpdatedText.set('just now');
    else if (sec < 60) this.lastUpdatedText.set(`${sec}s ago`);
    else this.lastUpdatedText.set(`${Math.floor(sec / 60)}m ago`);
  }

  private loadData(id: string): void {
    this.loading.set(true);
    this.error.set('');

    this.api.getAccounts().subscribe({
      next: (accounts) => {
        const acc = accounts.find(a => a.id === id);
        if (!acc) {
          this.error.set('Account not found');
          this.loading.set(false);
          return;
        }

        this.account.set(acc);
        const closedTradesRequest = acc.platform === 'etoro'
          ? this.api.getEtoroClosedTrades(id).pipe(catchError(() => of<EtoroClosedTradesResponse>({ platform: 'etoro', trades: [] })))
          : of<EtoroClosedTradesResponse>({ platform: 'etoro', trades: [] });

        forkJoin({
          info: this.api.getAccountInfo(id),
          etoroClosedTrades: closedTradesRequest,
        }).subscribe({
          next: ({ info, etoroClosedTrades }) => {
            this.applyInfo(info);
            this.applyEtoroClosedTrades(etoroClosedTrades.trades ?? []);
            this.loading.set(false);
          },
          error: (err) => {
            this.error.set(err?.error?.error ?? 'Failed to load account data');
            this.loading.set(false);
          },
        });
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
    const closedTradesRequest = this.isMT5()
      ? of<EtoroClosedTradesResponse>({ platform: 'etoro', trades: [] })
      : this.api.getEtoroClosedTrades(this.accountId).pipe(
          catchError(() => of<EtoroClosedTradesResponse>({ platform: 'etoro', trades: this.etoroClosedTrades() })),
        );
    this.refreshSub = forkJoin({
      info: this.api.getAccountInfo(this.accountId),
      etoroClosedTrades: closedTradesRequest,
    }).subscribe({
      next: ({ info, etoroClosedTrades }) => {
        this.applyInfo(info);
        if (!this.isMT5()) this.applyEtoroClosedTrades(etoroClosedTrades.trades ?? []);
      },
      // Silently ignore refresh errors — stale data stays visible
    });
  }

  private applyInfo(info: AccountInfoResponse): void {
    this.pnlEnv.set(info.environment);
    this.isReadonly.set(info.readonly ?? false);

    if ('accountInfo' in info && info.platform === 'mt5') {
      // MT5 response
      this.mt5AccountInfo.set(info.accountInfo);
      this.mt5Positions.set(info.positions ?? []);
      this.mt5Orders.set(info.orders ?? []);
      this.mt5ClosedDeals.set((info as MT5InfoResponse).closedDeals ?? []);
      this.portfolio.set(null);
      this.etoroClosedTrades.set([]);
    } else {
      // eToro response
      const etoro = info as { pnl: { clientPortfolio: EtoroClientPortfolio } };
      this.portfolio.set(etoro.pnl.clientPortfolio);
      this.mt5AccountInfo.set(null);
      this.mt5Positions.set([]);
      this.mt5Orders.set([]);
      this.mt5ClosedDeals.set([]);
    }

    this.lastUpdated.set(new Date());
    this.updateLastUpdatedText();
  }

  private applyEtoroClosedTrades(trades: EtoroClosedTrade[]): void {
    this.etoroClosedTrades.set(trades ?? []);
  }
}

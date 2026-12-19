import { Component, ChangeDetectionStrategy, inject, signal, OnDestroy } from '@angular/core';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { DecimalPipe } from '@angular/common';
import { Subscription } from 'rxjs';
import { timeout } from 'rxjs/operators';
import { ApiService } from '../../core/api.service';
import { AccountEntry, AccountInfoResponse, EtoroClientPortfolio, getPlatformDef } from './models/account.models';
import { AccountDialogComponent, AccountDialogData } from './account-dialog/account-dialog.component';

interface AccountSummary {
  equity: number;
  unrealizedPnl: number;
  isReadonly: boolean;
  environment: string;
}

type Mt5BridgeState = 'checking' | 'connected' | 'offline';

const MT5_REFRESH_MS = 5_000;
const ETORO_REFRESH_MS = 30_000;

@Component({
  selector: 'app-accounts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatIconModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    DecimalPipe,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>Accounts</h1>
        <p class="subtitle">Manage your platform connections</p>
      </div>
      <button mat-flat-button color="primary" (click)="openNew()">
        <mat-icon>add</mat-icon>
        Add Account
      </button>
    </div>

    @if (loading()) {
      <div class="loading-state">
        <mat-spinner diameter="36"></mat-spinner>
      </div>
    } @else if (loadError()) {
      <div class="empty-state">
        <mat-icon class="empty-icon">error_outline</mat-icon>
        <p>{{ loadError() }}</p>
        <button mat-stroked-button (click)="retryLoad()">
          <mat-icon>refresh</mat-icon>
          Retry
        </button>
      </div>
    } @else if (!accounts().length) {
      <div class="empty-state">
        <mat-icon class="empty-icon">account_circle</mat-icon>
        <p>No accounts configured</p>
        <button mat-stroked-button (click)="openNew()">
          <mat-icon>add</mat-icon>
          Add your first account
        </button>
      </div>
    } @else {
      <div class="account-list">
        @for (acc of accounts(); track acc.id) {
          <div
            class="account-row"
            [class.disabled]="!acc.enabled"
            [style.--row-accent]="platformAccent(acc.platform)"
            (click)="openDetail(acc)"
          >
            <div class="row-left">
              <div class="platform-icon-wrap">
                <mat-icon>{{ platformIcon(acc.platform) }}</mat-icon>
              </div>
              <div class="row-info">
                <div class="row-label">{{ acc.label || 'Untitled' }}</div>
                <div class="row-meta">
                  <span class="platform-tag">{{ platformName(acc.platform) }}</span>
                  @if (acc.environment || summaries().get(acc.id)?.environment; as env) {
                    <span class="env-badge" [class.real]="env === 'real'">
                      {{ env }}
                    </span>
                  }
                  @if (summaries().get(acc.id); as s) {
                    @if (s.isReadonly) {
                      <span class="access-badge readonly">read-only</span>
                    } @else {
                      <span class="access-badge readwrite">read-write</span>
                    }
                  }
                  @if (acc.platform === 'mt5' && acc.credentials['server']) {
                    <span class="meta-detail">{{ acc.credentials['server'] }}</span>
                  }
                  @if (acc.platform === 'mt5' && acc.credentials['login']) {
                    <span class="meta-detail">#{{ acc.credentials['login'] }}</span>
                  }
                  @if (acc.platform === 'mt5' && acc.credentials['bridgePort']) {
                    <span class="bridge-port">EA port {{ acc.credentials['bridgePort'] }}</span>
                  }
                  @if (acc.platform === 'mt5') {
                    @if (bridgeStates().get(acc.id) === 'connected') {
                      <span class="bridge-badge connected">bridge connected</span>
                    } @else if (bridgeStates().get(acc.id) === 'checking') {
                      <span class="bridge-badge checking">bridge checking</span>
                    } @else if (acc.enabled) {
                      <span class="bridge-badge disconnected"
                            [matTooltip]="bridgeDetails().get(acc.id) ?? 'Bridge unreachable'"
                            matTooltipPosition="above">bridge offline</span>
                    }
                  }
                </div>
              </div>
            </div>

            <div class="row-right">
              @if (summaries().get(acc.id); as s) {
                <div class="row-summary">
                  <div class="summary-item">
                    <span class="summary-label">Equity</span>
                    <span class="summary-value">\${{ s.equity | number:'1.2-2' }}</span>
                  </div>
                  <div class="summary-item">
                    <span class="summary-label">P&amp;L</span>
                    <span class="summary-value" [class.profit]="s.unrealizedPnl > 0" [class.loss]="s.unrealizedPnl < 0">
                      {{ s.unrealizedPnl >= 0 ? '+' : '' }}\${{ s.unrealizedPnl | number:'1.2-2' }}
                    </span>
                  </div>
                </div>
              }
              <div class="status-dot-wrap" [matTooltip]="acc.enabled ? 'Enabled' : 'Disabled'">
                <span class="status-dot" [class.on]="acc.enabled"></span>
              </div>
              <button
                mat-icon-button
                (click)="openEdit(acc); $event.stopPropagation()"
                matTooltip="Edit"
              >
                <mat-icon>edit</mat-icon>
              </button>
              <button
                mat-icon-button
                (click)="confirmDelete(acc); $event.stopPropagation()"
                matTooltip="Delete"
              >
                <mat-icon>delete_outline</mat-icon>
              </button>
            </div>
          </div>
        }
      </div>
    }
  `,
  styles: `
    :host { display: block; width: 100%; max-width: none; }

    .page-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 28px;
    }
    h1 { margin: 0; font-size: 24px; font-weight: 600; }
    .subtitle { margin: 4px 0 0; font-size: 13px; color: var(--ab-text-muted); }

    .loading-state {
      display: flex;
      justify-content: center;
      padding: 64px 0;
    }

    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: 64px 0;
      color: var(--ab-text-muted);
    }
    .empty-icon { font-size: 48px; width: 48px; height: 48px; opacity: 0.3; }

    .account-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .account-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 14px 16px;
      border-radius: var(--ab-radius-sm);
      border: 1px solid var(--ab-border);
      background: var(--ab-surface);
      transition: border-color 0.15s, background 0.15s;
      cursor: pointer;
    }
    .account-row:hover {
      background: var(--ab-surface-hover);
      border-color: color-mix(in srgb, var(--row-accent) 35%, transparent);
    }
    .account-row.disabled { opacity: 0.5; }

    .row-left {
      display: flex;
      align-items: center;
      gap: 12px;
      flex: 1;
      min-width: 0;
    }

    .platform-icon-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 36px;
      height: 36px;
      border-radius: 8px;
      background: color-mix(in srgb, var(--row-accent) 12%, transparent);
      flex-shrink: 0;
    }
    .platform-icon-wrap mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: var(--row-accent);
    }

    .row-info { min-width: 0; }
    .row-label {
      font-size: 14px;
      font-weight: 500;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .row-meta {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 2px;
    }
    .platform-tag {
      font-size: 11px;
      color: var(--ab-text-muted);
    }
    .env-badge {
      display: inline-block;
      padding: 1px 8px;
      border-radius: 8px;
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      background: color-mix(in srgb, var(--row-accent) 15%, transparent);
      color: var(--row-accent);
    }
    .env-badge.real {
      background: var(--ab-loss-bg);
      color: var(--ab-loss);
    }

    .access-badge {
      display: inline-block;
      padding: 1px 8px;
      border-radius: 8px;
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.4px;
    }
    .access-badge.readonly {
      background: color-mix(in srgb, var(--ab-text-muted) 15%, transparent);
      color: var(--ab-text-muted);
    }
    .access-badge.readwrite {
      background: color-mix(in srgb, var(--ab-profit) 15%, transparent);
      color: var(--ab-profit);
    }

    .meta-detail {
      font-size: 11px;
      color: var(--ab-text-muted);
      opacity: 0.7;
    }

    .bridge-port {
      font-size: 11px;
      color: color-mix(in srgb, var(--ab-text-muted) 86%, transparent);
      letter-spacing: 0.2px;
    }

    .bridge-badge {
      display: inline-block;
      padding: 1px 8px;
      border-radius: 8px;
      font-size: 10px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.4px;
    }
    .bridge-badge.connected {
      background: color-mix(in srgb, var(--ab-profit) 15%, transparent);
      color: var(--ab-profit);
    }
    .bridge-badge.disconnected {
      background: color-mix(in srgb, var(--ab-loss) 15%, transparent);
      color: var(--ab-loss);
    }
    .bridge-badge.checking {
      background: color-mix(in srgb, var(--ab-text-muted) 15%, transparent);
      color: var(--ab-text-muted);
    }

    .row-right {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }

    .status-dot-wrap {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
    }
    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--ab-inactive);
      transition: background 0.2s, box-shadow 0.2s;
    }
    .status-dot.on {
      background: var(--ab-profit);
      box-shadow: 0 0 6px var(--ab-profit);
    }

    .row-summary {
      display: flex;
      gap: 20px;
      margin-right: 8px;
    }
    .summary-item {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 1px;
    }
    .summary-label {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: var(--ab-text-muted);
    }
    .summary-value {
      font-size: 13px;
      font-weight: 500;
      font-variant-numeric: tabular-nums;
    }
    .summary-value.profit { color: var(--ab-profit); }
    .summary-value.loss { color: var(--ab-loss); }
  `,
})
export class AccountsComponent implements OnDestroy {
  private readonly api = inject(ApiService);
  private readonly dialog = inject(MatDialog);
  private readonly router = inject(Router);
  private infoSubs = new Map<string, Subscription>();
  private mt5RefreshTimer: ReturnType<typeof setInterval> | null = null;
  private etoroRefreshTimer: ReturnType<typeof setInterval> | null = null;

  loading = signal(true);
  loadError = signal<string | null>(null);
  accounts = signal<AccountEntry[]>([]);
  summaries = signal<Map<string, AccountSummary>>(new Map());
  bridgeStates = signal<Map<string, Mt5BridgeState>>(new Map());
  bridgeDetails = signal<Map<string, string>>(new Map());

  constructor() {
    this.loadAccounts();
    this.mt5RefreshTimer = setInterval(() => this.fetchSummaries(this.accounts().filter(acc => acc.platform === 'mt5')), MT5_REFRESH_MS);
    this.etoroRefreshTimer = setInterval(() => this.fetchSummaries(this.accounts().filter(acc => acc.platform === 'etoro')), ETORO_REFRESH_MS);
  }

  ngOnDestroy(): void {
    for (const sub of this.infoSubs.values()) sub.unsubscribe();
    if (this.mt5RefreshTimer) clearInterval(this.mt5RefreshTimer);
    if (this.etoroRefreshTimer) clearInterval(this.etoroRefreshTimer);
  }

  platformIcon(id: string): string {
    return getPlatformDef(id)?.icon ?? 'help_outline';
  }

  platformName(id: string): string {
    return getPlatformDef(id)?.name ?? id;
  }

  platformAccent(id: string): string {
    return getPlatformDef(id)?.accent ?? 'var(--ab-accent)';
  }

  openNew(): void {
    const ref = this.dialog.open(AccountDialogComponent, {
      data: { mode: 'create' } satisfies AccountDialogData,
      width: '520px',
      maxWidth: 'calc(100vw - 32px)',
    });
    ref.afterClosed().subscribe(result => {
      if (result) this.loadAccounts();
    });
  }

  openDetail(account: AccountEntry): void {
    this.router.navigate(['/accounts', account.id]);
  }

  openEdit(account: AccountEntry): void {
    this.api.getAccount(account.id).subscribe({
      next: fullAccount => {
        const ref = this.dialog.open(AccountDialogComponent, {
          data: {
            mode: 'edit',
            account: { ...fullAccount, credentials: { ...fullAccount.credentials } },
          } satisfies AccountDialogData,
          width: '560px',
          maxWidth: 'calc(100vw - 32px)',
        });
        ref.afterClosed().subscribe(result => {
          if (result) this.loadAccounts();
        });
      },
      error: () => {
        const ref = this.dialog.open(AccountDialogComponent, {
          data: {
            mode: 'edit',
            account: { ...account, credentials: { ...account.credentials } },
          } satisfies AccountDialogData,
          width: '560px',
          maxWidth: 'calc(100vw - 32px)',
        });
        ref.afterClosed().subscribe(result => {
          if (result) this.loadAccounts();
        });
      },
    });
  }

  confirmDelete(account: AccountEntry): void {
    const label = account.label || 'this account';
    if (!confirm(`Delete "${label}"?`)) return;
    this.api.deleteAccount(account.id).subscribe({
      next: () => this.loadAccounts(),
    });
  }

  retryLoad(): void {
    this.loadAccounts();
  }

  private loadAccounts(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.api.getAccounts().pipe(timeout(10_000)).subscribe({
      next: data => {
        this.accounts.set(data);
        this.loading.set(false);
        this.pruneState(data);
        this.fetchSummaries(data);
      },
      error: err => {
        this.accounts.set([]);
        this.summaries.set(new Map());
        this.bridgeStates.set(new Map());
        this.bridgeDetails.set(new Map());
        this.loading.set(false);
        const msg = err?.name === 'TimeoutError'
          ? 'Backend did not respond in 10s. Is the cockpit server running?'
          : (err?.message ?? 'Failed to load accounts');
        this.loadError.set(msg);
      },
    });
  }

  private fetchSummaries(accs: AccountEntry[]): void {
    for (const acc of accs) {
      if (!acc.enabled) continue;
      const currentBridgeStates = this.bridgeStates();
      if (acc.platform === 'mt5' && !currentBridgeStates.has(acc.id)) {
        const updatedStates = new Map(currentBridgeStates);
        updatedStates.set(acc.id, 'checking');
        this.bridgeStates.set(updatedStates);
      }

      this.infoSubs.get(acc.id)?.unsubscribe();
      const sub = this.api.getAccountInfo(acc.id).subscribe({
        next: (info: AccountInfoResponse) => {
          let summary: AccountSummary | null = null;

          if ('accountInfo' in info && info.platform === 'mt5') {
            const ai = info.accountInfo;
            summary = {
              equity: ai.equity,
              unrealizedPnl: ai.equity - ai.balance,
              isReadonly: info.readonly ?? false,
              environment: info.environment ?? '',
            };
          } else if ('pnl' in info) {
            const cp = info.pnl?.clientPortfolio;
            if (cp) summary = this.computeEtoroSummary(cp, info.readonly ?? false, info.environment ?? '');
          }

          if (summary) {
            const updated = new Map(this.summaries());
            updated.set(acc.id, summary);
            this.summaries.set(updated);
          }

          if (acc.platform === 'mt5') {
            const updatedStates = new Map(this.bridgeStates());
            updatedStates.set(acc.id, 'connected');
            this.bridgeStates.set(updatedStates);
            const updatedDetails = new Map(this.bridgeDetails());
            updatedDetails.delete(acc.id);
            this.bridgeDetails.set(updatedDetails);
          }
        },
        error: (err: { message?: string; error?: { error?: string } }) => {
          if (acc.platform === 'mt5') {
            const updatedStates = new Map(this.bridgeStates());
            updatedStates.set(acc.id, 'offline');
            this.bridgeStates.set(updatedStates);
            const detail = err?.error?.error ?? err?.message ?? 'Bridge unreachable';
            const updatedDetails = new Map(this.bridgeDetails());
            updatedDetails.set(acc.id, detail);
            this.bridgeDetails.set(updatedDetails);
          }
        },
      });
      this.infoSubs.set(acc.id, sub);
    }
  }

  private pruneState(accs: AccountEntry[]): void {
    const activeIds = new Set(accs.filter(acc => acc.enabled).map(acc => acc.id));
    const activeMt5Ids = new Set(accs.filter(acc => acc.enabled && acc.platform === 'mt5').map(acc => acc.id));

    const nextSummaries = new Map(this.summaries());
    for (const id of nextSummaries.keys()) {
      if (!activeIds.has(id)) nextSummaries.delete(id);
    }
    this.summaries.set(nextSummaries);

    const nextBridgeStates = new Map(this.bridgeStates());
    for (const id of nextBridgeStates.keys()) {
      if (!activeMt5Ids.has(id)) nextBridgeStates.delete(id);
    }
    this.bridgeStates.set(nextBridgeStates);

    const nextBridgeDetails = new Map(this.bridgeDetails());
    for (const id of nextBridgeDetails.keys()) {
      if (!activeMt5Ids.has(id)) nextBridgeDetails.delete(id);
    }
    this.bridgeDetails.set(nextBridgeDetails);

    for (const [id, sub] of this.infoSubs.entries()) {
      if (!activeIds.has(id)) {
        sub.unsubscribe();
        this.infoSubs.delete(id);
      }
    }
  }

  private computeEtoroSummary(cp: EtoroClientPortfolio, isReadonly: boolean, environment: string): AccountSummary {
    let pending = 0;
    for (const o of cp.ordersForOpen ?? []) {
      if ((o.mirrorID ?? 0) === 0) pending += o.amount;
    }
    for (const o of cp.orders ?? []) pending += o.amount;
    const availableCash = cp.credit - pending;

    let invested = 0;
    for (const pos of cp.positions) invested += pos.amount;
    for (const m of cp.mirrors ?? []) {
      for (const pos of m.positions ?? []) invested += pos.amount;
      invested += (m.availableAmount ?? 0) - (m.closedPositionsNetProfit ?? 0);
    }
    for (const o of cp.ordersForOpen ?? []) {
      if ((o.mirrorID ?? 0) === 0) invested += o.amount + (o.totalExternalCosts ?? 0);
    }
    for (const o of cp.orders ?? []) invested += o.amount;

    let unrealizedPnl = 0;
    for (const pos of cp.positions) unrealizedPnl += pos.unrealizedPnL?.pnL ?? 0;
    for (const m of cp.mirrors ?? []) {
      for (const pos of m.positions ?? []) unrealizedPnl += pos.unrealizedPnL?.pnL ?? 0;
      unrealizedPnl += m.closedPositionsNetProfit ?? 0;
    }

    return { equity: availableCash + invested + unrealizedPnl, unrealizedPnl, isReadonly, environment };
  }
}

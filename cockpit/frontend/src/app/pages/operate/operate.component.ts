import { Component, ChangeDetectionStrategy, OnInit, OnDestroy, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { DecimalPipe, DatePipe, UpperCasePipe } from '@angular/common';
import { Subscription, forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { ApiService, OperateSessionSummary } from '../../core/api.service';
import {
  AccountEntry,
  AccountInfoResponse,
  EtoroClientPortfolio,
} from '../accounts/models/account.models';
import {
  NewSessionDialogComponent,
  NewSessionDialogData,
  NewSessionDialogResult,
} from './new-session-dialog/new-session-dialog.component';

/**
 * Operate page (Phase 2 slice A).
 *
 * See docs/planning/OPERATE_PAGE_DESIGN.md.
 *
 * Three zones:
 *  A) Active sessions — sessions created via the wizard. The engine is not
 *     wired yet, so they stay in `starting` until the user stops them.
 *  B) Eligible accounts — read-write accounts that could host a session.
 *  C) Recent stopped sessions — last sessions stopped during this process'
 *     lifetime (in-memory only until persistence ships).
 */

interface AccountSnapshot {
  account: AccountEntry;
  status: 'unknown' | 'readonly' | 'readwrite' | 'unreachable';
  environment: string;
  equity?: number;
  detail?: string;
}

@Component({
  selector: 'app-operate',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatIconModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    DecimalPipe,
    DatePipe,
    UpperCasePipe,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>Operate</h1>
        <p class="subtitle">Autonomous trading sessions — paper, demo or real.</p>
      </div>
      <button
        mat-flat-button
        color="primary"
        [disabled]="readwriteCount() === 0"
        [matTooltip]="readwriteCount() === 0 ? 'No read-write accounts available' : 'Open the new-session wizard'"
        (click)="openWizardForFirstReadwrite()"
      >
        <mat-icon>add</mat-icon>
        New session
      </button>
    </div>

    <div class="phase-banner">
      <mat-icon>construction</mat-icon>
      <div>
        <strong>Phase 2 — paper-mode wizard available.</strong>
        <span>
          You can create paper sessions on read-write accounts. The engine is
          not wired yet, so sessions stay in <code>starting</code> status until
          you stop them. Demo and real ship in Phase 3 / 4.
        </span>
      </div>
    </div>

    <!-- Zone A: Active sessions ------------------------------------------ -->
    <section class="zone">
      <header class="zone-header">
        <h2>Active sessions</h2>
        <span class="zone-meta">
          @if (sessionsLoading()) {
            Loading…
          } @else {
            {{ sessions().length }} running
          }
        </span>
      </header>

      @if (sessions().length === 0) {
        <div class="empty-card">
          <mat-icon class="empty-icon">play_circle</mat-icon>
          <p>No autonomous sessions running.</p>
          <p class="hint">Press “Start session” on an eligible account below to create one.</p>
        </div>
      } @else {
        <div class="session-list">
          @for (s of sessions(); track s.id) {
            <article class="session-card" [class.real]="environmentFor(s.accountId) === 'real'">
              <header>
                <span class="status-dot" [class]="'status-' + s.status"></span>
                <span class="status-text">{{ s.status | uppercase }}</span>
                <span
                  class="env-pill"
                  [class.real]="environmentFor(s.accountId) === 'real'"
                >{{ environmentFor(s.accountId) | uppercase }}</span>
                <span class="card-title">
                  {{ accountLabelFor(s.accountId) }} · {{ s.strategyFile }}
                </span>
                <span class="card-spacer"></span>
                <button
                  mat-stroked-button
                  color="warn"
                  [disabled]="stoppingId() === s.id"
                  (click)="stopSession(s.id)"
                >
                  @if (stoppingId() === s.id) {
                    <mat-spinner diameter="16"></mat-spinner>
                  } @else {
                    <mat-icon>stop</mat-icon>
                  }
                  Stop
                </button>
              </header>
              <div class="metrics">
                <div><span>Realized</span><strong>{{ s.metrics.realizedPnl | number:'1.2-2' }}</strong></div>
                <div><span>Unrealized</span><strong>{{ s.metrics.unrealizedPnl | number:'1.2-2' }}</strong></div>
                <div><span>Orders</span><strong>{{ s.metrics.ordersSent }}</strong></div>
                <div><span>Signals</span><strong>{{ s.metrics.signalsTaken }}</strong></div>
              </div>
            </article>
          }
        </div>
      }
    </section>

    <!-- Zone B: Eligible accounts ---------------------------------------- -->
    <section class="zone">
      <header class="zone-header">
        <h2>Eligible accounts</h2>
        <span class="zone-meta">
          @if (accountsLoading()) {
            Loading…
          } @else {
            {{ readwriteCount() }} read-write · {{ readonlyCount() }} read-only
          }
        </span>
      </header>

      @if (accountsLoading()) {
        <div class="loading-state"><mat-spinner diameter="32"></mat-spinner></div>
      } @else if (accountsError()) {
        <div class="empty-card error">
          <mat-icon class="empty-icon">error_outline</mat-icon>
          <p>{{ accountsError() }}</p>
          <button mat-stroked-button (click)="reload()">
            <mat-icon>refresh</mat-icon>
            Retry
          </button>
        </div>
      } @else if (snapshots().length === 0) {
        <div class="empty-card">
          <mat-icon class="empty-icon">person_off</mat-icon>
          <p>No accounts configured.</p>
          <button mat-stroked-button (click)="goToAccounts()">
            <mat-icon>group</mat-icon>
            Open Accounts
          </button>
        </div>
      } @else {
        <div class="account-list">
          @for (snap of snapshots(); track snap.account.id) {
            <div
              class="account-row"
              [class.readonly]="snap.status === 'readonly'"
              [class.readwrite]="snap.status === 'readwrite'"
              [class.unreachable]="snap.status === 'unreachable'"
            >
              <div class="row-left">
                <mat-icon class="platform-icon">{{ platformIcon(snap.account.platform) }}</mat-icon>
                <div class="row-info">
                  <div class="row-label">{{ snap.account.label || 'Untitled' }}</div>
                  <div class="row-meta">
                    <span class="platform-tag">{{ platformName(snap.account.platform) }}</span>
                    @if (snap.environment) {
                      <span class="env-badge" [class.real]="snap.environment === 'real'">
                        {{ snap.environment }}
                      </span>
                    }
                    @switch (snap.status) {
                      @case ('readwrite') {
                        <span class="cap-badge ok">read-write</span>
                      }
                      @case ('readonly') {
                        <span class="cap-badge warn">read-only</span>
                      }
                      @case ('unreachable') {
                        <span class="cap-badge err">unreachable</span>
                      }
                      @default {
                        <span class="cap-badge muted">verifying…</span>
                      }
                    }
                    @if (snap.equity != null) {
                      <span class="meta-detail">Equity {{ snap.equity | number:'1.2-2' }}</span>
                    }
                    @if (!snap.account.enabled) {
                      <span class="cap-badge muted">disabled</span>
                    }
                  </div>
                </div>
              </div>

              <div class="row-right">
                @switch (snap.status) {
                  @case ('readwrite') {
                    <button
                      mat-stroked-button
                      [disabled]="hasActiveSessionFor(snap.account.id)"
                      [matTooltip]="hasActiveSessionFor(snap.account.id) ? 'This account already has an active session' : 'Open the new-session wizard'"
                      (click)="openWizardFor(snap)"
                    >
                      Start session
                      <mat-icon iconPositionEnd>arrow_forward</mat-icon>
                    </button>
                  }
                  @case ('readonly') {
                    <button
                      mat-stroked-button
                      (click)="goToAccountDetail(snap.account.id)"
                      matTooltip="This account cannot place orders. Refresh credentials in Accounts."
                    >
                      Fix in Accounts
                      <mat-icon iconPositionEnd>open_in_new</mat-icon>
                    </button>
                  }
                  @case ('unreachable') {
                    <button
                      mat-stroked-button
                      (click)="goToAccountDetail(snap.account.id)"
                      [matTooltip]="snap.detail ?? 'Account info could not be fetched'"
                    >
                      Inspect
                      <mat-icon iconPositionEnd>open_in_new</mat-icon>
                    </button>
                  }
                  @default {
                    <span class="status-pending">Verifying…</span>
                  }
                }
              </div>
            </div>
          }
        </div>
      }
    </section>

    <!-- Zone C: Recent stopped sessions ---------------------------------- -->
    <section class="zone">
      <header class="zone-header">
        <h2>Recent stopped sessions</h2>
        <span class="zone-meta">{{ stoppedSessions().length }} entries</span>
      </header>

      @if (stoppedSessions().length === 0) {
        <div class="empty-card">
          <mat-icon class="empty-icon">history</mat-icon>
          <p>No past sessions yet.</p>
        </div>
      } @else {
        <ul class="stopped-list">
          @for (s of stoppedSessions(); track s.id) {
            <li>
              <span class="stopped-when">{{ s.stoppedAt | date:'shortTime' }}</span>
              <span class="stopped-mode">{{ environmentFor(s.accountId) }}</span>
              <span class="stopped-strategy">{{ s.strategyFile }}</span>
              <span
                class="stopped-pnl"
                [class.profit]="s.metrics.realizedPnl > 0"
                [class.loss]="s.metrics.realizedPnl < 0"
              >
                {{ s.metrics.realizedPnl | number:'1.2-2' }}
              </span>
            </li>
          }
        </ul>
      }
    </section>
  `,
  styles: `
    :host { display: block; }

    .page-header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 16px;
      margin-bottom: 20px;
    }
    h1 { margin: 0; font-size: 24px; font-weight: 600; }
    .subtitle { margin: 4px 0 0; font-size: 13px; color: var(--ab-text-muted); }

    .phase-banner {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 12px 16px;
      margin-bottom: 24px;
      border-radius: var(--ab-radius-sm);
      border: 1px solid var(--ab-border);
      background: color-mix(in srgb, var(--ab-warning, #f59e0b) 8%, transparent);
      color: var(--ab-text-secondary);
      font-size: 13px;
      line-height: 1.5;
      mat-icon { color: var(--ab-warning, #f59e0b); flex-shrink: 0; }
      strong { display: block; margin-bottom: 2px; color: var(--ab-text-primary); font-weight: 600; }
    }

    .zone { margin-bottom: 28px; }
    .zone-header {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      margin-bottom: 10px;
    }
    .zone-header h2 {
      margin: 0;
      font-size: 14px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: var(--ab-text-secondary);
    }
    .zone-meta {
      font-size: 12px;
      color: var(--ab-text-muted);
    }

    .empty-card {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 36px 16px;
      border-radius: var(--ab-radius-sm);
      border: 1px dashed var(--ab-border);
      background: var(--ab-surface);
      color: var(--ab-text-muted);
      text-align: center;
      p { margin: 0; }
      .hint { font-size: 12px; opacity: 0.7; }
      &.error { border-style: solid; border-color: var(--ab-loss); color: var(--ab-loss); }
    }
    .empty-icon { font-size: 36px; width: 36px; height: 36px; opacity: 0.45; }

    .loading-state {
      display: flex;
      justify-content: center;
      padding: 36px 0;
    }

    .session-list { display: flex; flex-direction: column; gap: 8px; }
    .session-card {
      border: 1px solid var(--ab-border);
      border-radius: var(--ab-radius-sm);
      background: var(--ab-surface);
      padding: 12px 16px;
      &.real { border-top: 3px solid var(--ab-loss); }
      header {
        display: flex; align-items: center; gap: 10px; margin-bottom: 8px;
      }
    }
    .status-dot {
      width: 8px; height: 8px; border-radius: 50%; background: var(--ab-text-muted);
      &.status-running { background: var(--ab-profit); box-shadow: 0 0 6px var(--ab-profit); }
      &.status-paused { background: #f59e0b; }
      &.status-error { background: var(--ab-loss); }
    }
    .status-text { font-size: 11px; font-weight: 600; letter-spacing: 0.5px; }
    .env-pill {
      font-size: 10px; padding: 2px 8px; border-radius: 10px; font-weight: 600; letter-spacing: 0.4px;
      background: color-mix(in srgb, var(--ab-text-muted) 18%, transparent);
      color: var(--ab-text-secondary);
      &.real { background: var(--ab-loss-bg); color: var(--ab-loss); }
    }
    .card-title { font-size: 13px; font-weight: 500; }
    .card-spacer { flex: 1; }
    .metrics {
      display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px;
      div { display: flex; flex-direction: column; }
      span { font-size: 11px; color: var(--ab-text-muted); }
      strong { font-size: 14px; font-weight: 600; }
    }

    .account-list { display: flex; flex-direction: column; gap: 8px; }
    .account-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 12px 16px;
      border-radius: var(--ab-radius-sm);
      border: 1px solid var(--ab-border);
      background: var(--ab-surface);
      transition: border-color 0.15s, background 0.15s;
      &.readonly, &.unreachable { opacity: 0.7; }
    }
    .row-left { display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1; }
    .platform-icon {
      font-size: 22px; width: 22px; height: 22px;
      color: var(--ab-text-muted);
    }
    .row-info { min-width: 0; }
    .row-label {
      font-size: 14px; font-weight: 500;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .row-meta {
      display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 2px;
    }
    .platform-tag { font-size: 11px; color: var(--ab-text-muted); }
    .env-badge {
      display: inline-block; padding: 1px 8px; border-radius: 8px;
      font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.4px;
      background: color-mix(in srgb, var(--ab-text-muted) 15%, transparent);
      color: var(--ab-text-secondary);
      &.real { background: var(--ab-loss-bg); color: var(--ab-loss); }
    }
    .cap-badge {
      display: inline-block; padding: 1px 8px; border-radius: 8px;
      font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.4px;
      &.ok { background: color-mix(in srgb, var(--ab-profit) 15%, transparent); color: var(--ab-profit); }
      &.warn { background: color-mix(in srgb, #f59e0b 18%, transparent); color: #f59e0b; }
      &.err { background: var(--ab-loss-bg); color: var(--ab-loss); }
      &.muted { background: color-mix(in srgb, var(--ab-text-muted) 15%, transparent); color: var(--ab-text-muted); }
    }
    .meta-detail { font-size: 11px; color: var(--ab-text-muted); opacity: 0.7; }
    .row-right { display: flex; align-items: center; gap: 8px; }
    .status-pending { font-size: 12px; color: var(--ab-text-muted); }

    .stopped-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
    .stopped-list li {
      display: grid;
      grid-template-columns: 80px 64px 1fr 100px;
      gap: 12px;
      padding: 8px 12px;
      border-radius: var(--ab-radius-sm);
      background: var(--ab-surface);
      font-size: 12px;
      align-items: center;
    }
    .stopped-when { color: var(--ab-text-muted); }
    .stopped-mode { font-weight: 600; text-transform: uppercase; font-size: 10px; }
    .stopped-strategy { color: var(--ab-text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .stopped-pnl { text-align: right; font-variant-numeric: tabular-nums; }
    .stopped-pnl.profit { color: var(--ab-profit); }
    .stopped-pnl.loss { color: var(--ab-loss); }
  `,
})
export class OperateComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly subs = new Subscription();

  readonly sessions = signal<OperateSessionSummary[]>([]);
  readonly stoppedSessions = signal<OperateSessionSummary[]>([]);
  readonly sessionsLoading = signal(true);
  readonly stoppingId = signal<string | null>(null);

  readonly snapshots = signal<AccountSnapshot[]>([]);
  readonly accountsLoading = signal(true);
  readonly accountsError = signal<string | null>(null);

  ngOnInit(): void {
    this.reload();
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  reload(): void {
    this.sessionsLoading.set(true);
    this.accountsLoading.set(true);
    this.accountsError.set(null);

    this.subs.add(
      this.api.getOperateSessions().subscribe({
        next: ({ sessions }) => {
          this.sessions.set(
            sessions.filter(
              s => s.status === 'running' || s.status === 'paused' || s.status === 'starting',
            ),
          );
          this.stoppedSessions.set(
            sessions
              .filter(s => s.status === 'stopped' || s.status === 'error')
              .slice(0, 10),
          );
          this.sessionsLoading.set(false);
        },
        error: () => {
          this.sessions.set([]);
          this.stoppedSessions.set([]);
          this.sessionsLoading.set(false);
        },
      }),
    );

    this.subs.add(
      this.api.getAccounts().subscribe({
        next: (accs: AccountEntry[]) => {
          if (!accs.length) {
            this.snapshots.set([]);
            this.accountsLoading.set(false);
            return;
          }
          this.fetchSnapshots(accs);
        },
        error: (err: unknown) => {
          this.accountsError.set(err instanceof Error ? err.message : 'Failed to load accounts');
          this.accountsLoading.set(false);
        },
      }),
    );
  }

  /**
   * Resolve each account into a capability snapshot. Disabled accounts and
   * accounts that fail the info fetch are marked accordingly so the user
   * understands why they can't operate them.
   */
  private fetchSnapshots(accs: AccountEntry[]): void {
    const probes = accs.map(acc => {
      if (!acc.enabled) {
        return of<AccountInfoResponse | null>(null);
      }
      return this.api.getAccountInfo(acc.id).pipe(
        catchError(() => of<AccountInfoResponse | null>(null)),
      );
    });

    this.subs.add(
      forkJoin(probes).subscribe(results => {
        const out: AccountSnapshot[] = accs.map((acc, i) => {
          const r = results[i];
          if (!acc.enabled) {
            return {
              account: acc,
              status: 'unknown',
              environment: acc.environment,
              detail: 'Account is disabled',
            };
          }
          if (!r) {
            return {
              account: acc,
              status: 'unreachable',
              environment: acc.environment,
              detail: 'Could not reach broker to verify trading scope',
            };
          }
          return this.buildSnapshot(acc, r);
        });
        const order: Record<AccountSnapshot['status'], number> = {
          readwrite: 0, readonly: 1, unreachable: 2, unknown: 3,
        };
        out.sort((a, b) => order[a.status] - order[b.status]);
        this.snapshots.set(out);
        this.accountsLoading.set(false);
      }),
    );
  }

  private buildSnapshot(acc: AccountEntry, info: AccountInfoResponse): AccountSnapshot {
    const env = info.environment ?? acc.environment;
    const isReadonly = info.readonly === true;

    let equity: number | undefined;
    if ('accountInfo' in info && info.platform === 'mt5') {
      equity = info.accountInfo.equity;
    } else if ('pnl' in info && info.pnl?.clientPortfolio) {
      equity = this.computeEtoroEquity(info.pnl.clientPortfolio);
    }

    return {
      account: acc,
      status: isReadonly ? 'readonly' : 'readwrite',
      environment: env ?? '',
      equity,
    };
  }

  private computeEtoroEquity(cp: EtoroClientPortfolio): number {
    let equity = cp.credit ?? 0;
    for (const p of cp.positions ?? []) {
      equity += p.unrealizedPnL?.pnL ?? 0;
    }
    return equity;
  }

  readwriteCount(): number {
    return this.snapshots().filter(s => s.status === 'readwrite').length;
  }

  readonlyCount(): number {
    return this.snapshots().filter(s => s.status === 'readonly').length;
  }

  platformIcon(platform: string): string {
    switch (platform) {
      case 'mt5': return 'show_chart';
      case 'etoro': return 'public';
      default: return 'account_circle';
    }
  }

  platformName(platform: string): string {
    switch (platform) {
      case 'mt5': return 'MetaTrader 5';
      case 'etoro': return 'eToro';
      default: return platform;
    }
  }

  goToAccounts(): void {
    void this.router.navigate(['/accounts']);
  }

  goToAccountDetail(id: string): void {
    void this.router.navigate(['/accounts', id]);
  }

  hasActiveSessionFor(accountId: string): boolean {
    return this.sessions().some((s) => s.accountId === accountId);
  }

  environmentFor(accountId: string): string {
    return this.snapshots().find((s) => s.account.id === accountId)?.environment ?? 'unknown';
  }

  accountLabelFor(accountId: string): string {
    return (
      this.snapshots().find((s) => s.account.id === accountId)?.account.label || 'Unknown account'
    );
  }

  openWizardForFirstReadwrite(): void {
    const snap = this.snapshots().find(
      (s) => s.status === 'readwrite' && !this.hasActiveSessionFor(s.account.id),
    );
    if (!snap) {
      this.snackBar.open('No read-write account is available for a new session.', 'OK', {
        duration: 4000,
      });
      return;
    }
    this.openWizardFor(snap);
  }

  openWizardFor(snap: AccountSnapshot): void {
    if (snap.status !== 'readwrite') return;
    if (this.hasActiveSessionFor(snap.account.id)) {
      this.snackBar.open('This account already has an active session.', 'OK', { duration: 3000 });
      return;
    }
    const data: NewSessionDialogData = {
      presetAccountId: snap.account.id,
      presetAccountLabel: snap.account.label || 'Untitled',
      presetPlatform: snap.account.platform === 'mt5' ? 'mt5' : 'etoro',
      presetEnvironment: snap.environment,
    };
    const ref = this.dialog.open<
      NewSessionDialogComponent,
      NewSessionDialogData,
      NewSessionDialogResult
    >(NewSessionDialogComponent, { data, autoFocus: false });

    this.subs.add(
      ref.afterClosed().subscribe((result) => {
        if (result?.created) {
          this.snackBar.open('Session created. Engine wiring ships in Phase 2.', 'OK', {
            duration: 4000,
          });
          this.reload();
        }
      }),
    );
  }

  stopSession(id: string): void {
    if (this.stoppingId()) return;
    this.stoppingId.set(id);
    this.subs.add(
      this.api.stopOperateSession(id).subscribe({
        next: () => {
          this.stoppingId.set(null);
          this.reload();
        },
        error: (err: unknown) => {
          this.stoppingId.set(null);
          const msg =
            (err as { error?: { error?: string } })?.error?.error ??
            (err instanceof Error ? err.message : 'Failed to stop session');
          this.snackBar.open(msg, 'OK', { duration: 4000 });
        },
      }),
    );
  }
}

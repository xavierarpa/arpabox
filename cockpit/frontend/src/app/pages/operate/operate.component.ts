import { Component, ChangeDetectionStrategy, OnInit, OnDestroy, inject, signal, computed, effect } from '@angular/core';
import { Router } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { DecimalPipe, DatePipe, UpperCasePipe } from '@angular/common';
import { Subscription, forkJoin, interval, of } from 'rxjs';
import { catchError, startWith, switchMap } from 'rxjs/operators';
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
import {
  EditRiskDialogComponent,
  EditRiskDialogData,
  EditRiskDialogResult,
} from './edit-risk-dialog/edit-risk-dialog.component';
import {
  SessionReportDialogComponent,
  SessionReportDialogData,
} from './session-report-dialog/session-report-dialog.component';

/**
 * Operate page.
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
        <p class="subtitle">Autonomous trading sessions on real-trading accounts.</p>
      </div>
      <div class="header-actions">
        @if (realRunningCount() > 0) {
          <button
            mat-stroked-button
            color="warn"
            (click)="pauseAllReal()"
            matTooltip="Pause every running session whose account is real"
          >
            <mat-icon>pause_circle</mat-icon>
            Pause all real ({{ realRunningCount() }})
          </button>
          <button
            mat-flat-button
            color="warn"
            (click)="flattenAllReal()"
            matTooltip="Stop and flatten every real session. Requires confirmation."
          >
            <mat-icon>warning</mat-icon>
            Flatten all real
          </button>
        }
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
    </div>

    @if (orphanedSessions().length > 0) {
      <div class="alert-banner warn">
        <mat-icon>restart_alt</mat-icon>
        <div class="alert-body">
          <strong>Cockpit restart detected.</strong>
          <span>
            {{ orphanedSessions().length }} session(s) were forcibly stopped because the cockpit
            restarted while they were running. Review them below before starting again.
          </span>
        </div>
        <button mat-stroked-button (click)="acknowledgeRestart()">
          <mat-icon>check</mat-icon>
          Acknowledge
        </button>
      </div>
    }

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
                @if (s.timeframe) {
                  <span class="tf-chip" matTooltip="Strategy timeframe">{{ s.timeframe }}</span>
                }
                @if (isStale(s)) {
                  <span
                    class="stale-chip"
                    [matTooltip]="staleTooltip(s)"
                  >
                    <mat-icon>signal_wifi_bad</mat-icon>
                    STALE DATA
                  </span>
                }
                <span class="card-title">
                  {{ accountLabelFor(s.accountId) }} · {{ s.strategyFile }}
                </span>
                @if (s.lastError) {
                  <span
                    class="err-chip"
                    [matTooltip]="s.lastError.message"
                  >
                    <mat-icon>error_outline</mat-icon>
                    {{ formatErrorCode(s.lastError.code) }}
                  </span>
                }
                @if (s.strategyDrift) {
                  <span
                    class="drift-chip"
                    matTooltip="The strategy file on disk has changed since this session started. Stop and create a new session to pick up the new version."
                  >
                    <mat-icon>history</mat-icon>
                    Strategy drift
                  </span>
                }
                <span class="card-spacer"></span>
                @if (s.status === 'running' || s.status === 'starting') {
                  <button
                    mat-stroked-button
                    [disabled]="mutatingId() === s.id"
                    (click)="pauseSession(s.id)"
                  >
                    <mat-icon>pause</mat-icon>
                    Pause
                  </button>
                } @else if (s.status === 'paused') {
                  <button
                    mat-stroked-button
                    [disabled]="mutatingId() === s.id"
                    (click)="resumeSession(s.id)"
                  >
                    <mat-icon>play_arrow</mat-icon>
                    Resume
                  </button>
                }
                <button
                  mat-stroked-button
                  [disabled]="mutatingId() === s.id"
                  (click)="editRisk(s)"
                  matTooltip="Edit soft-risk parameters (open positions, daily loss)."
                >
                  <mat-icon>tune</mat-icon>
                  Edit risk
                </button>
                <button
                  mat-stroked-button
                  (click)="openReport(s)"
                  matTooltip="Open the session report (events, equity sparkline, log path)."
                >
                  <mat-icon>insights</mat-icon>
                  Open report
                </button>
                <button
                  mat-stroked-button
                  color="warn"
                  [disabled]="mutatingId() === s.id"
                  (click)="stopSession(s.id, false)"
                  matTooltip="Soft stop: no new entries, existing positions keep running."
                >
                  @if (mutatingId() === s.id) {
                    <mat-spinner diameter="16"></mat-spinner>
                  } @else {
                    <mat-icon>stop</mat-icon>
                  }
                  Stop
                </button>
                <button
                  mat-flat-button
                  color="warn"
                  [disabled]="mutatingId() === s.id"
                  (click)="stopSession(s.id, true)"
                  matTooltip="Hard stop: close every open position immediately."
                >
                  <mat-icon>flash_on</mat-icon>
                  Flatten &amp; Stop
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
        <span class="zone-meta">{{ displayedStoppedSessions().length }} entries</span>
      </header>

      @if (displayedStoppedSessions().length === 0) {
        <div class="empty-card">
          <mat-icon class="empty-icon">history</mat-icon>
          <p>No past sessions yet.</p>
        </div>
      } @else {
        <ul class="stopped-list">
          @for (s of displayedStoppedSessions(); track s.id) {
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
              <button
                mat-icon-button
                class="stopped-report"
                (click)="openReport(s)"
                matTooltip="Open report"
              >
                <mat-icon>insights</mat-icon>
              </button>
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

    .header-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

    .drift-chip {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.02em;
      text-transform: uppercase;
      background: color-mix(in srgb, var(--ab-warning, #f59e0b) 18%, transparent);
      color: var(--ab-warning, #f59e0b);
      border: 1px solid color-mix(in srgb, var(--ab-warning, #f59e0b) 50%, transparent);
      mat-icon { font-size: 13px; width: 13px; height: 13px; }
    }

    .tf-chip {
      display: inline-flex; align-items: center;
      padding: 1px 8px; border-radius: 8px;
      font-size: 10px; font-weight: 700; letter-spacing: 0.4px;
      background: color-mix(in srgb, var(--ab-text-secondary) 14%, transparent);
      color: var(--ab-text-secondary);
    }

    .err-chip {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 2px 8px; border-radius: 999px;
      font-size: 11px; font-weight: 600; letter-spacing: 0.02em;
      text-transform: uppercase;
      background: var(--ab-loss-bg);
      color: var(--ab-loss);
      border: 1px solid color-mix(in srgb, var(--ab-loss) 50%, transparent);
      cursor: help;
      mat-icon { font-size: 13px; width: 13px; height: 13px; }
    }

    .stale-chip {
      display: inline-flex; align-items: center; gap: 4px;
      padding: 2px 8px; border-radius: 999px;
      font-size: 11px; font-weight: 700; letter-spacing: 0.04em;
      background: color-mix(in srgb, var(--ab-warning, #f59e0b) 18%, transparent);
      color: var(--ab-warning, #f59e0b);
      border: 1px solid color-mix(in srgb, var(--ab-warning, #f59e0b) 50%, transparent);
      cursor: help;
      mat-icon { font-size: 13px; width: 13px; height: 13px; }
    }

    .alert-banner {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 12px 16px;
      margin-bottom: 20px;
      border-radius: var(--ab-radius-sm);
      border: 1px solid var(--ab-border);
      background: var(--ab-surface);
      font-size: 13px;
      line-height: 1.5;
      .alert-body { flex: 1; }
      .alert-body strong { display: block; color: var(--ab-text-primary); font-weight: 600; }
      mat-icon { flex-shrink: 0; }
      &.warn {
        border-left: 3px solid var(--ab-warning, #f59e0b);
        mat-icon { color: var(--ab-warning, #f59e0b); }
      }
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
  private readonly title = inject(Title);
  private readonly subs = new Subscription();

  readonly sessions = signal<OperateSessionSummary[]>([]);
  readonly stoppedSessions = signal<OperateSessionSummary[]>([]);
  readonly sessionsLoading = signal(true);
  /** Id of the session currently being mutated (stop / pause / resume). */
  readonly mutatingId = signal<string | null>(null);
  readonly restartAcknowledged = signal(false);

  readonly snapshots = signal<AccountSnapshot[]>([]);
  readonly accountsLoading = signal(true);
  readonly accountsError = signal<string | null>(null);

  /** Sessions stopped because the cockpit restarted while they were running. */
  readonly orphanedSessions = computed(() =>
    this.restartAcknowledged()
      ? []
      : this.stoppedSessions().filter((s) => s.lastError?.code === 'cockpit-restart'),
  );

  /**
   * Stopped sessions shown in zone C. Orphans from a cockpit restart stay
   * visible until the user acknowledges the banner; after acknowledge they
   * are hidden so the zone is not cluttered indefinitely.
   */
  readonly displayedStoppedSessions = computed(() =>
    this.restartAcknowledged()
      ? this.stoppedSessions().filter((s) => s.lastError?.code !== 'cockpit-restart')
      : this.stoppedSessions(),
  );

  /** Number of running sessions whose account environment is `real`. */
  readonly realRunningCount = computed(
    () =>
      this.sessions().filter(
        (s) => s.status === 'running' && this.environmentFor(s.accountId) === 'real',
      ).length,
  );

  constructor() {
    // Tab title flips while at least one real session is running so the user
    // never confuses an Operate tab with another cockpit tab. Restored on dispose.
    effect(() => {
      const count = this.realRunningCount();
      const base = 'ArpaBox';
      this.title.setTitle(count > 0 ? `\u25CF REAL \u00B7 ${base}` : base);
    });
  }

  ngOnInit(): void {
    this.startSessionPolling();
    this.reloadAccounts();
  }

  ngOnDestroy(): void {
    this.subs.unsubscribe();
  }

  /**
   * Sessions are polled every 5 s so the page reflects status changes (e.g. an
   * engine-driven stop, or another tab creating a session) without a manual
   * reload. The first emission fires immediately so the UI hydrates fast.
   */
  private startSessionPolling(): void {
    this.sessionsLoading.set(true);
    this.subs.add(
      interval(5000)
        .pipe(
          startWith(0),
          switchMap(() => this.api.getOperateSessions().pipe(catchError(() => of(null)))),
        )
        .subscribe((res) => {
          this.sessionsLoading.set(false);
          if (!res) return;
          this.sessions.set(
            res.sessions.filter(
              (s) => s.status === 'running' || s.status === 'paused' || s.status === 'starting',
            ),
          );
          this.stoppedSessions.set(
            res.sessions
              .filter((s) => s.status === 'stopped' || s.status === 'error')
              .slice(0, 10),
          );
        }),
    );
  }

  /** Accounts and capability snapshots are reloaded only on demand (init or user action). */
  reloadAccounts(): void {
    this.accountsLoading.set(true);
    this.accountsError.set(null);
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

  /** Manual full reload (button / after creating a session). */
  reload(): void {
    this.refreshSessionsOnce();
    this.reloadAccounts();
  }

  /** One-shot session fetch used after mutations to update the UI immediately. */
  private refreshSessionsOnce(): void {
    this.subs.add(
      this.api.getOperateSessions().subscribe({
        next: ({ sessions }) => {
          this.sessions.set(
            sessions.filter(
              (s) => s.status === 'running' || s.status === 'paused' || s.status === 'starting',
            ),
          );
          this.stoppedSessions.set(
            sessions
              .filter((s) => s.status === 'stopped' || s.status === 'error')
              .slice(0, 10),
          );
        },
        error: () => {
          /* polling will recover */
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
          // Optimistically prepend the new session so it shows up in zone A
          // immediately instead of waiting for the next 5 s poll. The poll
          // then reconciles with the backend's authoritative state.
          if (result.session) {
            this.sessions.update((list) => [result.session!, ...list]);
          }
          this.snackBar.open('Session created.', 'OK', { duration: 3000 });
          this.reload();
        }
      }),
    );
  }

  /**
   * Map machine-readable `lastError.code` values to short human labels.
   * Unknown codes fall back to a normalised version of the code itself so
   * users still see something readable in the chip.
   */
  formatErrorCode(code: string): string {
    switch (code) {
      case 'token-expired':       return 'Token expired';
      case 'capability-lost':     return 'Capability lost';
      case 'bridge-offline':      return 'Bridge offline';
      case 'sl-missing':          return 'No stop loss';
      case 'preflight-failed':    return 'Pre-flight failed';
      case 'start-failed':        return 'Start failed';
      case 'stop-failed':         return 'Stop failed';
      case 'flatten-failed':      return 'Flatten failed';
      case 'flatten-partial':     return 'Flatten partial';
      case 'cockpit-restart':     return 'Cockpit restart';
      case 'order-open-failed':   return 'Order rejected';
      case 'modify-stop-failed':  return 'SL modify failed';
      case 'close-failed':        return 'Close failed';
      case 'strategy-eval-failed':return 'Strategy error';
      case 'entry-without-sl':    return 'Entry blocked';
      default:
        return code
          .replace(/[-_]/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase());
    }
  }

  /**
   * True when an active session has not produced a fresh tick in > 5 s.
   * Stopped / errored sessions are never marked stale.
   */
  isStale(s: OperateSessionSummary): boolean {
    if (s.status !== 'running' && s.status !== 'starting' && s.status !== 'paused') {
      return false;
    }
    const t = s.lastTickAt ?? 0;
    if (!t) return s.status === 'running'; // running but never ticked → stale
    return Date.now() - t > 5_000;
  }

  staleTooltip(s: OperateSessionSummary): string {
    const t = s.lastTickAt ?? 0;
    if (!t) return 'No quote ticks observed yet for this session.';
    const ageSec = Math.round((Date.now() - t) / 1000);
    return `Last quote tick ${ageSec}s ago. The bridge or feed may be down.`;
  }

  stopSession(id: string, flatten: boolean): void {
    if (this.mutatingId()) return;
    if (flatten) {
      const ok = window.confirm(
        'Flatten & Stop will close every open position immediately. Continue?',
      );
      if (!ok) return;
    }
    this.mutatingId.set(id);
    this.subs.add(
      this.api.stopOperateSession(id, flatten).subscribe({
        next: () => {
          this.mutatingId.set(null);
          this.reload();
        },
        error: (err: unknown) => {
          this.mutatingId.set(null);
          this.showError(err, 'Failed to stop session');
        },
      }),
    );
  }

  pauseSession(id: string): void {
    if (this.mutatingId()) return;
    this.mutatingId.set(id);
    this.subs.add(
      this.api.pauseOperateSession(id).subscribe({
        next: () => {
          this.mutatingId.set(null);
          this.reload();
        },
        error: (err: unknown) => {
          this.mutatingId.set(null);
          this.showError(err, 'Failed to pause session');
        },
      }),
    );
  }

  resumeSession(id: string): void {
    if (this.mutatingId()) return;
    this.mutatingId.set(id);
    this.subs.add(
      this.api.resumeOperateSession(id).subscribe({
        next: () => {
          this.mutatingId.set(null);
          this.reload();
        },
        error: (err: unknown) => {
          this.mutatingId.set(null);
          this.showError(err, 'Failed to resume session');
        },
      }),
    );
  }

  pauseAllReal(): void {
    const targets = this.sessions().filter(
      (s) => s.status === 'running' && this.environmentFor(s.accountId) === 'real',
    );
    for (const s of targets) {
      this.subs.add(
        this.api.pauseOperateSession(s.id).subscribe({
          error: (err: unknown) => this.showError(err, `Failed to pause ${s.id}`),
        }),
      );
    }
    this.snackBar.open(`Pausing ${targets.length} real session(s)\u2026`, 'OK', { duration: 3000 });
  }

  flattenAllReal(): void {
    const targets = this.sessions().filter(
      (s) =>
        (s.status === 'running' || s.status === 'paused') &&
        this.environmentFor(s.accountId) === 'real',
    );
    if (targets.length === 0) return;
    const ok = window.confirm(
      `Flatten & Stop ${targets.length} real session(s)? Every open position will be closed.`,
    );
    if (!ok) return;
    for (const s of targets) {
      this.subs.add(
        this.api.stopOperateSession(s.id, true).subscribe({
          error: (err: unknown) => this.showError(err, `Failed to flatten ${s.id}`),
        }),
      );
    }
    this.snackBar.open(`Flattening ${targets.length} real session(s)\u2026`, 'OK', {
      duration: 4000,
    });
  }

  acknowledgeRestart(): void {
    this.restartAcknowledged.set(true);
  }

  editRisk(session: OperateSessionSummary): void {
    const ref = this.dialog.open<
      EditRiskDialogComponent,
      EditRiskDialogData,
      EditRiskDialogResult
    >(EditRiskDialogComponent, {
      data: { session },
      autoFocus: false,
    });
    ref.afterClosed().subscribe((result) => {
      if (result?.updated) {
        this.snackBar.open('Risk updated.', 'OK', { duration: 2500 });
        this.reload();
      }
    });
  }

  /**
   * Open the session report dialog (events list, counters, equity sparkline,
   * log path). Available for both running and stopped sessions.
   */
  openReport(session: OperateSessionSummary): void {
    this.dialog.open<SessionReportDialogComponent, SessionReportDialogData, void>(
      SessionReportDialogComponent,
      {
        data: { session },
        autoFocus: false,
        width: '760px',
      },
    );
  }

  private showError(err: unknown, fallback: string): void {
    const msg =
      (err as { error?: { error?: string } })?.error?.error ??
      (err instanceof Error ? err.message : fallback);
    this.snackBar.open(msg, 'OK', { duration: 4000 });
  }
}

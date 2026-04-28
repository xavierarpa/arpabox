import { Component, ChangeDetectionStrategy, inject, signal, computed, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatDialogModule, MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatChipsModule } from '@angular/material/chips';
import { ApiService, BacktestRun, AccountReportListEntry } from '../../core/api.service';
import { ConfirmDeleteAllDialogComponent } from './confirm-delete-all-dialog.component';

const PERIOD_MAP: Record<string, string> = {
  OneMinute: '1m', FiveMinutes: '5m', FifteenMinutes: '15m',
  ThirtyMinutes: '30m', OneHour: '1h', FourHours: '4h',
  OneDay: '1d', OneWeek: '1w', Simulator: 'Sim',
};

function shortPeriod(raw: string | undefined): string {
  if (!raw) return '';
  return PERIOD_MAP[raw] ?? raw;
}

function shortDateRange(start?: string, end?: string): string {
  if (!start) return '';
  const fmt = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };
  const s = fmt(start);
  if (!end) return s;
  const e = fmt(end);
  return s === e ? s : `${s} – ${e}`;
}

@Component({
  selector: 'app-logs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, FormsModule,
    MatCardModule, MatIconModule, MatButtonModule, MatProgressBarModule,
    MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatChipsModule,
  ],
  template: `
    <div class="page-header">
      <h1>Logs</h1>
      @if (runs().length > 0) {
        <button mat-raised-button color="warn" (click)="confirmDeleteAll()">
          <mat-icon>delete_sweep</mat-icon>
          Delete All
        </button>
      }
    </div>

    @if (loading()) {
      <mat-progress-bar mode="indeterminate" />
    }

    @if (error(); as err) {
      <div class="error-msg">
        <mat-icon>error</mat-icon> {{ err }}
      </div>
    }

    <!-- Empty state -->
    @if (!loading() && runs().length === 0 && accountReports().length === 0) {
      <mat-card class="empty-card">
        <mat-card-content>
          <div class="empty-state">
            <mat-icon>science</mat-icon>
            <p>No logs found.</p>
            <a mat-flat-button color="primary" routerLink="/tester">
              <mat-icon>play_arrow</mat-icon>
              Run your first backtest
            </a>
          </div>
        </mat-card-content>
      </mat-card>
    }

    <!-- Filters toolbar -->
    @if (runs().length > 0) {
      <div class="filters-bar">
        <mat-form-field appearance="outline" class="search-field" subscriptSizing="dynamic">
          <mat-icon matPrefix>search</mat-icon>
          <input matInput placeholder="Search by name…"
            [ngModel]="searchQuery()" (ngModelChange)="searchQuery.set($event)" />
        </mat-form-field>

        <mat-form-field appearance="outline" class="filter-field" subscriptSizing="dynamic">
          <mat-label>Platform</mat-label>
          <mat-select [ngModel]="filterPlatform()" (ngModelChange)="filterPlatform.set($event)">
            <mat-option value="">All</mat-option>
            @for (p of availablePlatforms(); track p) {
              <mat-option [value]="p">{{ p }}</mat-option>
            }
          </mat-select>
        </mat-form-field>

        <mat-form-field appearance="outline" class="filter-field" subscriptSizing="dynamic">
          <mat-label>Instrument</mat-label>
          <mat-select [ngModel]="filterInstrument()" (ngModelChange)="filterInstrument.set($event)">
            <mat-option value="">All</mat-option>
            @for (s of availableSymbols(); track s) {
              <mat-option [value]="s">{{ s }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      </div>

      @if (filteredRuns().length === 0) {
        <mat-card>
          <mat-card-content>
            <p class="placeholder">
              <mat-icon>filter_list_off</mat-icon>
              No runs match the current filters.
            </p>
          </mat-card-content>
        </mat-card>
      }
    }

    @if (accountReports().length > 0) {
      <section class="platform-section">
        <h2 class="platform-title">Account Reports</h2>
        <div class="runs-list">
          @for (rep of accountReports(); track rep.id) {
            <mat-card class="run-card">
              <mat-card-header>
                <mat-icon mat-card-avatar>account_balance_wallet</mat-icon>
                <ng-container matCardTitle>
                  <span>{{ rep.manifest?.name || rep.id }}</span>
                </ng-container>
                <mat-card-subtitle>
                  <span>{{ rep.platform }}</span>
                  @if (rep.manifest?.environment; as env) {
                    <span class="sep">·</span>
                    <span class="env-tag" [class.real]="env === 'real'">{{ env }}</span>
                  }
                  @if (rep.manifest?.generated_at; as ts) {
                    <span class="sep">·</span>
                    <span class="mono">{{ formatTimestamp(ts) }}</span>
                  }
                </mat-card-subtitle>
              </mat-card-header>
              <mat-card-content>
                @if (rep.summary; as s) {
                  <div class="run-stats">
                    <span>{{ s.positionCount }} positions</span>
                    <span [class]="s.unrealizedPnl >= 0 ? 'text-profit' : 'text-loss'">
                      P&L: {{ s.unrealizedPnl >= 0 ? '+' : '' }}{{ s.unrealizedPnl.toFixed(2) }}
                    </span>
                    <span>Equity: {{ s.equity.toFixed(2) }}</span>
                  </div>
                  @if (s.positions_without_sl > 0) {
                    <div class="warn-line">
                      <mat-icon>warning</mat-icon>
                      {{ s.positions_without_sl }} without SL
                    </div>
                  }
                }
                @if (rep.manifest?.account_label; as label) {
                  <div class="instrument-chips">
                    <span class="instrument-chip">{{ label }}</span>
                  </div>
                }
              </mat-card-content>
              <mat-card-actions>
                <a mat-button [routerLink]="['/logs', 'account-report', rep.platform, rep.id]">
                  <mat-icon>visibility</mat-icon>
                  Open
                </a>
                <span class="spacer"></span>
                <button mat-icon-button class="delete-btn" (click)="deleteAccountReport(rep)">
                  <mat-icon>delete</mat-icon>
                </button>
              </mat-card-actions>
            </mat-card>
          }
        </div>
      </section>
    }

    @for (group of groupedRuns(); track group.platform) {
      <section class="platform-section">
        <h2 class="platform-title">{{ group.platform }}</h2>
        <div class="runs-list">
          @for (run of group.runs; track run.id) {
            <mat-card class="run-card">
              <mat-card-header>
                <mat-icon mat-card-avatar>assessment</mat-icon>
                @if (editingRun() === run.id) {
                  <input
                    class="rename-input"
                    [ngModel]="renameDraft()"
                    (ngModelChange)="renameDraft.set($event)"
                    (keydown.enter)="confirmRename(run)"
                    (keydown.escape)="cancelRename()"
                    (blur)="confirmRename(run)"
                    autofocus
                  />
                } @else {
                  <ng-container matCardTitle>
                    <span>{{ run.id }}</span>
                    <button mat-icon-button class="rename-btn" (click)="startRename(run); $event.stopPropagation()">
                      <mat-icon>edit</mat-icon>
                    </button>
                  </ng-container>
                }
                <mat-card-subtitle>
                  <span>{{ run.platform }}</span>
                  @if (run.manifest?.mode; as md) {
                    <span class="sep">·</span>
                    <span class="mode-tag" [class]="'mode-' + md">{{ md }}</span>
                  }
                  @if (run.summary; as s) {
                    @if (shortPeriod(s.period); as tf) {
                      <span class="sep">·</span>
                      <span class="mono">{{ tf }}</span>
                    }
                    @if (shortDateRange(s.date_start, s.date_end); as dr) {
                      <span class="sep">·</span>
                      <span>{{ dr }}</span>
                    }
                  }
                </mat-card-subtitle>
              </mat-card-header>
              <mat-card-content>
                @if (run.summary; as s) {
                  <div class="run-stats">
                    <span>{{ s.metrics.total_trades }} trades</span>
                    <span>WR: {{ (s.metrics.win_rate * 100).toFixed(1) }}%</span>
                    <span [class]="s.metrics.net_pnl >= 0 ? 'text-profit' : 'text-loss'">
                      P&L: {{ s.metrics.net_pnl >= 0 ? '+' : '' }}{{ s.metrics.net_pnl.toFixed(2) }}
                    </span>
                  </div>
                }
                @if (run.symbols.length) {
                  <div class="instrument-chips">
                    @for (sym of run.symbols; track sym) {
                      <span class="instrument-chip">{{ sym }}</span>
                    }
                  </div>
                }
              </mat-card-content>
              <mat-card-actions>
                <a mat-button [routerLink]="['/logs', run.platform, run.id, 'report']">
                  <mat-icon>bar_chart</mat-icon>
                  Report
                </a>
                <a mat-button [routerLink]="['/logs', run.platform, run.id, 'tradeviewer']">
                  <mat-icon>candlestick_chart</mat-icon>
                  Trade Viewer
                </a>
                <span class="spacer"></span>
                <button mat-icon-button class="delete-btn" (click)="deleteRun(run)">
                  <mat-icon>delete</mat-icon>
                </button>
              </mat-card-actions>
            </mat-card>
          }
        </div>
      </section>
    }
  `,
  styles: `
    :host { display: block; }
    .page-header {
      display: flex; align-items: center; justify-content: space-between;
      margin: 0 0 24px;
      h1 { margin: 0; font-size: 24px; font-weight: 600; }
    }
    .empty-card {
      .empty-state {
        display: flex; flex-direction: column; align-items: center;
        gap: 16px; padding: 48px 32px; text-align: center;
        mat-icon { font-size: 56px; width: 56px; height: 56px; color: var(--ab-inactive); }
        p { color: var(--ab-text-secondary); margin: 0; font-size: 16px; }
      }
    }
    .placeholder {
      color: var(--ab-text-secondary);
      display: flex; flex-direction: column; align-items: center;
      gap: 12px; padding: 32px; text-align: center;
      mat-icon { font-size: 48px; width: 48px; height: 48px; color: var(--ab-inactive); }
    }
    .error-msg {
      display: flex; align-items: center; gap: 8px;
      color: var(--ab-loss); margin-bottom: 16px;
    }
    .filters-bar {
      display: flex; gap: 12px; margin-bottom: 20px; flex-wrap: wrap; align-items: center;
      .search-field { flex: 1 1 240px; }
      .filter-field { flex: 0 1 180px; }
    }
    .platform-section {
      margin-bottom: 32px;
    }
    .platform-title {
      font-size: 18px; font-weight: 500;
      text-transform: capitalize;
      margin: 0 0 12px;
      color: var(--ab-text-secondary);
      border-bottom: 1px solid var(--ab-border, rgba(255,255,255,0.12));
      padding-bottom: 6px;
    }
    .runs-list {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
      gap: 16px;
    }
    .run-card {
      mat-icon[mat-card-avatar] {
        font-size: 32px; width: 32px; height: 32px;
        color: var(--ab-accent);
      }
      .rename-btn {
        --mdc-icon-button-icon-size: 16px;
        width: 28px; height: 28px;
        opacity: 0.4;
        &:hover { opacity: 1; }
      }
      .rename-input {
        background: transparent;
        border: 1px solid var(--ab-accent);
        border-radius: 4px;
        color: var(--ab-text-primary);
        font: inherit;
        font-size: 14px;
        padding: 2px 6px;
        outline: none;
        width: 100%;
      }
      mat-card-subtitle {
        display: flex; align-items: center; gap: 4px;
        .sep { color: var(--ab-text-muted); }
        .mono { font-family: var(--ab-font-mono); }
      }
      mat-card-actions {
        display: flex; align-items: center;
        .spacer { flex: 1; }
        .delete-btn {
          --mdc-icon-button-icon-size: 18px;
          opacity: 0.4;
          color: var(--ab-loss, #ef5350);
          &:hover { opacity: 1; }
        }
      }
    }
    .run-stats {
      display: flex; gap: 16px;
      font-family: var(--ab-font-mono);
      font-size: 13px;
      color: var(--ab-text-secondary);
    }
    .instrument-chips {
      display: flex; flex-wrap: wrap; gap: 4px; margin-top: 8px;
      .instrument-chip {
        display: inline-block;
        font-size: 11px;
        font-family: var(--ab-font-mono);
        padding: 2px 8px;
        border-radius: 12px;
        background: rgba(255, 255, 255, 0.08);
        color: var(--ab-text-secondary);
        border: 1px solid var(--ab-border, rgba(255,255,255,0.12));
      }
    }
    .env-tag {
      font-size: 10px; padding: 1px 6px; border-radius: 6px; text-transform: uppercase;
      background: rgba(76, 175, 80, 0.18); color: var(--ab-profit, #4caf50);
      &.real { background: rgba(244, 67, 54, 0.18); color: var(--ab-loss, #ef5350); }
    }
    .mode-tag {
      font-size: 10px; padding: 1px 6px; border-radius: 6px; text-transform: uppercase;
      background: rgba(120, 144, 156, 0.2); color: var(--ab-text-secondary);
      &.mode-bot { background: rgba(33, 150, 243, 0.18); color: #64b5f6; }
      &.mode-manual { background: rgba(255, 167, 38, 0.18); color: #ffb74d; }
      &.mode-agent { background: rgba(156, 39, 176, 0.18); color: #ba68c8; }
      &.mode-ml { background: rgba(0, 188, 212, 0.18); color: #4dd0e1; }
    }
    .warn-line {
      display: flex; align-items: center; gap: 6px; margin-top: 6px;
      color: var(--ab-loss, #ef5350); font-size: 12px;
      mat-icon { font-size: 16px; width: 16px; height: 16px; }
    }
    .text-profit { color: var(--ab-profit, #4caf50); }
    .text-loss { color: var(--ab-loss, #ef5350); }
  `,
})
export class LogsComponent implements OnInit {
  private api = inject(ApiService);
  private dialog = inject(MatDialog);

  protected loading = signal(true);
  protected error = signal<string | null>(null);
  protected runs = signal<BacktestRun[]>([]);
  protected accountReports = signal<AccountReportListEntry[]>([]);
  protected editingRun = signal<string | null>(null);
  protected renameDraft = signal('');

  // Filters
  protected searchQuery = signal('');
  protected filterPlatform = signal('');
  protected filterInstrument = signal('');

  protected shortPeriod = shortPeriod;
  protected shortDateRange = shortDateRange;

  protected availablePlatforms = computed(() => {
    const set = new Set(this.runs().map(r => r.platform));
    return [...set].sort();
  });

  protected availableSymbols = computed(() => {
    const set = new Set<string>();
    for (const r of this.runs()) for (const s of r.symbols ?? []) set.add(s);
    return [...set].sort();
  });

  protected filteredRuns = computed(() => {
    let result = this.runs();
    const q = this.searchQuery().toLowerCase().trim();
    if (q) result = result.filter(r => r.id.toLowerCase().includes(q));
    const p = this.filterPlatform();
    if (p) result = result.filter(r => r.platform === p);
    const i = this.filterInstrument();
    if (i) result = result.filter(r => r.symbols?.includes(i));
    return result;
  });

  protected groupedRuns = computed(() => {
    const map = new Map<string, BacktestRun[]>();
    for (const run of this.filteredRuns()) {
      const list = map.get(run.platform);
      if (list) list.push(run);
      else map.set(run.platform, [run]);
    }
    return [...map.entries()].map(([platform, runs]) => ({ platform, runs }));
  });

  ngOnInit(): void {
    this.api.getBacktests().subscribe({
      next: runs => {
        this.runs.set(runs);
        this.loading.set(false);
      },
      error: err => {
        this.error.set(err.message || 'Failed to load backtest runs');
        this.loading.set(false);
      },
    });
    this.api.getAccountReports().subscribe({
      next: reports => this.accountReports.set(reports),
      error: () => { /* non-fatal: backtests still load */ },
    });
  }

  protected formatTimestamp(iso: string): string {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString();
  }

  protected deleteAccountReport(rep: AccountReportListEntry): void {
    this.api.deleteAccountReport(rep.platform, rep.id).subscribe({
      next: () => {
        this.accountReports.update(list =>
          list.filter(r => !(r.id === rep.id && r.platform === rep.platform)),
        );
      },
      error: err => {
        this.error.set(err.error?.detail || 'Delete failed');
      },
    });
  }

  protected startRename(run: BacktestRun): void {
    this.editingRun.set(run.id);
    this.renameDraft.set(run.id);
  }

  protected cancelRename(): void {
    this.editingRun.set(null);
  }

  protected confirmRename(run: BacktestRun): void {
    const newName = this.renameDraft().trim();
    if (!newName || newName === run.id) {
      this.cancelRename();
      return;
    }
    this.api.renameBacktest(run.platform, run.id, newName).subscribe({
      next: ({ id }) => {
        this.runs.update(rs =>
          rs.map(r => r.id === run.id ? { ...r, id } : r),
        );
        this.editingRun.set(null);
      },
      error: err => {
        this.error.set(err.error?.detail || 'Rename failed');
        this.editingRun.set(null);
      },
    });
  }

  protected deleteRun(run: BacktestRun): void {
    this.api.deleteBacktest(run.platform, run.id).subscribe({
      next: () => {
        this.runs.update(rs => rs.filter(r => !(r.id === run.id && r.platform === run.platform)));
      },
      error: err => {
        this.error.set(err.error?.detail || 'Delete failed');
      },
    });
  }

  protected confirmDeleteAll(): void {
    const ref = this.dialog.open(ConfirmDeleteAllDialogComponent);
    ref.afterClosed().subscribe(confirmed => {
      if (!confirmed) return;
      this.api.deleteAllBacktests().subscribe({
        next: () => this.runs.set([]),
        error: err => this.error.set(err.error?.detail || 'Delete all failed'),
      });
    });
  }
}

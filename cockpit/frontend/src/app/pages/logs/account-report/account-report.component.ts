import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTableModule } from '@angular/material/table';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ApiService, AccountReportDetail } from '../../../core/api.service';

@Component({
  selector: 'app-account-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DecimalPipe,
    MatCardModule, MatIconModule, MatButtonModule, MatProgressBarModule,
    MatTableModule, MatTooltipModule,
  ],
  template: `
    <div class="page-header">
      <button mat-icon-button (click)="goBack()" matTooltip="Back to Logs">
        <mat-icon>arrow_back</mat-icon>
      </button>
      <h1>Account Report</h1>
      @if (report(); as r) {
        @if (r.manifest; as m) {
          <span class="env-badge" [class.real]="m.environment === 'real'">{{ m.environment }}</span>
          <span class="report-name">{{ m.name }}</span>
        }
      }
      <span class="spacer"></span>
      @if (report()) {
        <button mat-stroked-button color="warn" (click)="deleteReport()">
          <mat-icon>delete</mat-icon>
          Delete
        </button>
      }
    </div>

    @if (loading()) { <mat-progress-bar mode="indeterminate" /> }

    @if (error(); as err) {
      <div class="error-msg"><mat-icon>error</mat-icon> {{ err }}</div>
    }

    @if (report(); as r) {
      <!-- Metadata -->
      @if (r.manifest; as m) {
        <mat-card class="meta-card">
          <mat-card-content>
            <div class="meta-grid">
              <div><span class="label">Account</span><span class="value">{{ m.account_label }}</span></div>
              <div><span class="label">Platform</span><span class="value">{{ m.platform }}</span></div>
              <div><span class="label">Environment</span><span class="value">{{ m.environment }}</span></div>
              <div><span class="label">Generated</span><span class="value mono">{{ formatDate(m.generated_at) }}</span></div>
              <div><span class="label">Schema</span><span class="value mono">v{{ m.schema_version }}</span></div>
              <div><span class="label">History</span>
                <span class="value">
                  @if (m.history_included && m.history_available) {
                    {{ r.summary?.history_entries ?? 0 }} entries
                  } @else if (m.history_included) {
                    Unavailable@if (m.history_note) { · {{ m.history_note }} }
                  } @else { Not included }
                </span>
              </div>
            </div>
          </mat-card-content>
        </mat-card>
      }

      <!-- Summary cards -->
      @if (r.summary; as s) {
        <div class="summary-grid">
          <div class="balance-card">
            <div class="card-label">Equity</div>
            <div class="card-value" [class.profit]="s.equity > 0" [class.loss]="s.equity < 0">
              \${{ s.equity | number:'1.2-2' }}
            </div>
          </div>
          <div class="balance-card">
            <div class="card-label">Available Cash</div>
            <div class="card-value">\${{ s.availableCash | number:'1.2-2' }}</div>
          </div>
          <div class="balance-card">
            <div class="card-label">Total Invested</div>
            <div class="card-value">\${{ s.totalInvested | number:'1.2-2' }}</div>
          </div>
          <div class="balance-card">
            <div class="card-label">Unrealized P&amp;L</div>
            <div class="card-value" [class.profit]="s.unrealizedPnl > 0" [class.loss]="s.unrealizedPnl < 0">
              {{ s.unrealizedPnl >= 0 ? '+' : '' }}\${{ s.unrealizedPnl | number:'1.2-2' }}
            </div>
          </div>
          <div class="balance-card">
            <div class="card-label">Positions</div>
            <div class="card-value">{{ s.positionCount }}</div>
          </div>
          <div class="balance-card">
            <div class="card-label">Without SL</div>
            <div class="card-value" [class.loss]="s.positions_without_sl > 0">{{ s.positions_without_sl }}</div>
          </div>
          <div class="balance-card">
            <div class="card-label">Total Max Loss</div>
            <div class="card-value">\${{ s.total_max_loss | number:'1.2-2' }}</div>
          </div>
          <div class="balance-card">
            <div class="card-label">Max Loss / Equity</div>
            <div class="card-value">{{ s.max_loss_pct_of_equity | number:'1.2-2' }}%</div>
          </div>
        </div>
      }

      <!-- Open positions -->
      @if (r.positions.length > 0) {
        <h3>Open Positions ({{ r.positions.length }})</h3>
        <div class="table-wrap">
          <table mat-table [dataSource]="r.positions">
            <ng-container matColumnDef="symbol">
              <th mat-header-cell *matHeaderCellDef>Symbol</th>
              <td mat-cell *matCellDef="let p">{{ p.symbolFull }}</td>
            </ng-container>
            <ng-container matColumnDef="side">
              <th mat-header-cell *matHeaderCellDef>Side</th>
              <td mat-cell *matCellDef="let p">
                <span [class]="p.isBuy ? 'side-buy' : 'side-sell'">{{ p.isBuy ? 'BUY' : 'SELL' }}</span>
              </td>
            </ng-container>
            <ng-container matColumnDef="amount">
              <th mat-header-cell *matHeaderCellDef>Amount</th>
              <td mat-cell *matCellDef="let p" class="mono">\${{ p.amount | number:'1.2-2' }}</td>
            </ng-container>
            <ng-container matColumnDef="leverage">
              <th mat-header-cell *matHeaderCellDef>Lev</th>
              <td mat-cell *matCellDef="let p" class="mono">x{{ p.leverage }}</td>
            </ng-container>
            <ng-container matColumnDef="openRate">
              <th mat-header-cell *matHeaderCellDef>Open</th>
              <td mat-cell *matCellDef="let p" class="mono">{{ p.openRate | number:'1.2-5' }}</td>
            </ng-container>
            <ng-container matColumnDef="pnl">
              <th mat-header-cell *matHeaderCellDef>P&amp;L</th>
              <td mat-cell *matCellDef="let p" class="mono"
                  [class.profit]="p.pnl > 0" [class.loss]="p.pnl < 0">
                {{ p.pnl >= 0 ? '+' : '' }}\${{ p.pnl | number:'1.2-2' }}
                ({{ p.pnlPct | number:'1.2-2' }}%)
              </td>
            </ng-container>
            <ng-container matColumnDef="sl">
              <th mat-header-cell *matHeaderCellDef>SL</th>
              <td mat-cell *matCellDef="let p">
                @if (p.hasSL) { <mat-icon class="ok">check_circle</mat-icon> }
                @else { <mat-icon class="warn">warning</mat-icon> }
              </td>
            </ng-container>
            <ng-container matColumnDef="maxLoss">
              <th mat-header-cell *matHeaderCellDef>Max Loss</th>
              <td mat-cell *matCellDef="let p" class="mono">\${{ p.maxLoss | number:'1.2-2' }}</td>
            </ng-container>
            <tr mat-header-row *matHeaderRowDef="positionCols"></tr>
            <tr mat-row *matRowDef="let row; columns: positionCols"></tr>
          </table>
        </div>
      }

      <!-- Pending orders -->
      @if (r.pendingOrders.length > 0) {
        <h3>Pending Orders ({{ r.pendingOrders.length }})</h3>
        <div class="table-wrap">
          <table mat-table [dataSource]="r.pendingOrders">
            <ng-container matColumnDef="symbol">
              <th mat-header-cell *matHeaderCellDef>Symbol</th>
              <td mat-cell *matCellDef="let o">{{ o.symbolFull || o.instrumentDisplayName || ('#' + o.instrumentID) }}</td>
            </ng-container>
            <ng-container matColumnDef="amount">
              <th mat-header-cell *matHeaderCellDef>Amount</th>
              <td mat-cell *matCellDef="let o" class="mono">\${{ o.amount | number:'1.2-2' }}</td>
            </ng-container>
            <ng-container matColumnDef="rate">
              <th mat-header-cell *matHeaderCellDef>Rate</th>
              <td mat-cell *matCellDef="let o" class="mono">{{ o.executionRate | number:'1.2-5' }}</td>
            </ng-container>
            <tr mat-header-row *matHeaderRowDef="orderCols"></tr>
            <tr mat-row *matRowDef="let row; columns: orderCols"></tr>
          </table>
        </div>
      }

      <!-- History -->
      @if (r.history && r.history.length > 0) {
        <h3>History ({{ r.history.length }})</h3>
        <div class="table-wrap">
          <table mat-table [dataSource]="r.history">
            <ng-container matColumnDef="symbol">
              <th mat-header-cell *matHeaderCellDef>Symbol</th>
              <td mat-cell *matCellDef="let t">{{ t.symbolFull || ('#' + t.instrumentId) }}</td>
            </ng-container>
            <ng-container matColumnDef="side">
              <th mat-header-cell *matHeaderCellDef>Side</th>
              <td mat-cell *matCellDef="let t">{{ t.isBuy ? 'BUY' : 'SELL' }}</td>
            </ng-container>
            <ng-container matColumnDef="amount">
              <th mat-header-cell *matHeaderCellDef>Amount</th>
              <td mat-cell *matCellDef="let t" class="mono">\${{ t.initialInvestment | number:'1.2-2' }}</td>
            </ng-container>
            <ng-container matColumnDef="profit">
              <th mat-header-cell *matHeaderCellDef>Profit</th>
              <td mat-cell *matCellDef="let t" class="mono"
                  [class.profit]="t.netProfit > 0" [class.loss]="t.netProfit < 0">
                {{ t.netProfit >= 0 ? '+' : '' }}\${{ t.netProfit | number:'1.2-2' }}
              </td>
            </ng-container>
            <tr mat-header-row *matHeaderRowDef="historyCols"></tr>
            <tr mat-row *matRowDef="let row; columns: historyCols"></tr>
          </table>
        </div>
      }
    }
  `,
  styles: `
    :host { display: block; }
    .page-header {
      display: flex; align-items: center; gap: 12px; margin-bottom: 20px;
      h1 { margin: 0; font-size: 22px; font-weight: 600; }
      .spacer { flex: 1; }
      .report-name { color: var(--ab-text-secondary); font-size: 14px; }
      .env-badge {
        font-size: 11px; padding: 2px 8px; border-radius: 8px; text-transform: uppercase;
        background: rgba(76, 175, 80, 0.18); color: var(--ab-profit, #4caf50);
        &.real { background: rgba(244, 67, 54, 0.18); color: var(--ab-loss, #ef5350); }
      }
    }
    .error-msg { display: flex; align-items: center; gap: 8px; color: var(--ab-loss); margin: 8px 0; }
    .meta-card { margin-bottom: 16px; }
    .meta-grid {
      display: grid; gap: 12px 24px;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      .label { display: block; font-size: 11px; color: var(--ab-text-secondary); text-transform: uppercase; letter-spacing: 0.5px; }
      .value { font-size: 14px; }
      .mono { font-family: var(--ab-font-mono); }
    }
    .summary-grid {
      display: grid; gap: 12px; margin-bottom: 24px;
      grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
    }
    .balance-card {
      padding: 14px 16px;
      border-radius: 12px;
      background: var(--ab-surface, rgba(255,255,255,0.04));
      border: 1px solid var(--ab-border, rgba(255,255,255,0.1));
      .card-label { font-size: 11px; color: var(--ab-text-secondary); text-transform: uppercase; letter-spacing: 0.5px; }
      .card-value { font-size: 18px; font-weight: 600; margin-top: 4px; font-family: var(--ab-font-mono); }
      .profit { color: var(--ab-profit, #4caf50); }
      .loss { color: var(--ab-loss, #ef5350); }
    }
    h3 { margin: 24px 0 8px; font-size: 16px; font-weight: 500; }
    .table-wrap { overflow-x: auto; border-radius: 8px; border: 1px solid var(--ab-border, rgba(255,255,255,0.1)); }
    table { width: 100%; }
    .mono { font-family: var(--ab-font-mono); }
    .profit { color: var(--ab-profit, #4caf50); }
    .loss { color: var(--ab-loss, #ef5350); }
    .side-buy { color: var(--ab-profit, #4caf50); font-weight: 600; }
    .side-sell { color: var(--ab-loss, #ef5350); font-weight: 600; }
    mat-icon.ok { color: var(--ab-profit, #4caf50); }
    mat-icon.warn { color: var(--ab-loss, #ef5350); }
  `,
})
export class AccountReportComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private api = inject(ApiService);

  protected loading = signal(true);
  protected error = signal<string | null>(null);
  protected report = signal<AccountReportDetail | null>(null);

  protected positionCols = ['symbol', 'side', 'amount', 'leverage', 'openRate', 'pnl', 'sl', 'maxLoss'];
  protected orderCols = ['symbol', 'amount', 'rate'];
  protected historyCols = ['symbol', 'side', 'amount', 'profit'];

  ngOnInit(): void {
    const platform = this.route.snapshot.paramMap.get('platform') ?? '';
    const id = this.route.snapshot.paramMap.get('id') ?? '';
    if (!platform || !id) {
      this.error.set('Invalid report path');
      this.loading.set(false);
      return;
    }
    this.api.getAccountReport(platform, id).subscribe({
      next: (r) => { this.report.set(r); this.loading.set(false); },
      error: (err) => {
        this.error.set(err?.error?.error || err?.message || 'Failed to load report');
        this.loading.set(false);
      },
    });
  }

  protected goBack(): void {
    this.router.navigate(['/logs']);
  }

  protected deleteReport(): void {
    const r = this.report();
    if (!r) return;
    if (!confirm('Delete this account report? This cannot be undone.')) return;
    this.api.deleteAccountReport(r.platform, r.id).subscribe({
      next: () => this.router.navigate(['/logs']),
      error: (err) => this.error.set(err?.error?.error || 'Delete failed'),
    });
  }

  protected formatDate(iso: string): string {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.toLocaleString();
  }
}

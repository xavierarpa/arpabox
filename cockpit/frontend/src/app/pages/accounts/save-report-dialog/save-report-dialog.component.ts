import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { FormsModule } from '@angular/forms';

export interface SaveReportDialogData {
  accountId: string;
  accountLabel: string;
  platform: 'etoro' | 'mt5';
}

export interface SaveReportDialogResult {
  name?: string;
  includeHistory: boolean;
  maxHistoryItems: number;
  /** MT5 only — days back to scan for closed deals. */
  historyDays?: number;
}

const DEFAULT_MAX_HISTORY = 100;
const DEFAULT_HISTORY_DAYS = 30;

@Component({
  selector: 'app-save-report-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatIconModule,
    MatSlideToggleModule,
    FormsModule,
  ],
  template: `
    <h2 mat-dialog-title>
      <mat-icon>save</mat-icon>
      Save Account Report
    </h2>
    <mat-dialog-content>
      <p class="subtitle">
        Snapshot for <strong>{{ data.accountLabel }}</strong>
        <span class="platform-badge">{{ data.platform }}</span>
      </p>

      <mat-form-field appearance="outline" class="full">
        <mat-label>Report name (optional)</mat-label>
        <input matInput [(ngModel)]="name" maxlength="120"
               placeholder="Leave empty to auto-generate" />
      </mat-form-field>

      <div class="toggle-row">
        <mat-slide-toggle [(ngModel)]="includeHistory">
          Include closed-trade history
        </mat-slide-toggle>
        <p class="help">
          Pulls recent closed trades (more data → slower).
        </p>
      </div>

      @if (includeHistory()) {
        <mat-form-field appearance="outline" class="half">
          <mat-label>Max history entries</mat-label>
          <input matInput type="number" min="1" max="10000" step="50"
                 [(ngModel)]="maxHistoryItems" />
          <mat-hint>1 – 10000</mat-hint>
        </mat-form-field>

        @if (data.platform === 'mt5') {
          <mat-form-field appearance="outline" class="half">
            <mat-label>Days back</mat-label>
            <input matInput type="number" min="1" max="1825" step="1"
                   [(ngModel)]="historyDays" />
            <mat-hint>How far back to scan deals</mat-hint>
          </mat-form-field>
        }
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button (click)="cancel()">Cancel</button>
      <button mat-flat-button color="primary" (click)="confirm()">
        <mat-icon>save</mat-icon>
        Generate Report
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    :host { display: block; }
    h2 { display: flex; align-items: center; gap: 8px; }
    .subtitle {
      margin: 0 0 16px;
      color: var(--ab-text-secondary);
      display: flex; align-items: center; gap: 8px;
    }
    .platform-badge {
      font-size: 11px; padding: 2px 8px; border-radius: 8px;
      text-transform: uppercase; background: rgba(33,150,243,0.18);
      color: var(--mat-sys-primary, #2196f3);
    }
    .full { width: 100%; }
    .half { width: calc(50% - 6px); }
    .half + .half { margin-left: 12px; }
    .toggle-row { margin: 8px 0 12px; }
    .help { margin: 4px 0 0; font-size: 12px; color: var(--ab-text-secondary); }
    mat-dialog-content { min-width: 380px; }
  `,
})
export class SaveReportDialogComponent {
  private readonly ref = inject(MatDialogRef<SaveReportDialogComponent, SaveReportDialogResult | null>);
  readonly data = inject<SaveReportDialogData>(MAT_DIALOG_DATA);

  readonly name = signal('');
  readonly includeHistory = signal(true);
  readonly maxHistoryItems = signal(DEFAULT_MAX_HISTORY);
  readonly historyDays = signal(DEFAULT_HISTORY_DAYS);

  cancel(): void {
    this.ref.close(null);
  }

  confirm(): void {
    const include = this.includeHistory();
    const max = Math.max(1, Math.min(10000, Number(this.maxHistoryItems()) || DEFAULT_MAX_HISTORY));
    const days = Math.max(1, Math.min(1825, Number(this.historyDays()) || DEFAULT_HISTORY_DAYS));
    const trimmedName = this.name().trim();
    const result: SaveReportDialogResult = {
      name: trimmedName || undefined,
      includeHistory: include,
      maxHistoryItems: max,
    };
    if (this.data.platform === 'mt5') {
      result.historyDays = days;
    }
    this.ref.close(result);
  }
}

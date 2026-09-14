import { ChangeDetectionStrategy, Component, inject, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ApiService, OperateSessionSummary } from '../../../core/api.service';

export interface EditRiskDialogData {
  session: OperateSessionSummary;
}

export interface EditRiskDialogResult {
  updated: boolean;
}

/**
 * Soft-edit the risk parameters of a running Operate session.
 *
 * Only `maxOpenPositions` and `maxDailyLossPct` are mutable while running
 * (per design §4.2). `maxRiskPctPerTrade` is shown read-only as a reminder.
 */
@Component({
  selector: 'app-edit-risk-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatButtonModule,
    MatDialogModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
  ],
  template: `
    <h2 mat-dialog-title>
      <mat-icon class="title-icon">tune</mat-icon>
      Edit risk
    </h2>
    <mat-dialog-content class="dialog-body">
      <p class="hint">
        Soft parameters take effect immediately. <code>Max risk per trade</code>
        is frozen for the lifetime of the session — stop and create a new one to
        change it.
      </p>

      <div class="risk-grid">
        <mat-form-field appearance="outline">
          <mat-label>Max risk per trade (%)</mat-label>
          <input matInput type="number" [value]="maxRiskPctPerTrade" disabled />
          <mat-icon matSuffix matTooltip="Frozen at session start">lock</mat-icon>
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Max open positions</mat-label>
          <input
            matInput
            type="number"
            min="1"
            max="20"
            [disabled]="submitting()"
            step="1"
            [ngModel]="maxOpenPositions()"
            (ngModelChange)="maxOpenPositions.set(+$event || 0)"
          />
        </mat-form-field>

        <mat-form-field appearance="outline">
          <mat-label>Max daily loss (%)</mat-label>
          <input
            matInput
            type="number"
            min="0.1"
            max="50"
            [disabled]="submitting()"
            step="0.1"
            [ngModel]="maxDailyLossPct()"
            (ngModelChange)="maxDailyLossPct.set(+$event || 0)"
          />
        </mat-form-field>
      </div>
      @if (!valid()) {
        <p class="error-row" role="alert">Positions must be a whole number from 1-20 and daily loss must be 0.1-50%.</p>
      }

      @if (submitError()) {
        <div class="error-row">
          <mat-icon>error_outline</mat-icon>
          {{ submitError() }}
        </div>
      }
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button mat-button (click)="cancel()" [disabled]="submitting()">Cancel</button>
      <button
        mat-flat-button
        color="primary"
        [disabled]="!dirty() || !valid() || submitting()"
        (click)="submit()"
      >
        @if (submitting()) {
          <mat-spinner diameter="18"></mat-spinner>
        } @else {
          <mat-icon>save</mat-icon>
        }
        Save
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; max-height: 100%; }
    .title-icon { vertical-align: middle; margin-right: 6px; }
    .dialog-body { min-width: 0; box-sizing: border-box; }
    mat-dialog-actions { flex-shrink: 0; }
    .hint { margin: 0 0 14px; font-size: 12px; color: var(--ab-text-muted); line-height: 1.5; }
    .hint code { font-family: var(--ab-font-mono, monospace); }
    .risk-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
    mat-form-field { min-width: 0; }
    @media (max-width: 600px) { .risk-grid { grid-template-columns: 1fr; gap: 0; } }
    .error-row {
      margin-top: 10px;
      display: flex; align-items: center; gap: 6px;
      color: var(--ab-loss);
      font-size: 12px;
    }
  `,
})
export class EditRiskDialogComponent {
  readonly data = inject<EditRiskDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(
    MatDialogRef<EditRiskDialogComponent, EditRiskDialogResult>,
  );
  private readonly api = inject(ApiService);

  private readonly initialRisk = this.data.session.risk ?? {
    maxRiskPctPerTrade: 1,
    maxOpenPositions: 3,
    maxDailyLossPct: 3,
  };

  readonly maxOpenPositions = signal(this.initialRisk.maxOpenPositions);
  readonly maxDailyLossPct = signal(this.initialRisk.maxDailyLossPct);
  readonly maxRiskPctPerTrade = this.initialRisk.maxRiskPctPerTrade;
  readonly submitting = signal(false);
  readonly submitError = signal<string>('');
  readonly valid = computed(() =>
    Number.isInteger(this.maxOpenPositions()) && this.maxOpenPositions() >= 1 && this.maxOpenPositions() <= 20 &&
    Number.isFinite(this.maxDailyLossPct()) && this.maxDailyLossPct() >= 0.1 && this.maxDailyLossPct() <= 50);

  readonly dirty = computed(
    () =>
      this.maxOpenPositions() !== this.initialRisk.maxOpenPositions ||
      this.maxDailyLossPct() !== this.initialRisk.maxDailyLossPct,
  );

  cancel(): void {
    this.dialogRef.close({ updated: false });
  }

  submit(): void {
    if (!this.dirty() || !this.valid() || this.submitting()) return;
    this.submitting.set(true);
    this.dialogRef.disableClose = true;
    this.submitError.set('');
    this.api
      .patchOperateSessionRisk(this.data.session.id, {
        maxOpenPositions: this.maxOpenPositions(),
        maxDailyLossPct: this.maxDailyLossPct(),
      })
      .subscribe({
        next: () => {
          this.submitting.set(false);
          this.dialogRef.close({ updated: true });
        },
        error: (err: unknown) => {
          this.submitting.set(false);
          this.dialogRef.disableClose = false;
          const msg =
            (err as { error?: { error?: string } })?.error?.error ??
            (err instanceof Error ? err.message : 'Failed to update risk');
          this.submitError.set(msg);
        },
      });
  }
}

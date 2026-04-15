import { Component, ChangeDetectionStrategy, inject, signal, computed } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogRef, MatDialogModule } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../../core/api.service';
import { PlatformDef, AccountConfig, AccountTestResult } from '../models/account.models';

export interface AccountDialogData {
  platform: PlatformDef;
  config: AccountConfig;
}

@Component({
  selector: 'app-account-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatIconModule,
    MatProgressSpinnerModule,
    FormsModule,
  ],
  template: `
    <h2 mat-dialog-title>{{ data.platform.name }}</h2>

    <mat-dialog-content>
      <div class="form-row">
        <mat-slide-toggle [(ngModel)]="enabled" color="primary">
          Enabled
        </mat-slide-toggle>
      </div>

      <mat-form-field appearance="outline" class="full-width">
        <mat-label>Label</mat-label>
        <input matInput [(ngModel)]="label" placeholder="e.g. My Demo Account" />
      </mat-form-field>

      <mat-form-field appearance="outline" class="full-width">
        <mat-label>Environment</mat-label>
        <mat-select [(ngModel)]="environment">
          @for (env of data.platform.environments; track env) {
            <mat-option [value]="env">{{ env }}</mat-option>
          }
        </mat-select>
      </mat-form-field>

      @for (field of data.platform.fields; track field.key) {
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>{{ field.label }}</mat-label>
          <input
            matInput
            [type]="field.type === 'password' && !passwordVisible()[field.key] ? 'password' : field.type === 'password' ? 'text' : field.type"
            [placeholder]="field.placeholder ?? ''"
            [(ngModel)]="credentials[field.key]"
          />
          @if (field.type === 'password') {
            <button
              mat-icon-button
              matSuffix
              type="button"
              (click)="togglePasswordVisibility(field.key)"
            >
              <mat-icon>{{ passwordVisible()[field.key] ? 'visibility_off' : 'visibility' }}</mat-icon>
            </button>
          }
        </mat-form-field>
      }

      @if (testResult()) {
        <div class="test-result" [class.ok]="testResult()!.ok" [class.error]="!testResult()!.ok">
          <mat-icon>{{ testResult()!.ok ? 'check_circle' : 'error' }}</mat-icon>
          <span>{{ testResult()!.detail }}</span>
        </div>
      }
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button mat-button (click)="onDelete()" color="warn" class="delete-btn">
        <mat-icon>delete</mat-icon> Remove
      </button>
      <span class="spacer"></span>
      @if (testing()) {
        <button mat-stroked-button disabled>
          <mat-spinner diameter="18"></mat-spinner>
        </button>
      } @else {
        <button mat-stroked-button (click)="onTest()">
          <mat-icon>wifi_tethering</mat-icon>
          Test
        </button>
      }
      <button mat-button mat-dialog-close>Cancel</button>
      <button mat-flat-button color="primary" (click)="onSave()" [disabled]="!canSave()">
        Save
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    :host { display: block; min-width: 420px; }
    mat-dialog-content { display: flex; flex-direction: column; gap: 8px; padding-top: 8px; }
    .form-row { margin-bottom: 8px; }
    .full-width { width: 100%; }
    .test-result {
      display: flex; align-items: center; gap: 8px;
      padding: 8px 12px; border-radius: 8px; font-size: 13px;
    }
    .test-result.ok { background: rgba(76, 175, 80, 0.15); color: #4caf50; }
    .test-result.error { background: rgba(244, 67, 54, 0.15); color: #f44336; }
    .spacer { flex: 1; }
    .delete-btn { margin-right: auto; }
    mat-dialog-actions { gap: 8px; }
    mat-spinner { display: inline-block; }
  `,
})
export class AccountDialogComponent {
  readonly data = inject<AccountDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<AccountDialogComponent>);
  private readonly api = inject(ApiService);

  enabled = this.data.config.enabled;
  label = this.data.config.label;
  environment = this.data.config.environment || this.data.platform.environments[0];
  credentials: Record<string, string> = { ...this.data.config.credentials };

  testing = signal(false);
  testResult = signal<AccountTestResult | null>(null);
  passwordVisible = signal<Record<string, boolean>>({});

  canSave = computed(() => {
    if (!this.enabled) return true; // can save disabled state
    return this.data.platform.fields
      .filter(f => f.required)
      .every(f => !!this.credentials[f.key]?.trim());
  });

  togglePasswordVisibility(key: string): void {
    this.passwordVisible.update(v => ({ ...v, [key]: !v[key] }));
  }

  onSave(): void {
    this.dialogRef.close({
      action: 'save' as const,
      config: {
        enabled: this.enabled,
        label: this.label,
        environment: this.environment,
        credentials: this.credentials,
      },
    });
  }

  onDelete(): void {
    this.dialogRef.close({ action: 'delete' as const });
  }

  onTest(): void {
    this.testing.set(true);
    this.testResult.set(null);

    // Save first, then test
    this.api
      .saveAccount(this.data.platform.id, {
        enabled: this.enabled,
        label: this.label,
        environment: this.environment,
        credentials: this.credentials,
      })
      .subscribe({
        next: () => {
          this.api.testAccount(this.data.platform.id).subscribe({
            next: result => {
              this.testResult.set(result);
              this.testing.set(false);
            },
            error: () => {
              this.testResult.set({ ok: false, detail: 'Test request failed' });
              this.testing.set(false);
            },
          });
        },
        error: () => {
          this.testResult.set({ ok: false, detail: 'Failed to save before testing' });
          this.testing.set(false);
        },
      });
  }
}

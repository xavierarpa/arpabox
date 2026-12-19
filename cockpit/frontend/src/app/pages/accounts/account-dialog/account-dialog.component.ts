import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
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
import {
  AccountEntry,
  AccountTestResult,
  PlatformDef,
  PLATFORM_DEFS,
  getPlatformDef,
} from '../models/account.models';

export type AccountDialogData =
  | { mode: 'create' }
  | { mode: 'edit'; account: AccountEntry };

const REDACTED_MASK = '••••••••';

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
    <h2 mat-dialog-title>{{ isCreate ? 'New Account' : 'Edit Account' }}</h2>

    <mat-dialog-content>
      @if (isCreate) {
        <mat-form-field appearance="outline" class="full-width">
          <mat-label>Platform</mat-label>
          <mat-select [(ngModel)]="selectedPlatformId">
            @for (p of platformDefs; track p.id) {
              <mat-option [value]="p.id">{{ p.name }}</mat-option>
            }
          </mat-select>
        </mat-form-field>
      } @else {
        <div class="platform-badge" [style.--dlg-accent]="currentAccent()">
          <mat-icon>{{ currentIcon() }}</mat-icon>
          <span>{{ currentPlatformName() }}</span>
        </div>
      }

      <mat-form-field appearance="outline" class="full-width">
        <mat-label>Label</mat-label>
        <input matInput [(ngModel)]="label" placeholder="e.g. Demo eToro" />
      </mat-form-field>

      @if (currentPlatform()) {
        @if (currentPlatform()!.environments.length) {
          <mat-form-field appearance="outline" class="full-width">
            <mat-label>Environment</mat-label>
            <mat-select [(ngModel)]="environment">
              @for (env of currentPlatform()!.environments; track env) {
                <mat-option [value]="env">{{ env }}</mat-option>
              }
            </mat-select>
          </mat-form-field>
        }

        <div class="form-row">
          <mat-slide-toggle [(ngModel)]="enabled" color="primary">
            Enabled
          </mat-slide-toggle>
        </div>

        @if (selectedPlatformId === 'mt5') {
          <div class="form-row">
            <mat-slide-toggle [(ngModel)]="externalEaActive" color="warn">
              External EA active (block Operate)
            </mat-slide-toggle>
          </div>
        }

        <div class="credentials-section">
          <span class="section-label">Credentials</span>
          @if (loadingCredentials()) {
            <div class="credentials-loading">
              <mat-spinner diameter="18"></mat-spinner>
              <span>Loading stored credentials…</span>
            </div>
          }
          @for (field of currentPlatform()!.fields; track field.key) {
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
                  [disabled]="loadingCredentials()"
                  (click)="togglePasswordVisibility(field.key)"
                >
                  <mat-icon>{{ passwordVisible()[field.key] ? 'visibility_off' : 'visibility' }}</mat-icon>
                </button>
              }
            </mat-form-field>
          }
          @if (selectedPlatformId === 'mt5') {
            <div class="field-note">
              MT5 password is only needed for automatic terminal provisioning. Bridge EA Port and Bridge Auth Token are optional when you connect to an externally configured EA; managed terminals fill them automatically.
            </div>
          }
        </div>
      }

      @if (errorMsg()) {
        <div class="test-result error">
          <mat-icon>error</mat-icon>
          <span>{{ errorMsg() }}</span>
        </div>
      }

      @if (testResult()) {
        <div class="test-result" [class.ok]="testResult()!.ok" [class.error]="!testResult()!.ok">
          <mat-icon>{{ testResult()!.ok ? 'check_circle' : 'error' }}</mat-icon>
          <span>{{ testResult()!.detail }}</span>
        </div>
      }
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      @if (!isCreate) {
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
      }
      <span class="spacer"></span>
      <button mat-button mat-dialog-close>Cancel</button>
      @if (saving()) {
        <button mat-flat-button color="primary" disabled>
          <mat-spinner diameter="18"></mat-spinner>
        </button>
      } @else {
        <button mat-flat-button color="primary" (click)="onSave()" [disabled]="!canSave()">
          {{ isCreate ? 'Create' : 'Save' }}
        </button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    :host {
      display: block;
      width: 100%;
      min-width: 0;
      max-width: 100%;
      box-sizing: border-box;
    }

    mat-dialog-content {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-top: 12px;
      overflow-x: hidden;
    }
    .full-width { width: 100%; }

    .platform-badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 14px;
      border-radius: 8px;
      background: color-mix(in srgb, var(--dlg-accent, var(--ab-accent)) 12%, transparent);
      font-size: 13px;
      font-weight: 500;
      margin-bottom: 4px;
      align-self: flex-start;
    }
    .platform-badge mat-icon {
      font-size: 18px;
      width: 18px;
      height: 18px;
      color: var(--dlg-accent, var(--ab-accent));
    }

    .form-row { margin-bottom: 4px; }

    .credentials-section {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-top: 4px;
    }
    .section-label {
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      color: var(--ab-text-muted);
    }

    .field-note {
      font-size: 12px;
      line-height: 1.45;
      color: var(--ab-text-muted);
    }

    .credentials-loading {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 12px;
      color: var(--ab-text-muted);
    }

    .test-result {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 14px;
      border-radius: 8px;
      font-size: 13px;
    }
    .test-result.ok { background: rgba(76, 175, 80, 0.12); color: #4caf50; }
    .test-result.error { background: rgba(244, 67, 54, 0.12); color: #f44336; }

    .spacer { flex: 1; }
    mat-dialog-actions { gap: 8px; }
    mat-spinner { display: inline-block; }
  `,
})
export class AccountDialogComponent implements OnInit {
  readonly data = inject<AccountDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<AccountDialogComponent>);
  private readonly api = inject(ApiService);

  readonly isCreate = this.data.mode === 'create';
  readonly platformDefs = PLATFORM_DEFS;

  // Form state
  selectedPlatformId = this.isCreate ? PLATFORM_DEFS[0].id : (this.data as { account: AccountEntry }).account.platform;
  label = this.isCreate ? '' : (this.data as { account: AccountEntry }).account.label;
  environment = this.isCreate ? '' : (this.data as { account: AccountEntry }).account.environment;
  enabled = this.isCreate ? true : (this.data as { account: AccountEntry }).account.enabled;
  externalEaActive = this.isCreate ? false : !!(this.data as { account: AccountEntry }).account.externalEaActive;
  credentials: Record<string, string> = this.isCreate ? {} : { ...(this.data as { account: AccountEntry }).account.credentials };

  testing = signal(false);
  saving = signal(false);
  loadingCredentials = signal(false);
  testResult = signal<AccountTestResult | null>(null);
  errorMsg = signal('');
  passwordVisible = signal<Record<string, boolean>>({});

  ngOnInit(): void {
    if (!this.isCreate && this.hasRedactedCredentials()) {
      this.loadRawCredentials();
    }
  }

  currentPlatform(): PlatformDef | undefined {
    return getPlatformDef(this.selectedPlatformId);
  }

  currentIcon(): string {
    return this.currentPlatform()?.icon ?? 'help_outline';
  }

  currentPlatformName(): string {
    return this.currentPlatform()?.name ?? '';
  }

  currentAccent(): string {
    return this.currentPlatform()?.accent ?? 'var(--ab-accent)';
  }

  canSave(): boolean {
    if (!this.selectedPlatformId) return false;
    if (!this.label?.trim()) return false;
    const plat = this.currentPlatform();
    if (!plat) return false;
    return plat.fields
      .filter(f => f.required)
      .every(f => !!this.credentials[f.key]?.trim());
  }

  togglePasswordVisibility(key: string): void {
    this.passwordVisible.update(v => ({ ...v, [key]: !v[key] }));
  }

  private hasRedactedCredentials(): boolean {
    return Object.values(this.credentials).some(value => value === REDACTED_MASK);
  }

  private loadRawCredentials(): void {
    if (this.loadingCredentials()) return;

    const acc = (this.data as { account: AccountEntry }).account;
    this.loadingCredentials.set(true);
    this.api.getAccount(acc.id).subscribe({
      next: fullAccount => {
        this.selectedPlatformId = fullAccount.platform;
        this.label = fullAccount.label;
        this.environment = fullAccount.environment;
        this.enabled = fullAccount.enabled;
        this.externalEaActive = !!fullAccount.externalEaActive;
        this.credentials = { ...fullAccount.credentials };
        this.loadingCredentials.set(false);
      },
      error: (err) => {
        this.errorMsg.set(err?.error?.error || err?.message || 'Failed to load stored credentials');
        this.loadingCredentials.set(false);
      },
    });
  }

  onSave(): void {
    this.saving.set(true);
    this.errorMsg.set('');
    if (this.isCreate) {
      this.api.createAccount({
        platform: this.selectedPlatformId,
        label: this.label,
        environment: this.environment,
        enabled: this.enabled,
        externalEaActive: this.selectedPlatformId === 'mt5' ? this.externalEaActive : undefined,
        credentials: this.credentials,
      }).subscribe({
        next: () => this.dialogRef.close(true),
        error: (err) => {
          this.errorMsg.set(err?.error?.error || err?.message || 'Failed to create account');
          this.saving.set(false);
        },
      });
    } else {
      const acc = (this.data as { account: AccountEntry }).account;
      this.api.saveAccount(acc.id, {
        label: this.label,
        environment: this.environment,
        enabled: this.enabled,
        externalEaActive: this.selectedPlatformId === 'mt5' ? this.externalEaActive : undefined,
        credentials: this.credentials,
      }).subscribe({
        next: () => this.dialogRef.close(true),
        error: (err) => {
          this.errorMsg.set(err?.error?.error || err?.message || 'Failed to save account');
          this.saving.set(false);
        },
      });
    }
  }

  onTest(): void {
    if (this.isCreate) return;
    const acc = (this.data as { account: AccountEntry }).account;
    this.testing.set(true);
    this.testResult.set(null);
    this.api.testAccount(acc.id).subscribe({
      next: result => {
        this.testResult.set(result);
        this.testing.set(false);
      },
      error: () => {
        this.testResult.set({ ok: false, detail: 'Test request failed' });
        this.testing.set(false);
      },
    });
  }
}

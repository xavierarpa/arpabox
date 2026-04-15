import { Component, ChangeDetectionStrategy, inject, signal, computed } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatChipsModule } from '@angular/material/chips';
import { MatDialog } from '@angular/material/dialog';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { ApiService } from '../../core/api.service';
import { AccountConfig, PLATFORM_DEFS, PlatformDef } from './models/account.models';
import { AccountDialogComponent, AccountDialogData } from './account-dialog/account-dialog.component';

interface PlatformView {
  def: PlatformDef;
  config: AccountConfig;
}

@Component({
  selector: 'app-accounts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatCardModule,
    MatIconModule,
    MatButtonModule,
    MatChipsModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
  ],
  template: `
    <h1>Accounts</h1>

    @if (loading()) {
      <div class="loading-state">
        <mat-spinner diameter="40"></mat-spinner>
      </div>
    } @else {
      <div class="account-grid">
        @for (pv of platforms(); track pv.def.id) {
          <mat-card
            [class.configured]="pv.config.enabled"
            (click)="openDialog(pv)"
            class="account-card"
          >
            <mat-card-header>
              <mat-icon mat-card-avatar>{{ pv.def.icon }}</mat-icon>
              <mat-card-title>{{ pv.def.name }}</mat-card-title>
              <mat-card-subtitle>
                @if (pv.config.enabled) {
                  <span class="status-dot connected"></span>
                  {{ pv.config.label || 'Connected' }}
                } @else {
                  <span class="status-dot disconnected"></span>
                  Not configured
                }
              </mat-card-subtitle>
            </mat-card-header>

            <mat-card-content>
              @if (pv.config.enabled) {
                <div class="config-details">
                  <mat-chip-set>
                    <mat-chip [highlighted]="pv.config.environment === 'real'">
                      {{ pv.config.environment }}
                    </mat-chip>
                  </mat-chip-set>
                  <span class="cred-count">
                    {{ credentialCount(pv.config) }} credentials set
                  </span>
                </div>
              } @else {
                <p class="hint">Click to configure</p>
              }
            </mat-card-content>

            <mat-card-actions>
              <button
                mat-stroked-button
                (click)="openDialog(pv); $event.stopPropagation()"
              >
                <mat-icon>{{ pv.config.enabled ? 'edit' : 'add' }}</mat-icon>
                {{ pv.config.enabled ? 'Edit' : 'Connect' }}
              </button>
            </mat-card-actions>
          </mat-card>
        }
      </div>
    }
  `,
  styles: `
    :host { display: block; }
    h1 { margin: 0 0 24px; font-size: 24px; font-weight: 600; }

    .loading-state {
      display: flex; justify-content: center; padding: 64px 0;
    }

    .account-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
      gap: 20px;
    }

    .account-card {
      cursor: pointer;
      transition: border-color 0.2s, box-shadow 0.2s;
      border: 1px solid transparent;
    }
    .account-card:hover {
      border-color: var(--ab-accent, #64b5f6);
      box-shadow: 0 2px 12px rgba(100, 181, 246, 0.15);
    }
    .account-card.configured {
      border-color: rgba(76, 175, 80, 0.4);
    }

    mat-icon[mat-card-avatar] {
      font-size: 32px; width: 32px; height: 32px;
      color: var(--ab-accent, #64b5f6);
    }

    .status-dot {
      display: inline-block;
      width: 8px; height: 8px;
      border-radius: 50%;
      margin-right: 6px;
      vertical-align: middle;
    }
    .status-dot.connected { background: #4caf50; }
    .status-dot.disconnected { background: #757575; }

    .config-details {
      display: flex; align-items: center; gap: 12px;
      margin-top: 8px;
    }
    .cred-count {
      font-size: 12px; color: rgba(255, 255, 255, 0.5);
    }

    .hint {
      color: rgba(255, 255, 255, 0.4);
      font-size: 13px;
      margin: 8px 0 0;
    }

    mat-card-actions {
      padding: 8px 16px;
    }
  `,
})
export class AccountsComponent {
  private readonly api = inject(ApiService);
  private readonly dialog = inject(MatDialog);

  loading = signal(true);
  accountConfigs = signal<Record<string, AccountConfig>>({});

  platforms = computed<PlatformView[]>(() => {
    const configs = this.accountConfigs();
    return PLATFORM_DEFS.map(def => ({
      def,
      config: configs[def.id] ?? { enabled: false, label: '', environment: 'demo', credentials: {} },
    }));
  });

  constructor() {
    this.loadAccounts();
  }

  credentialCount(config: AccountConfig): number {
    return Object.values(config.credentials).filter(v => !!v).length;
  }

  openDialog(pv: PlatformView): void {
    const dialogData: AccountDialogData = {
      platform: pv.def,
      config: { ...pv.config, credentials: { ...pv.config.credentials } },
    };

    const ref = this.dialog.open(AccountDialogComponent, {
      data: dialogData,
      width: '480px',
      disableClose: false,
    });

    ref.afterClosed().subscribe(result => {
      if (!result) return;

      if (result.action === 'save') {
        this.api.saveAccount(pv.def.id, result.config).subscribe({
          next: () => this.loadAccounts(),
        });
      } else if (result.action === 'delete') {
        this.api.deleteAccount(pv.def.id).subscribe({
          next: () => this.loadAccounts(),
        });
      }
    });
  }

  private loadAccounts(): void {
    this.loading.set(true);
    this.api.getAccounts().subscribe({
      next: data => {
        this.accountConfigs.set(data);
        this.loading.set(false);
      },
      error: () => {
        this.accountConfigs.set({});
        this.loading.set(false);
      },
    });
  }
}

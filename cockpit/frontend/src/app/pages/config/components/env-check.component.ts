import {
  Component,
  ChangeDetectionStrategy,
  inject,
  signal,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { ApiService, EnvCheckItem } from '../../../core/api.service';

@Component({
  selector: 'app-env-check',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, MatButtonModule, MatProgressSpinnerModule],
  template: `
    <section class="env-section">
      <div class="env-header">
        <h3><mat-icon>verified</mat-icon> Environment Check</h3>
        <button mat-stroked-button (click)="runCheck()" [disabled]="loading()">
          @if (loading()) {
            <mat-spinner diameter="18"></mat-spinner>
          } @else {
            <mat-icon>refresh</mat-icon>
          }
          Verify
        </button>
      </div>

      @if (checked()) {
        <div class="env-grid">
          <div class="env-row">
            <span class="env-icon" [class]="'status-' + nodeEnv().status">
              {{ statusIcon(nodeEnv().status) }}
            </span>
            <span class="env-name">{{ nodeEnv().name }}</span>
            <span class="env-detail mono">{{ nodeEnv().detail }}</span>
          </div>

          @for (account of accounts(); track account.name) {
            <div class="env-row">
              <span class="env-icon" [class]="'status-' + account.status">
                {{ statusIcon(account.status) }}
              </span>
              <span class="env-name">{{ account.name }}</span>
              <span class="env-detail mono">{{ account.detail }}</span>
            </div>
          }
        </div>
      } @else {
        <p class="hint">Click "Verify" to check Node.js, configured accounts, and MT5 terminal path.</p>
      }
    </section>
  `,
  styles: `
    :host { display: block; }

    .env-section {
      padding: 16px 20px;
      background: var(--ab-surface);
      border: 1px solid var(--ab-border);
      border-radius: var(--ab-radius);
    }

    .env-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 16px;

      h3 {
        display: flex;
        align-items: center;
        gap: 8px;
        margin: 0;
        font-size: 16px;
        font-weight: 600;

        mat-icon {
          font-size: 20px;
          width: 20px;
          height: 20px;
          color: var(--ab-accent);
        }
      }

      button {
        display: flex;
        align-items: center;
        gap: 6px;
      }
    }

    .env-grid {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .env-row {
      display: grid;
      grid-template-columns: 24px 180px 1fr;
      align-items: center;
      gap: 8px;
      padding: 4px 0;
    }

    .env-icon {
      text-align: center;
      font-size: 14px;
    }

    .status-ok { color: var(--ab-profit); }
    .status-warn { color: var(--ab-warning); }
    .status-error { color: var(--ab-loss); }

    .env-name {
      font-size: 13px;
      color: var(--ab-text);
    }

    .env-detail {
      font-size: 12px;
      color: var(--ab-text-secondary);
    }

    .hint {
      color: var(--ab-text-muted);
      font-size: 13px;
    }
  `,
})
export class EnvCheckComponent {
  private api = inject(ApiService);

  protected loading = signal(false);
  protected checked = signal(false);
  protected nodeEnv = signal<EnvCheckItem>({ name: '', status: 'ok', detail: '' });
  protected accounts = signal<EnvCheckItem[]>([]);

  statusIcon(status: string): string {
    switch (status) {
      case 'ok': return '✓';
      case 'warn': return '○';
      case 'error': return '✗';
      default: return '?';
    }
  }

  runCheck(): void {
    this.loading.set(true);
    this.api.getEnvCheck().subscribe({
      next: result => {
        this.nodeEnv.set(result.node);
        this.accounts.set(result.accounts);
        this.checked.set(true);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      },
    });
  }
}

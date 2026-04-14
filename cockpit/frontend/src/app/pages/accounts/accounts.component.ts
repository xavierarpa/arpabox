import { Component, ChangeDetectionStrategy } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-accounts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, MatIconModule],
  template: `
    <h1>Accounts</h1>

    <div class="account-grid">
      @for (acc of accounts; track acc.name) {
        <mat-card>
          <mat-card-header>
            <mat-icon mat-card-avatar>{{ acc.icon }}</mat-icon>
            <mat-card-title>{{ acc.name }}</mat-card-title>
            <mat-card-subtitle>{{ acc.status }}</mat-card-subtitle>
          </mat-card-header>
        </mat-card>
      }
    </div>
  `,
  styles: `
    :host { display: block; }
    h1 { margin: 0 0 24px; font-size: 24px; font-weight: 600; }
    .account-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      gap: 16px;
    }
    mat-icon[mat-card-avatar] {
      font-size: 32px; width: 32px; height: 32px;
      color: var(--ab-accent);
    }
  `,
})
export class AccountsComponent {
  readonly accounts = [
    { name: 'eToro', icon: 'account_balance', status: 'Not configured' },
    { name: 'MetaTrader 5', icon: 'show_chart', status: 'Not configured' },
    { name: 'TradingView', icon: 'monitoring', status: 'Not configured' },
  ];
}

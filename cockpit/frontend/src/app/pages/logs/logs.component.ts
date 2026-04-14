import { Component, ChangeDetectionStrategy } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-logs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, MatIconModule],
  template: `
    <h1>Logs</h1>

    <mat-card>
      <mat-card-header>
        <mat-card-title>Backtest Runs</mat-card-title>
      </mat-card-header>
      <mat-card-content>
        <p class="placeholder">
          <mat-icon>folder_open</mat-icon>
          Log browser will be built here.
          <br />
          Platform filter, run list, summary viewer, and trade report table.
        </p>
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    :host { display: block; }
    h1 { margin: 0 0 24px; font-size: 24px; font-weight: 600; }
    .placeholder {
      color: var(--ab-text-secondary);
      display: flex; flex-direction: column; align-items: center;
      gap: 12px; padding: 32px; text-align: center;
      mat-icon { font-size: 48px; width: 48px; height: 48px; color: var(--ab-inactive); }
    }
  `,
})
export class LogsComponent {}

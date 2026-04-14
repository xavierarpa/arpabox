import { Component, ChangeDetectionStrategy } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-backtest',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, MatIconModule, MatButtonModule],
  template: `
    <h1>Backtest</h1>

    <mat-card>
      <mat-card-header>
        <mat-card-title>Backtest Configuration</mat-card-title>
      </mat-card-header>
      <mat-card-content>
        <p class="placeholder">
          <mat-icon>science</mat-icon>
          Backtest configuration form will be built here.
          <br />
          Source, symbols, timeframe, range, trading parameters — all pre-filled from arpabox.toml.
        </p>
      </mat-card-content>
      <mat-card-actions>
        <button mat-flat-button disabled>
          <mat-icon>play_arrow</mat-icon>
          Run Backtest
        </button>
      </mat-card-actions>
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
export class BacktestComponent {}

import { Component, ChangeDetectionStrategy } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';

@Component({
  selector: 'app-operate',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, MatIconModule],
  template: `
    <h1>Operate</h1>
    <mat-card class="coming-soon">
      <mat-card-content>
        <mat-icon class="lock-icon">lock</mat-icon>
        <h2>Coming Soon</h2>
        <p>Live/demo trading will be available in v2.</p>
        <ul>
          <li>Bot demo (paper trading)</li>
          <li>Bot real (live execution)</li>
          <li>Agent analyze (market scanning)</li>
          <li>Agent operate (full autonomous trading)</li>
        </ul>
        <p class="hint">For now, use the CLI wizard: <code>arpabox → Operate</code></p>
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    :host { display: block; }
    h1 { margin: 0 0 24px; font-size: 24px; font-weight: 600; }
    .coming-soon {
      max-width: 480px;
      text-align: center;
      padding: 48px 32px;
      mat-card-content { display: flex; flex-direction: column; align-items: center; }
    }
    .lock-icon { font-size: 48px; width: 48px; height: 48px; color: var(--ab-inactive); margin-bottom: 16px; }
    h2 { margin: 0 0 12px; color: var(--ab-text-secondary); }
    p { color: var(--ab-text-secondary); margin: 0 0 12px; }
    ul { text-align: left; color: var(--ab-text-secondary); margin: 0 0 16px; }
    .hint {
      font-size: 12px;
      code {
        font-family: var(--ab-font-mono);
        background: var(--ab-surface-hover);
        padding: 2px 6px;
        border-radius: 3px;
      }
    }
  `,
})
export class OperateComponent {}

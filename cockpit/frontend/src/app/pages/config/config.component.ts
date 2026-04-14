import { Component, ChangeDetectionStrategy } from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-config',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule, MatIconModule, MatButtonModule],
  template: `
    <h1>Configuration</h1>

    <mat-card>
      <mat-card-header>
        <mat-card-title>arpabox.toml</mat-card-title>
        <mat-card-subtitle>Edit the global ArpaBox configuration</mat-card-subtitle>
      </mat-card-header>
      <mat-card-content>
        <p class="placeholder">
          <mat-icon>settings</mat-icon>
          Configuration editor will be built here.
          <br />
          Form mode and raw TOML editor with validation.
        </p>
      </mat-card-content>
      <mat-card-actions>
        <button mat-flat-button disabled>
          <mat-icon>save</mat-icon>
          Save
        </button>
        <button mat-stroked-button disabled>
          <mat-icon>code</mat-icon>
          Raw TOML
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
export class ConfigComponent {}

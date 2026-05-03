import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatRadioModule } from '@angular/material/radio';
import { MatChipsModule, MatChipInputEvent } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { FormsModule } from '@angular/forms';
import {
  ApiService,
  CreateOperateSessionRequest,
  OperateMode,
  OperateSessionSummary,
} from '../../../core/api.service';
import { PineFileInfo } from '../../pines/models/pine.models';

/**
 * Phase 2 slice A — wizard for creating an autonomous session.
 *
 * Only the `paper` mode is selectable in this build. The dialog gathers the
 * minimal config the engine will need (account, strategy, instruments, risk),
 * POSTs it to /api/operate/sessions and returns the created summary. No engine
 * is wired yet; the session lands in `starting` status until the user stops it.
 */

export interface NewSessionDialogData {
  /** Pre-selected account from the eligible-accounts list. */
  presetAccountId: string;
  presetAccountLabel: string;
  presetPlatform: 'etoro' | 'mt5';
  presetEnvironment: string;
}

export interface NewSessionDialogResult {
  created: boolean;
  session?: OperateSessionSummary;
}

@Component({
  selector: 'app-new-session-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatRadioModule,
    MatChipsModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    FormsModule,
  ],
  template: `
    <h2 mat-dialog-title>
      <mat-icon class="title-icon">play_circle</mat-icon>
      New autonomous session
    </h2>

    <mat-dialog-content class="dialog-body">
      <p class="hint">
        Configure a paper-trading session on
        <strong>{{ data.presetAccountLabel }}</strong> ({{ platformLabel }} ·
        {{ data.presetEnvironment }}).
      </p>

      <!-- Mode -->
      <section class="block">
        <h3>Mode</h3>
        <mat-radio-group [value]="mode()" (change)="mode.set($any($event.value))" class="mode-group">
          <mat-radio-button value="paper">
            <strong>Paper</strong>
            <span class="mode-desc">Live data, simulated orders. Safe to try anywhere.</span>
          </mat-radio-button>
          <mat-radio-button value="demo" [disabled]="true" matTooltip="Demo trading ships in Phase 3">
            <strong>Demo</strong>
            <span class="mode-desc">Live data, demo broker orders.</span>
          </mat-radio-button>
          <mat-radio-button value="real" [disabled]="true" matTooltip="Real-money trading ships in Phase 4">
            <strong>Real</strong>
            <span class="mode-desc">Live data, REAL MONEY.</span>
          </mat-radio-button>
        </mat-radio-group>
      </section>

      <!-- Strategy -->
      <section class="block">
        <h3>Strategy</h3>
        @if (pinesLoading()) {
          <div class="loading-row"><mat-spinner diameter="20"></mat-spinner><span>Loading strategies…</span></div>
        } @else if (pineError()) {
          <div class="error-row">
            <mat-icon>error_outline</mat-icon>
            {{ pineError() }}
          </div>
        } @else {
          <mat-form-field appearance="outline" class="full">
            <mat-label>Strategy file</mat-label>
            <mat-select [value]="strategyFile()" (selectionChange)="strategyFile.set($event.value)">
              @for (p of strategyPines(); track p.path) {
                <mat-option [value]="p.path">
                  {{ p.name }} <span class="muted">— {{ p.path }}</span>
                </mat-option>
              }
            </mat-select>
            <mat-hint>Only .pine files of kind <code>strategy</code> are listed.</mat-hint>
          </mat-form-field>
        }
      </section>

      <!-- Instruments -->
      <section class="block">
        <h3>Instruments</h3>
        <mat-form-field appearance="outline" class="full">
          <mat-label>Symbols</mat-label>
          <mat-chip-grid #grid>
            @for (s of instruments(); track s) {
              <mat-chip-row (removed)="removeInstrument(s)">
                {{ s }}
                <button matChipRemove><mat-icon>cancel</mat-icon></button>
              </mat-chip-row>
            }
            <input
              placeholder="Type a symbol and press Enter"
              [matChipInputFor]="grid"
              [matChipInputAddOnBlur]="true"
              (matChipInputTokenEnd)="addInstrument($event)"
            />
          </mat-chip-grid>
          <mat-hint>e.g. XAUUSD, EURUSD. Symbols must exist on this account's broker list.</mat-hint>
        </mat-form-field>
      </section>

      <!-- Risk -->
      <section class="block">
        <h3>Risk</h3>
        <div class="risk-grid">
          <mat-form-field appearance="outline">
            <mat-label>Max risk per trade (%)</mat-label>
            <input matInput type="number" min="0.01" max="10" step="0.1"
                   [ngModel]="risk().maxRiskPctPerTrade"
                   (ngModelChange)="patchRisk({ maxRiskPctPerTrade: +$event })" />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Max open positions</mat-label>
            <input matInput type="number" min="1" max="20" step="1"
                   [ngModel]="risk().maxOpenPositions"
                   (ngModelChange)="patchRisk({ maxOpenPositions: +$event })" />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Max daily loss (%)</mat-label>
            <input matInput type="number" min="0.1" max="50" step="0.1"
                   [ngModel]="risk().maxDailyLossPct"
                   (ngModelChange)="patchRisk({ maxDailyLossPct: +$event })" />
          </mat-form-field>
        </div>
      </section>

      @if (submitError()) {
        <div class="error-row submit-error">
          <mat-icon>error_outline</mat-icon>
          {{ submitError() }}
        </div>
      }

      <div class="phase-warning">
        <mat-icon>info</mat-icon>
        The engine is not wired yet. The session is created in <code>starting</code>
        status as a UI placeholder. No orders will be placed.
      </div>
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button mat-button (click)="cancel()">Cancel</button>
      <button
        mat-flat-button
        color="primary"
        [disabled]="!canSubmit() || submitting()"
        (click)="submit()"
      >
        @if (submitting()) {
          <mat-spinner diameter="18"></mat-spinner>
        } @else {
          <mat-icon>play_arrow</mat-icon>
        }
        Start session
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    :host { display: block; }
    .title-icon { vertical-align: middle; margin-right: 6px; }
    .dialog-body { min-width: 480px; max-width: 560px; }
    .hint { margin: 0 0 16px; color: var(--ab-text-muted); font-size: 13px; }
    .block { margin-bottom: 18px; }
    .block h3 {
      margin: 0 0 8px;
      font-size: 12px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: var(--ab-text-secondary);
    }
    .full { width: 100%; }
    .muted { color: var(--ab-text-muted); font-size: 12px; }
    .mode-group { display: flex; flex-direction: column; gap: 6px; }
    .mode-group mat-radio-button { display: block; }
    .mode-desc { display: block; font-size: 11px; color: var(--ab-text-muted); margin-left: 26px; }
    .loading-row, .error-row {
      display: flex; align-items: center; gap: 8px;
      font-size: 13px; color: var(--ab-text-muted);
    }
    .error-row { color: var(--ab-loss); }
    .submit-error { margin: 0 0 12px; }
    .risk-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    .phase-warning {
      display: flex; align-items: flex-start; gap: 8px;
      padding: 10px 12px;
      border-radius: var(--ab-radius-sm);
      background: color-mix(in srgb, var(--ab-warning, #f59e0b) 10%, transparent);
      color: var(--ab-text-secondary);
      font-size: 12px;
      line-height: 1.4;
      mat-icon { color: var(--ab-warning, #f59e0b); flex-shrink: 0; font-size: 18px; width: 18px; height: 18px; }
      code { font-family: var(--ab-font-mono, monospace); }
    }
  `,
})
export class NewSessionDialogComponent implements OnInit {
  readonly data = inject<NewSessionDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<NewSessionDialogComponent, NewSessionDialogResult>);
  private readonly api = inject(ApiService);

  readonly mode = signal<OperateMode>('paper');
  readonly strategyFile = signal<string>('');
  readonly instruments = signal<string[]>([]);
  readonly risk = signal({ maxRiskPctPerTrade: 1, maxOpenPositions: 3, maxDailyLossPct: 3 });

  readonly pinesLoading = signal(true);
  readonly pineError = signal<string>('');
  readonly strategyPines = signal<PineFileInfo[]>([]);

  readonly submitting = signal(false);
  readonly submitError = signal<string>('');

  readonly platformLabel = this.data.presetPlatform === 'mt5' ? 'MetaTrader 5' : 'eToro';

  readonly canSubmit = computed(
    () => !!this.strategyFile() && this.instruments().length > 0 && this.mode() === 'paper',
  );

  ngOnInit(): void {
    this.api.getPines().subscribe({
      next: (pines) => {
        this.strategyPines.set(pines.filter((p) => p.kind === 'strategy'));
        this.pinesLoading.set(false);
      },
      error: () => {
        this.pineError.set('Failed to load Pine strategies');
        this.pinesLoading.set(false);
      },
    });
  }

  patchRisk(patch: Partial<{ maxRiskPctPerTrade: number; maxOpenPositions: number; maxDailyLossPct: number }>): void {
    this.risk.update((r) => ({ ...r, ...patch }));
  }

  addInstrument(event: MatChipInputEvent): void {
    const value = event.value.trim().toUpperCase();
    if (value && !this.instruments().includes(value)) {
      this.instruments.update((list) => [...list, value]);
    }
    event.chipInput?.clear();
  }

  removeInstrument(symbol: string): void {
    this.instruments.update((list) => list.filter((s) => s !== symbol));
  }

  cancel(): void {
    this.dialogRef.close({ created: false });
  }

  submit(): void {
    if (!this.canSubmit() || this.submitting()) return;
    this.submitting.set(true);
    this.submitError.set('');

    const body: CreateOperateSessionRequest = {
      accountId: this.data.presetAccountId,
      mode: this.mode(),
      strategyFile: this.strategyFile(),
      instruments: this.instruments(),
      risk: this.risk(),
    };

    this.api.createOperateSession(body).subscribe({
      next: ({ session }) => {
        this.submitting.set(false);
        this.dialogRef.close({ created: true, session });
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        const msg =
          (err as { error?: { error?: string } })?.error?.error ??
          (err instanceof Error ? err.message : 'Failed to create session');
        this.submitError.set(msg);
      },
    });
  }
}

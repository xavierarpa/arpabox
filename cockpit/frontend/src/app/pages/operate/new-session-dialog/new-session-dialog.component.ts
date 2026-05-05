import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatChipsModule } from '@angular/material/chips';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import {
  ApiService,
  CreateOperateSessionRequest,
  OperateSessionSummary,
} from '../../../core/api.service';
import { PineFileInfo } from '../../pines/models/pine.models';
import { ManualTradeInstrument } from '../../accounts/models/account.models';

/**
 * New autonomous session wizard.
 *
 * Operate is real-trading only — the account itself decides whether the broker
 * environment is demo or real. There is no mode selector here. The session
 * places live orders against the account.
 *
 * Instruments are loaded from the account's broker list (eToro instruments.json
 * or MT5 watchlist) so the user can only pick symbols that the account can
 * actually trade.
 */

export interface NewSessionDialogData {
  presetAccountId: string;
  presetAccountLabel: string;
  presetPlatform: 'etoro' | 'mt5';
  presetEnvironment: string;
}

export interface NewSessionDialogResult {
  created: boolean;
  session?: OperateSessionSummary;
}

interface InstrumentGroup {
  group: string;
  items: ManualTradeInstrument[];
}

function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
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
      <!-- Account summary -->
      <div class="account-banner" [class.real]="data.presetEnvironment === 'real'">
        <mat-icon>{{ data.presetPlatform === 'mt5' ? 'show_chart' : 'public' }}</mat-icon>
        <div>
          <div class="account-label">{{ data.presetAccountLabel }}</div>
          <div class="account-meta">
            <span>{{ platformLabel }}</span>
            <span class="env-badge" [class.real]="data.presetEnvironment === 'real'">
              {{ data.presetEnvironment }}
            </span>
          </div>
        </div>
      </div>

      <!-- Strategy -->
      <section class="block">
        <h3>Strategy</h3>
        @if (loadingPines()) {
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
        @if (loadingInstruments()) {
          <div class="loading-row"><mat-spinner diameter="20"></mat-spinner><span>Loading account instruments…</span></div>
        } @else if (instrumentsError()) {
          <div class="error-row">
            <mat-icon>error_outline</mat-icon>
            {{ instrumentsError() }}
          </div>
        } @else {
          <mat-form-field appearance="outline" class="full">
            <mat-label>Symbols (multi-select)</mat-label>
            <mat-select
              multiple
              [value]="selectedSymbols()"
              (selectionChange)="selectedSymbols.set($event.value)"
              panelClass="instrument-panel"
            >
              @for (g of instrumentGroups(); track g.group) {
                <mat-optgroup [label]="g.group || 'Other'">
                  @for (inst of g.items; track inst.symbol) {
                    <mat-option [value]="inst.symbol">
                      <strong>{{ inst.symbol }}</strong>
                      @if (inst.label && inst.label !== inst.symbol) {
                        <span class="muted"> — {{ inst.label }}</span>
                      }
                    </mat-option>
                  }
                </mat-optgroup>
              }
            </mat-select>
            <mat-hint>
              {{ availableInstrumentsCount() }} instruments available on this account.
              Selected: {{ selectedSymbols().length }}.
            </mat-hint>
          </mat-form-field>
        }
      </section>

      <!-- Timeframe -->
      <section class="block">
        <h3>Timeframe</h3>
        <mat-form-field appearance="outline" class="full">
          <mat-label>Candle timeframe</mat-label>
          <mat-select [value]="timeframe()" (selectionChange)="timeframe.set($event.value)">
            @for (tf of TIMEFRAMES; track tf) {
              <mat-option [value]="tf">{{ tf }}</mat-option>
            }
          </mat-select>
          <mat-hint>The strategy will be evaluated on every closed candle of this size.</mat-hint>
        </mat-form-field>
      </section>

      <!-- Risk -->
      <section class="block">
        <h3>Risk</h3>
        <div class="risk-grid">
          <mat-form-field appearance="outline">
            <mat-label>Max risk per trade (%)</mat-label>
            <input matInput type="number" min="0.01" max="5" step="0.1"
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

      @if (isReal) {
        <section class="block real-confirm">
          <h3>Real-money confirmation</h3>
          <div class="real-warning">
            <mat-icon>warning</mat-icon>
            <div>
              <strong>This account is real money.</strong>
              The session will place orders on the broker. Type the account label
              <code>{{ data.presetAccountLabel }}</code> to enable the start button.
            </div>
          </div>
          <mat-form-field appearance="outline" class="full">
            <mat-label>Account label</mat-label>
            <input
              matInput
              autocomplete="off"
              [ngModel]="realConfirmText()"
              (ngModelChange)="realConfirmText.set($event)"
              [placeholder]="data.presetAccountLabel"
            />
          </mat-form-field>
        </section>
      }

      @if (submitError()) {
        <div class="error-row submit-error">
          <mat-icon>error_outline</mat-icon>
          {{ submitError() }}
        </div>
      }
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button mat-button (click)="cancel()">Cancel</button>
      <button
        mat-flat-button
        [color]="isReal ? 'warn' : 'primary'"
        [disabled]="!canSubmit() || submitting()"
        (click)="submit()"
      >
        @if (submitting()) {
          <mat-spinner diameter="18"></mat-spinner>
        } @else {
          <mat-icon>{{ isReal ? 'warning' : 'play_arrow' }}</mat-icon>
        }
        {{ isReal ? 'START REAL MONEY SESSION' : 'Start session' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    :host { display: block; }
    .title-icon { vertical-align: middle; margin-right: 6px; }
    .dialog-body { min-width: 520px; max-width: 600px; }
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

    .account-banner {
      display: flex; align-items: center; gap: 12px;
      padding: 12px 14px;
      margin-bottom: 18px;
      border-radius: var(--ab-radius-sm);
      border: 1px solid var(--ab-border);
      background: var(--ab-surface);
      &.real { border-left: 3px solid var(--ab-loss); }
      mat-icon { color: var(--ab-text-muted); }
    }
    .account-label { font-size: 14px; font-weight: 500; }
    .account-meta { display: flex; align-items: center; gap: 8px; margin-top: 2px; font-size: 12px; color: var(--ab-text-muted); }
    .env-badge {
      display: inline-block; padding: 1px 8px; border-radius: 8px;
      font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.4px;
      background: color-mix(in srgb, var(--ab-text-muted) 15%, transparent);
      color: var(--ab-text-secondary);
      &.real { background: var(--ab-loss-bg); color: var(--ab-loss); }
    }

    .loading-row, .error-row {
      display: flex; align-items: center; gap: 8px;
      font-size: 13px; color: var(--ab-text-muted);
    }
    .error-row { color: var(--ab-loss); }
    .submit-error { margin: 0 0 12px; }
    .risk-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; }
    .real-warning {
      display: flex; align-items: flex-start; gap: 10px;
      padding: 10px 12px;
      margin-bottom: 10px;
      border-radius: var(--ab-radius-sm);
      background: var(--ab-loss-bg);
      color: var(--ab-text-primary);
      font-size: 12px;
      line-height: 1.4;
      mat-icon { color: var(--ab-loss); flex-shrink: 0; }
      strong { display: block; margin-bottom: 2px; color: var(--ab-loss); font-weight: 600; }
      code { font-family: var(--ab-font-mono, monospace); padding: 1px 4px; border-radius: 3px; background: color-mix(in srgb, var(--ab-loss) 18%, transparent); }
    }
  `,
})
export class NewSessionDialogComponent implements OnInit {
  readonly data = inject<NewSessionDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<NewSessionDialogComponent, NewSessionDialogResult>);
  private readonly api = inject(ApiService);

  readonly strategyFile = signal<string>('');
  readonly selectedSymbols = signal<string[]>([]);
  readonly timeframe = signal<'M1' | 'M5' | 'M15' | 'M30' | 'H1' | 'H4' | 'D1'>('M5');
  readonly TIMEFRAMES = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1'] as const;
  readonly risk = signal({ maxRiskPctPerTrade: 1, maxOpenPositions: 3, maxDailyLossPct: 3 });

  readonly loadingPines = signal(true);
  readonly loadingInstruments = signal(true);
  readonly pineError = signal<string>('');
  readonly instrumentsError = signal<string>('');
  readonly strategyPines = signal<PineFileInfo[]>([]);
  readonly instrumentGroups = signal<InstrumentGroup[]>([]);
  readonly availableInstrumentsCount = signal(0);

  readonly submitting = signal(false);
  readonly submitError = signal<string>('');

  readonly platformLabel = this.data.presetPlatform === 'mt5' ? 'MetaTrader 5' : 'eToro';
  readonly isReal = this.data.presetEnvironment === 'real';
  readonly realConfirmText = signal('');

  readonly canSubmit = computed(
    () =>
      !!this.strategyFile() &&
      this.selectedSymbols().length > 0 &&
      (!this.isReal ||
        this.realConfirmText().trim() === this.data.presetAccountLabel.trim()),
  );

  ngOnInit(): void {
    forkJoin({
      pines: this.api.getPines(),
      config: this.api.getManualTradeConfig(this.data.presetAccountId),
    }).subscribe({
      next: ({ pines, config }) => {
        this.strategyPines.set(pines.filter((p) => p.kind === 'strategy'));
        this.loadingPines.set(false);

        const grouped = new Map<string, ManualTradeInstrument[]>();
        for (const inst of config.instruments) {
          const key = inst.group || 'Other';
          if (!grouped.has(key)) grouped.set(key, []);
          grouped.get(key)!.push(inst);
        }
        this.instrumentGroups.set(
          Array.from(grouped.entries())
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([group, items]) => ({
              group,
              items: items.sort((a, b) => a.symbol.localeCompare(b.symbol)),
            })),
        );
        this.availableInstrumentsCount.set(config.instruments.length);
        this.loadingInstruments.set(false);
      },
      error: (err: unknown) => {
        const msg =
          (err as { error?: { error?: string } })?.error?.error ??
          (err instanceof Error ? err.message : 'Failed to load wizard data');
        if (this.loadingPines()) this.pineError.set(msg);
        if (this.loadingInstruments()) this.instrumentsError.set(msg);
        this.loadingPines.set(false);
        this.loadingInstruments.set(false);
      },
    });
  }

  patchRisk(patch: Partial<{ maxRiskPctPerTrade: number; maxOpenPositions: number; maxDailyLossPct: number }>): void {
    this.risk.update((r) => {
      const next = { ...r, ...patch };
      // Hard guards so the user cannot accidentally type 100. The strategy is
      // frozen at session start so these values are critical to validate here.
      next.maxRiskPctPerTrade = clampNumber(next.maxRiskPctPerTrade, 0.01, 5);
      next.maxOpenPositions = Math.max(1, Math.min(20, Math.floor(next.maxOpenPositions || 1)));
      next.maxDailyLossPct = clampNumber(next.maxDailyLossPct, 0.1, 50);
      return next;
    });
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
      strategyFile: this.strategyFile(),
      instruments: this.selectedSymbols(),
      timeframe: this.timeframe(),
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

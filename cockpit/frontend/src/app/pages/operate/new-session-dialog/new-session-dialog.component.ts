import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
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
import {
  ApiService,
  CreateOperateSessionRequest,
  OperatePreflightResponse,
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

export interface NewSessionAccountOption {
  accountId: string;
  accountLabel: string;
  platform: 'etoro' | 'mt5';
  environment: string;
  /** True when this account is unavailable (e.g. already running a session). */
  disabled?: boolean;
  disabledReason?: string;
}

export interface NewSessionDialogData {
  /** All accounts the user could potentially target. The first non-disabled
   * one is preselected, but the user can switch inside the wizard. */
  accounts: NewSessionAccountOption[];
  presetAccountId: string;
}

export interface NewSessionDialogResult {
  created: boolean;
  session?: OperateSessionSummary;
}

interface InstrumentGroup {
  group: string;
  items: ManualTradeInstrument[];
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
      <p class="runtime-note">
        Cockpit evaluates the compiled JavaScript strategy in Node.js and sends orders to
        {{ platformLabel() }}. The strategy runs here, not as a native MT5 strategy EA.
        Keep Cockpit and the broker connection running, and validate the strategy on demo first.
      </p>
      <!-- Account selector. Multiple read-write accounts may be eligible, so
           we let the user switch directly here instead of forcing them to
           cancel and re-open. -->
      <section class="block">
        <h3>Account</h3>
        <mat-form-field appearance="outline" class="full account-select" subscriptSizing="dynamic">
          <mat-label>Target account</mat-label>
          <mat-select [value]="accountId()" [disabled]="submitting()" (selectionChange)="selectAccount($event.value)">
            <mat-select-trigger>{{ accountLabel() }} ({{ environment() }})</mat-select-trigger>
            @for (a of data.accounts; track a.accountId) {
              <mat-option [value]="a.accountId" [disabled]="!!a.disabled">
                <div class="account-option">
                  <mat-icon class="plat-icon">{{ a.platform === 'mt5' ? 'show_chart' : 'public' }}</mat-icon>
                  <span class="account-option-label">{{ a.accountLabel }}</span>
                  <span class="env-badge" [class.real]="a.environment === 'real'">
                    {{ a.environment }}
                  </span>
                  @if (a.disabled && a.disabledReason) {
                    <span class="muted small">— {{ a.disabledReason }}</span>
                  }
                </div>
              </mat-option>
            }
          </mat-select>
          <mat-hint>{{ platformLabel() }} · {{ environment() }}</mat-hint>
        </mat-form-field>
      </section>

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
        } @else if (strategyPines().length === 0) {
          <p class="runtime-note">No strategy files found. Add a supported .pine strategy in Pines before starting a session.</p>
        } @else {
          <mat-form-field appearance="outline" class="full" subscriptSizing="dynamic">
            <mat-label>Strategy file</mat-label>
            <mat-select [value]="strategyFile()" [disabled]="submitting()" (selectionChange)="strategyFile.set($event.value)">
              <mat-select-trigger>{{ selectedStrategyName() }}</mat-select-trigger>
              @for (p of strategyPines(); track p.path) {
                <mat-option [value]="p.path">
                  {{ p.name }} <span class="muted">— {{ p.path }}</span>
                </mat-option>
              }
            </mat-select>
            <mat-hint class="file-hint">{{ strategyFile() || 'Only .pine strategies are listed.' }}</mat-hint>
          </mat-form-field>

          <!-- Live SL pre-flight: tells the user up-front whether the
               selected strategy passes the real-money guardrail, so they
               don't submit a doomed start request. -->
          @if (strategyFile()) {
            <div class="preflight" [class.ok]="preflightOk()" [class.fail]="preflightFailed()">
              @if (preflightLoading()) {
                <mat-spinner diameter="16"></mat-spinner>
                <span>Checking strategy requirements...</span>
              } @else if (preflightError()) {
                <mat-icon>cloud_off</mat-icon>
                <span>Preflight unreachable: {{ preflightError() }}</span>
              } @else if (preflight(); as pf) {
                @if (pf.ok) {
                  <mat-icon>verified</mat-icon>
                  <div class="pf-body">
                    <strong>Source check passed</strong>
                    <span class="muted small">
                      {{ pf.entries.length }} entry call(s) have a matching stop-loss exit.
                      This static check does not prove broker fills or TradingView equivalence.
                    </span>
                  </div>
                } @else {
                  <mat-icon>error</mat-icon>
                  <div class="pf-body">
                    <strong>Strategy cannot start</strong>
                    <span>{{ pf.reason }}</span>
                    <ul class="pf-list">
                      @for (e of pf.unprotected; track e.line) {
                        <li>
                          <code>{{ e.id || '(unnamed)' }}</code>
                          <span class="muted">— line {{ e.line }}</span>
                        </li>
                      }
                    </ul>
                    <span class="muted small">
                      A stop price on <code>strategy.entry</code> is an entry trigger, not a
                      stop-loss. Protection must come from a supported
                      <code>strategy.exit(..., stop=...)</code>.
                    </span>
                  </div>
                }
              }
            </div>
          }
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
          <mat-form-field appearance="outline" class="full" subscriptSizing="dynamic">
            <mat-label>Symbols (multi-select)</mat-label>
            <mat-select
              multiple
              [disabled]="submitting()"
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
        <mat-form-field appearance="outline" class="full" subscriptSizing="dynamic">
          <mat-label>Candle timeframe</mat-label>
          <mat-select [value]="timeframe()" [disabled]="submitting()" (selectionChange)="timeframe.set($event.value)">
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
            <input matInput type="number" min="0.01" max="1" step="0.01" [disabled]="submitting()"
                   [ngModel]="risk().maxRiskPctPerTrade"
                   (ngModelChange)="patchRisk({ maxRiskPctPerTrade: +$event })" />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Max open positions</mat-label>
            <input matInput type="number" min="1" max="20" step="1" [disabled]="submitting()"
                   [ngModel]="risk().maxOpenPositions"
                   (ngModelChange)="patchRisk({ maxOpenPositions: +$event })" />
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Max daily loss (%)</mat-label>
            <input matInput type="number" min="0.1" max="50" step="0.1" [disabled]="submitting()"
                   [ngModel]="risk().maxDailyLossPct"
                   (ngModelChange)="patchRisk({ maxDailyLossPct: +$event })" />
          </mat-form-field>
        </div>
        @if (!riskValid()) {
          <p class="error-row" role="alert">Risk must be 0.01-1%, positions a whole number from 1-20, and daily loss 0.1-50%.</p>
        }
      </section>

      @if (isReal()) {
        <section class="block real-confirm">
          <h3>Real-money confirmation</h3>
          <div class="real-warning">
            <mat-icon>warning</mat-icon>
            <div>
              <strong>This account is real money.</strong>
              The session will place orders on the broker. Type the account label
              <code>{{ accountLabel() }}</code> to enable the start button.
            </div>
          </div>
          <mat-form-field appearance="outline" class="full">
            <mat-label>Account label</mat-label>
            <input
              matInput
              autocomplete="off"
              [ngModel]="realConfirmText()"
              (ngModelChange)="realConfirmText.set($event)"
              [placeholder]="accountLabel()"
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
      <button mat-button (click)="cancel()" [disabled]="submitting()">Cancel</button>
      <button
        mat-flat-button
        [color]="isReal() ? 'warn' : 'primary'"
        [disabled]="!canSubmit() || submitting()"
        (click)="submit()"
      >
        @if (submitting()) {
          <mat-spinner diameter="18"></mat-spinner>
        } @else {
          <mat-icon>{{ isReal() ? 'warning' : 'play_arrow' }}</mat-icon>
        }
        {{ isReal() ? 'START REAL MONEY SESSION' : 'Start session' }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; max-height: 100%; }
    .title-icon { vertical-align: middle; margin-right: 6px; }
    .dialog-body { min-width: 0; box-sizing: border-box; }
    .runtime-note { margin: 0 0 20px; color: var(--ab-text-secondary); font-size: 12px; line-height: 1.6; }
    .file-hint { overflow-wrap: anywhere; }
    mat-dialog-actions { flex-shrink: 0; flex-wrap: wrap; gap: 4px; }
    mat-form-field { min-width: 0; }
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
    .risk-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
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

    .preflight {
      display: flex; align-items: flex-start; gap: 10px;
      margin-top: 8px;
      padding: 10px 12px;
      border-radius: var(--ab-radius-sm);
      border: 1px solid var(--ab-border);
      background: var(--ab-surface);
      font-size: 12px;
      line-height: 1.4;
      mat-icon { flex-shrink: 0; color: var(--ab-text-muted); }
      strong { display: block; font-weight: 600; }
      &.ok {
        border-color: color-mix(in srgb, var(--ab-profit, #22c55e) 40%, var(--ab-border));
        mat-icon { color: var(--ab-profit, #22c55e); }
      }
      &.fail {
        border-color: color-mix(in srgb, var(--ab-loss) 50%, var(--ab-border));
        background: color-mix(in srgb, var(--ab-loss) 8%, var(--ab-surface));
        mat-icon { color: var(--ab-loss); }
        strong { color: var(--ab-loss); }
      }
    }
    .pf-body { display: flex; flex-direction: column; gap: 4px; min-width: 0; overflow-wrap: anywhere; }
    .pf-list {
      margin: 4px 0;
      padding-left: 18px;
      display: flex; flex-direction: column; gap: 2px;
      code { font-family: var(--ab-font-mono, monospace); }
    }
    .small { font-size: 11px; }
    .account-option {
      display: flex; align-items: center; gap: 8px;
      .plat-icon { color: var(--ab-text-muted); font-size: 18px; width: 18px; height: 18px; }
      .account-option-label { font-weight: 500; }
    }
    @media (max-width: 600px) {
      .risk-grid { grid-template-columns: 1fr; gap: 0; }
      h2 { font-size: 20px; }
    }
  `,
})
export class NewSessionDialogComponent implements OnInit {
  readonly data = inject<NewSessionDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<NewSessionDialogComponent, NewSessionDialogResult>);
  private readonly api = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);

  /** Currently targeted account. Defaults to the preset, but the user can
   * pick any other non-disabled account from the dropdown. */
  readonly accountId = signal<string>(this.data.presetAccountId);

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
  readonly selectedStrategyName = computed(() =>
    this.strategyPines().find((p) => p.path === this.strategyFile())?.name ?? this.strategyFile());
  readonly riskValid = computed(() => {
    const r = this.risk();
    return Number.isFinite(r.maxRiskPctPerTrade) && r.maxRiskPctPerTrade >= 0.01 && r.maxRiskPctPerTrade <= 1 &&
      Number.isInteger(r.maxOpenPositions) && r.maxOpenPositions >= 1 && r.maxOpenPositions <= 20 &&
      Number.isFinite(r.maxDailyLossPct) && r.maxDailyLossPct >= 0.1 && r.maxDailyLossPct <= 50;
  });

  readonly submitting = signal(false);
  readonly submitError = signal<string>('');

  readonly preflight = signal<OperatePreflightResponse | null>(null);
  readonly preflightLoading = signal(false);
  readonly preflightError = signal<string>('');
  readonly preflightOk = computed(() => this.preflight()?.ok === true);
  readonly preflightFailed = computed(() => this.preflight()?.ok === false);

  /** Account-derived projections. Recomputed when `accountId` changes. */
  private readonly currentAccount = computed(
    () =>
      this.data.accounts.find((a) => a.accountId === this.accountId()),
  );
  readonly accountLabel = computed(() => this.currentAccount()?.accountLabel ?? 'Untitled');
  readonly platformLabel = computed(() =>
    this.currentAccount()?.platform === 'mt5' ? 'MetaTrader 5' : 'eToro',
  );
  readonly environment = computed(() => this.currentAccount()?.environment ?? 'unknown');
  readonly isReal = computed(() => this.environment() === 'real');
  readonly realConfirmText = signal('');

  readonly canSubmit = computed(
    () =>
      !!this.accountId() &&
      !!this.currentAccount() && !this.currentAccount()?.disabled &&
      !this.loadingInstruments() && !this.instrumentsError() &&
      this.riskValid() &&
      !!this.strategyFile() &&
      this.selectedSymbols().length > 0 &&
      this.preflightOk() &&
      (!this.isReal() ||
        this.realConfirmText().trim() === this.accountLabel().trim()),
  );

  constructor() {
    // Re-run pre-flight whenever the user picks a new strategy. Keep it cheap:
    // we don't debounce because it's a single GET and the dropdown only fires
    // selectionChange on commit.
    effect((onCleanup) => {
      const file = this.strategyFile();
      this.preflight.set(null);
      this.preflightError.set('');
      this.preflightLoading.set(false);
      if (!file) return;
      this.preflightLoading.set(true);
      const request = this.api.preflightOperateStrategy(file).subscribe({
        next: (res) => {
          this.preflight.set(res);
          this.preflightLoading.set(false);
        },
        error: (err: unknown) => {
          this.preflightLoading.set(false);
          const msg =
            (err as { error?: { error?: string } })?.error?.error ??
            (err instanceof Error ? err.message : 'preflight request failed');
          this.preflightError.set(msg);
        },
      });
      onCleanup(() => request.unsubscribe());
    });
  }

  ngOnInit(): void {
    this.api.getPines().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (pines) => {
        this.strategyPines.set(pines.filter((p) => p.kind === 'strategy'));
        this.loadingPines.set(false);
      },
      error: (err: unknown) => {
        const msg =
          (err as { error?: { error?: string } })?.error?.error ??
          (err instanceof Error ? err.message : 'Failed to load strategies');
        this.pineError.set(msg);
        this.loadingPines.set(false);
      },
    });
    this.loadInstrumentsFor(this.accountId());
  }

  /** User picked a different account from the dropdown. Reset the symbol
   * selection (instruments are account-specific) and reload the broker
   * instrument list. Strategy and risk are kept since they are universal. */
  selectAccount(id: string): void {
    if (!id || id === this.accountId()) return;
    this.accountId.set(id);
    this.selectedSymbols.set([]);
    this.realConfirmText.set('');
    this.loadInstrumentsFor(id);
  }

  private loadInstrumentsFor(accountId: string): void {
    this.loadingInstruments.set(true);
    this.instrumentsError.set('');
    this.instrumentGroups.set([]);
    this.availableInstrumentsCount.set(0);
    this.api.getManualTradeConfig(accountId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (config) => {
        if (this.accountId() !== accountId) return; // stale response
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
        if (this.accountId() !== accountId) return;
        const msg =
          (err as { error?: { error?: string } })?.error?.error ??
          (err instanceof Error ? err.message : 'Failed to load instruments');
        this.instrumentsError.set(msg);
        this.loadingInstruments.set(false);
      },
    });
  }

  patchRisk(patch: Partial<{ maxRiskPctPerTrade: number; maxOpenPositions: number; maxDailyLossPct: number }>): void {
    this.risk.update((r) => ({ ...r, ...patch }));
  }

  cancel(): void {
    this.dialogRef.close({ created: false });
  }

  submit(): void {
    if (!this.canSubmit() || this.submitting()) return;
    this.submitting.set(true);
    this.dialogRef.disableClose = true;
    this.submitError.set('');

    const body: CreateOperateSessionRequest = {
      accountId: this.accountId(),
      strategyFile: this.strategyFile(),
      instruments: this.selectedSymbols(),
      timeframe: this.timeframe(),
      risk: this.risk(),
    };

    this.api.createOperateSession(body).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ({ session }) => {
        this.submitting.set(false);
        this.dialogRef.close({ created: true, session });
      },
      error: (err: unknown) => {
        this.submitting.set(false);
        this.dialogRef.disableClose = false;
        const msg =
          (err as { error?: { error?: string } })?.error?.error ??
          (err instanceof Error ? err.message : 'Failed to create session');
        this.submitError.set(msg);
      },
    });
  }
}

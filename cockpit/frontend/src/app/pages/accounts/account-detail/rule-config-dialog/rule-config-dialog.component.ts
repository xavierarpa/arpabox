import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { FormsModule } from '@angular/forms';

export interface AccountRuleConfig {
  enabled: boolean;
  threshold?: number;
}

export type AccountRuleConfigMap = Record<string, AccountRuleConfig>;

export interface RuleTypeDefinition {
  id: string;
  label: string;
  description: string;
  category: RuleCategory;
  threshold?: {
    label: string;
    suffix: string;
    min: number;
    max: number;
    step: number;
    default: number;
  };
}

export type RuleCategory =
  | 'Risk per Trade'
  | 'Drawdown & Loss Limits'
  | 'Position Management'
  | 'Behavior & Discipline';

export const RULE_CATEGORY_ORDER: readonly RuleCategory[] = [
  'Risk per Trade',
  'Drawdown & Loss Limits',
  'Position Management',
  'Behavior & Discipline',
];

export const RULE_TYPES: readonly RuleTypeDefinition[] = [
  // ── Risk per Trade ──────────────────────────────────────────────
  {
    id: 'sl-required',
    label: 'Stop Loss Required',
    description: 'Every open position must have a stop loss attached. When broker history exposes SL data, past closed trades without SL are also flagged.',
    category: 'Risk per Trade',
  },
  {
    id: 'max-risk-per-trade',
    label: 'Max Risk per Trade',
    description: 'Checks the worst live trade risk and the worst comparable trade found in loaded history against this share of equity.',
    category: 'Risk per Trade',
    threshold: { label: 'Max risk per trade', suffix: '% of equity', min: 0.05, max: 10, step: 0.05, default: 1 },
  },
  {
    id: 'max-loss-pct',
    label: 'Worst-case Loss Cap',
    description: 'Compares current aggregate open risk with the worst closed day seen in loaded history against this share of equity.',
    category: 'Risk per Trade',
    threshold: { label: 'Max aggregate risk', suffix: '% of equity', min: 0.5, max: 100, step: 0.5, default: 5 },
  },

  // ── Drawdown & Loss Limits ─────────────────────────────────────
  {
    id: 'daily-loss-guard',
    label: 'Daily Loss Limit',
    description: 'Checks today real-time P&L and the worst closed UTC day in loaded history against this loss limit.',
    category: 'Drawdown & Loss Limits',
    threshold: { label: 'Max daily loss', suffix: '% of equity', min: 0.5, max: 50, step: 0.5, default: 5 },
  },
  {
    id: 'max-consecutive-losses',
    label: 'Max Consecutive Losses',
    description: 'Tracks both the current losing streak and the worst losing streak found in loaded history.',
    category: 'Drawdown & Loss Limits',
    threshold: { label: 'Loss streak cap', suffix: 'trades', min: 1, max: 20, step: 1, default: 4 },
  },
  {
    id: 'weekly-loss-cap',
    label: 'Weekly Loss Cap',
    description: 'Checks this ISO week in real time and the worst closed ISO week in loaded history against this loss limit.',
    category: 'Drawdown & Loss Limits',
    threshold: { label: 'Max weekly loss', suffix: '% of equity', min: 1, max: 100, step: 0.5, default: 10 },
  },

  // ── Position Management ────────────────────────────────────────
  {
    id: 'max-positions',
    label: 'Max Simultaneous Positions',
    description: 'Cap the number of concurrently open positions.',
    category: 'Position Management',
    threshold: { label: 'Max open positions', suffix: '', min: 1, max: 100, step: 1, default: 10 },
  },
  {
    id: 'max-leverage',
    label: 'Max Effective Leverage',
    description: 'Total notional exposure (sum of position notionals) divided by equity cannot exceed this multiple.',
    category: 'Position Management',
    threshold: { label: 'Max leverage', suffix: 'x', min: 1, max: 200, step: 1, default: 10 },
  },
  {
    id: 'no-hedging',
    label: 'No Hedging',
    description: 'Block holding opposite-side positions (buy & sell) on the same symbol simultaneously.',
    category: 'Position Management',
  },

  // ── Behavior & Discipline ──────────────────────────────────────
  {
    id: 'max-trades-per-day',
    label: 'Max Trades per Day',
    description: 'Compares today closed-trade count with the busiest UTC day found in loaded history.',
    category: 'Behavior & Discipline',
    threshold: { label: 'Max trades / day', suffix: 'trades', min: 1, max: 200, step: 1, default: 20 },
  },
  {
    id: 'lockout-on-stopout',
    label: 'Lock Out on Daily Loss',
    description: 'Flags the current day when the loss limit is hit and also days in loaded history where trading continued after the stop-out threshold.',
    category: 'Behavior & Discipline',
  },
];

export interface RuleConfigDialogData {
  accountLabel: string;
  config: AccountRuleConfigMap;
}

@Component({
  selector: 'app-rule-config-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatDialogModule,
    MatButtonModule,
    MatIconModule,
    MatFormFieldModule,
    MatInputModule,
    MatSlideToggleModule,
    FormsModule,
  ],
  template: `
    <h2 mat-dialog-title>Configure Rules</h2>
    <p class="dialog-subtitle">{{ data.accountLabel }}</p>
    <mat-dialog-content class="dialog-content">
      <p class="dialog-hint">
        Enable the rules that should evaluate live against this account. Disabled rules are
        excluded entirely from the Rule Status panel.
      </p>
      @for (group of groupedRuleTypes; track group.category) {
        <section class="rule-group">
          <h3 class="rule-group-title">{{ group.category }}</h3>
          <ul class="rule-type-list">
            @for (rule of group.rules; track rule.id) {
              <li class="rule-type-item" [class.enabled]="state()[rule.id]?.enabled">
                <div class="rule-type-head">
                  <div>
                    <div class="rule-type-label">{{ rule.label }}</div>
                    <div class="rule-type-desc">{{ rule.description }}</div>
                  </div>
                  <mat-slide-toggle
                    [checked]="state()[rule.id]?.enabled ?? false"
                    (change)="toggle(rule.id, $event.checked)">
                  </mat-slide-toggle>
                </div>
                @if (rule.threshold && state()[rule.id]?.enabled) {
                  <div class="rule-type-threshold">
                    <mat-form-field appearance="outline" subscriptSizing="dynamic">
                      <mat-label>{{ rule.threshold.label }}</mat-label>
                      <input
                        matInput
                        type="number"
                        [min]="rule.threshold.min"
                        [max]="rule.threshold.max"
                        [step]="rule.threshold.step"
                        [ngModel]="state()[rule.id]?.threshold ?? rule.threshold.default"
                        (ngModelChange)="setThreshold(rule.id, $event)">
                      @if (rule.threshold.suffix) {
                        <span matTextSuffix>&nbsp;{{ rule.threshold.suffix }}</span>
                      }
                    </mat-form-field>
                  </div>
                }
              </li>
            }
          </ul>
        </section>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button (click)="cancel()">Cancel</button>
      <button mat-flat-button color="primary" (click)="save()">Save</button>
    </mat-dialog-actions>
  `,
  styles: [`
    :host { display: block; min-width: 480px; max-width: 640px; }
    .dialog-subtitle {
      margin: 0 24px 8px;
      color: var(--ab-text-secondary);
      font-size: 12px;
    }
    .dialog-content { max-height: 70vh; }
    .dialog-hint {
      margin: 0 0 16px;
      color: var(--ab-text-secondary);
      font-size: 13px;
    }
    .rule-group { margin-bottom: 18px; }
    .rule-group:last-child { margin-bottom: 0; }
    .rule-group-title {
      margin: 0 0 8px;
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 0.06em;
      text-transform: uppercase;
      color: var(--ab-text-secondary);
    }
    .rule-type-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .rule-type-item {
      border: 1px solid var(--ab-border);
      border-radius: var(--ab-radius-sm, 6px);
      padding: 12px 14px;
      background: var(--ab-surface);
      transition: border-color 120ms ease;
    }
    .rule-type-item.enabled { border-color: var(--ab-accent); }
    .rule-type-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }
    .rule-type-label { font-weight: 600; font-size: 14px; }
    .rule-type-desc {
      color: var(--ab-text-secondary);
      font-size: 12px;
      margin-top: 2px;
    }
    .rule-type-threshold {
      margin-top: 10px;
      max-width: 240px;
    }
  `],
})
export class RuleConfigDialogComponent {
  readonly data = inject<RuleConfigDialogData>(MAT_DIALOG_DATA);
  private readonly dialogRef = inject(MatDialogRef<RuleConfigDialogComponent, AccountRuleConfigMap | null>);

  readonly ruleTypes = RULE_TYPES;
  readonly groupedRuleTypes = RULE_CATEGORY_ORDER
    .map((category) => ({
      category,
      rules: RULE_TYPES.filter((rule) => rule.category === category),
    }))
    .filter((group) => group.rules.length > 0);
  readonly state = signal<AccountRuleConfigMap>(this.cloneConfig(this.data.config));
  readonly anyEnabled = computed(() =>
    Object.values(this.state()).some((entry) => entry.enabled),
  );

  toggle(ruleId: string, enabled: boolean): void {
    const current = this.state()[ruleId] ?? { enabled: false };
    const def = RULE_TYPES.find((r) => r.id === ruleId);
    const threshold = current.threshold ?? def?.threshold?.default;
    this.state.update((state) => ({
      ...state,
      [ruleId]: { enabled, threshold },
    }));
  }

  setThreshold(ruleId: string, value: number | string): void {
    const num = typeof value === 'string' ? Number(value) : value;
    if (!Number.isFinite(num)) return;
    this.state.update((state) => ({
      ...state,
      [ruleId]: { ...(state[ruleId] ?? { enabled: true }), threshold: num },
    }));
  }

  cancel(): void {
    this.dialogRef.close(null);
  }

  save(): void {
    this.dialogRef.close(this.state());
  }

  private cloneConfig(source: AccountRuleConfigMap | null | undefined): AccountRuleConfigMap {
    if (!source) return {};
    const out: AccountRuleConfigMap = {};
    for (const [key, value] of Object.entries(source)) {
      out[key] = { enabled: !!value?.enabled, threshold: value?.threshold };
    }
    return out;
  }
}

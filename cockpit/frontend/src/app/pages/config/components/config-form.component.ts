import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
  signal,
  computed,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';
import { MatChipsModule } from '@angular/material/chips';
import { MatTabsModule } from '@angular/material/tabs';

import {
  ArpaboxConfig,
  BacktestConfig,
  CONFIG_OPTIONS,
} from '../models/config.models';
import { EnvCheckComponent } from './env-check.component';

@Component({
  selector: 'app-config-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
    MatCheckboxModule,
    MatIconModule,
    MatChipsModule,
    MatTabsModule,
    EnvCheckComponent,
  ],
  templateUrl: './config-form.component.html',
  styleUrl: './config-form.component.scss',
})
export class ConfigFormComponent {
  config = input.required<ArpaboxConfig>();
  configChange = output<ArpaboxConfig>();

  readonly options = CONFIG_OPTIONS;

  protected symbolInput = signal('');

  protected riskDisplay = computed(
    () => Math.round(this.config().backtest.risk_pct * 10000) / 100,
  );

  protected update<S extends keyof ArpaboxConfig>(
    section: S,
    field: keyof ArpaboxConfig[S],
    value: ArpaboxConfig[S][keyof ArpaboxConfig[S]],
  ): void {
    const current = this.config();
    this.configChange.emit({
      ...current,
      [section]: { ...current[section], [field]: value },
    });
  }

  protected updateRiskFromPercent(pct: number): void {
    this.update('backtest', 'risk_pct', pct / 100);
  }

  protected addSymbol(value: string): void {
    const sym = value.trim().toUpperCase();
    if (!sym) return;
    const bt = this.config().backtest;
    if (!bt.symbols.includes(sym)) {
      this.update('backtest', 'symbols', [...bt.symbols, sym] as any);
    }
    this.symbolInput.set('');
  }

  protected removeSymbol(sym: string): void {
    const bt = this.config().backtest;
    this.update(
      'backtest',
      'symbols',
      bt.symbols.filter(s => s !== sym) as any,
    );
  }
}

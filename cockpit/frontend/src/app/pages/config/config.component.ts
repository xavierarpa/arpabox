import {
  Component,
  ChangeDetectionStrategy,
  inject,
  signal,
  computed,
  OnInit,
} from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';

import { ApiService } from '../../core/api.service';
import {
  ArpaboxConfig,
  DEFAULT_CONFIG,
} from './models/config.models';
import { ConfigFormComponent } from './components/config-form.component';
import { ConfigRawEditorComponent } from './components/config-raw-editor.component';
import { EnvCheckComponent } from './components/env-check.component';

type ViewMode = 'form' | 'raw';

@Component({
  selector: 'app-config',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatCardModule,
    MatIconModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatProgressBarModule,
    MatSnackBarModule,
    ConfigFormComponent,
    ConfigRawEditorComponent,
    EnvCheckComponent,
  ],
  templateUrl: './config.component.html',
  styleUrl: './config.component.scss',
})
export class ConfigComponent implements OnInit {
  private api = inject(ApiService);
  private snack = inject(MatSnackBar);

  protected mode = signal<ViewMode>('form');
  protected loading = signal(true);
  protected saving = signal(false);
  protected error = signal<string | null>(null);

  /** Structured config for form mode. */
  protected config = signal<ArpaboxConfig>(structuredClone(DEFAULT_CONFIG));

  /** Raw TOML text for raw mode. */
  protected rawContent = signal('');

  /** Snapshot of the originally loaded raw content for dirty detection. */
  private originalRaw = '';

  protected dirty = computed(() => {
    if (this.mode() === 'raw') {
      return this.rawContent() !== this.originalRaw;
    }
    return this.toToml(this.config()) !== this.originalRaw;
  });

  ngOnInit(): void {
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.error.set(null);

    // Load both parsed JSON and raw TOML in parallel
    this.api.getConfigRaw().subscribe({
      next: res => {
        this.originalRaw = res.content;
        this.rawContent.set(res.content);
        this.loading.set(false);
      },
      error: err => {
        this.error.set(err.message || 'Failed to load config');
        this.loading.set(false);
      },
    });

    this.api.getConfig().subscribe({
      next: data => {
        this.config.set(this.mapToConfig(data));
      },
    });
  }

  protected onModeChange(m: ViewMode): void {
    if (m === 'raw' && this.mode() === 'form') {
      // Sync form → raw
      this.rawContent.set(this.toToml(this.config()));
    } else if (m === 'form' && this.mode() === 'raw') {
      // Sync raw → form: re-parse the raw TOML through the backend
      this.loading.set(true);
      // Save raw temporarily, reload as JSON
      // For now, just switch — the form will use the last loaded JSON
    }
    this.mode.set(m);
  }

  protected save(): void {
    this.saving.set(true);
    const content =
      this.mode() === 'raw' ? this.rawContent() : this.toToml(this.config());

    this.api.saveConfigRaw(content).subscribe({
      next: () => {
        this.originalRaw = content;
        this.rawContent.set(content);
        this.saving.set(false);
        this.snack.open('Configuration saved', '', { duration: 2500 });
        // Reload to sync both views
        this.load();
      },
      error: err => {
        this.saving.set(false);
        const detail = err.error?.detail || err.message || 'Save failed';
        this.snack.open(`Error: ${detail}`, 'Close', { duration: 5000 });
      },
    });
  }

  protected discard(): void {
    this.rawContent.set(this.originalRaw);
    this.load();
  }

  protected onConfigChange(cfg: ArpaboxConfig): void {
    this.config.set(cfg);
  }

  protected onRawChange(content: string): void {
    this.rawContent.set(content);
  }

  // ── Helpers ───────────────────────────────────────────

  private mapToConfig(data: Record<string, unknown>): ArpaboxConfig {
    const d = DEFAULT_CONFIG;
    const g = (data['general'] as Record<string, unknown>) ?? {};
    const b = (data['backtest'] as Record<string, unknown>) ?? {};
    const m = (data['mt5'] as Record<string, unknown>) ?? {};
    const pt = (data['pine_tools'] as Record<string, unknown>) ?? {};
    const l = (data['logs'] as Record<string, unknown>) ?? {};
    const dp = (data['deploy'] as Record<string, unknown>) ?? {};

    return {
      general: {
        default_platform: (g['default_platform'] as string) ?? d.general.default_platform,
      },
      backtest: {
        source: (b['source'] as string) ?? d.backtest.source,
        symbols: (b['symbols'] as string[]) ?? d.backtest.symbols,
        period: (b['period'] as string) ?? d.backtest.period,
        count: (b['count'] as number) ?? d.backtest.count,
        range_mode: (b['range_mode'] as string) ?? d.backtest.range_mode,
        range_period: (b['range_period'] as string) ?? d.backtest.range_period,
        range_start: (b['range_start'] as string) ?? d.backtest.range_start,
        range_end: (b['range_end'] as string) ?? d.backtest.range_end,
        capital: (b['capital'] as number) ?? d.backtest.capital,
        risk_pct: (b['risk_pct'] as number) ?? d.backtest.risk_pct,
        max_trades: (b['max_trades'] as number) ?? d.backtest.max_trades,
        session: (b['session'] as string) ?? d.backtest.session,
        use_cache: (b['use_cache'] as boolean) ?? d.backtest.use_cache,
      },
      mt5: {
        terminal_path: (m['terminal_path'] as string) ?? d.mt5.terminal_path,
      },
      pine_tools: {
        pines_dir: (pt['pines_dir'] as string) ?? d.pine_tools.pines_dir,
        sub_indicators_dir: (pt['sub_indicators_dir'] as string) ?? d.pine_tools.sub_indicators_dir,
        python_output_dir: (pt['python_output_dir'] as string) ?? d.pine_tools.python_output_dir,
        mql5_output_dir: (pt['mql5_output_dir'] as string) ?? d.pine_tools.mql5_output_dir,
        manifest: (pt['manifest'] as string) ?? d.pine_tools.manifest,
      },
      logs: {
        base_dir: (l['base_dir'] as string) ?? d.logs.base_dir,
      },
      deploy: {
        mt5_indicators: (dp['mt5_indicators'] as string) ?? d.deploy.mt5_indicators,
        mt5_experts: (dp['mt5_experts'] as string) ?? d.deploy.mt5_experts,
      },
    };
  }

  /** Serialize ArpaboxConfig back to TOML text. */
  private toToml(cfg: ArpaboxConfig): string {
    const q = (s: string) => `"${s}"`;
    const lines: string[] = [
      '# ArpaBox — Workspace configuration',
      '# Defaults for the interactive wizard (`arpabox`)',
      '',
      '[general]',
      `default_platform = ${q(cfg.general.default_platform)}`,
      '',
      '[backtest]',
      `source = ${q(cfg.backtest.source)}`,
      `symbols = [${cfg.backtest.symbols.map(s => q(s)).join(', ')}]`,
      `period = ${q(cfg.backtest.period)}`,
      `count = ${cfg.backtest.count}`,
      `range_mode = ${q(cfg.backtest.range_mode)}`,
      `range_period = ${q(cfg.backtest.range_period)}`,
      `range_start = ${q(cfg.backtest.range_start)}`,
      `range_end = ${q(cfg.backtest.range_end)}`,
      `capital = ${cfg.backtest.capital}`,
      `risk_pct = ${cfg.backtest.risk_pct}`,
      `max_trades = ${cfg.backtest.max_trades}`,
      `session = ${q(cfg.backtest.session)}`,
      `use_cache = ${cfg.backtest.use_cache}`,
      '',
      '[mt5]',
      `terminal_path = ${q(cfg.mt5.terminal_path)}`,
      '',
      '[pine_tools]',
      `pines_dir = ${q(cfg.pine_tools.pines_dir)}`,
      `sub_indicators_dir = ${q(cfg.pine_tools.sub_indicators_dir)}`,
      `python_output_dir = ${q(cfg.pine_tools.python_output_dir)}`,
      `mql5_output_dir = ${q(cfg.pine_tools.mql5_output_dir)}`,
      `manifest = ${q(cfg.pine_tools.manifest)}`,
      '',
      '[logs]',
      `base_dir = ${q(cfg.logs.base_dir)}`,
      '',
      '[deploy]',
      `mt5_indicators = ${q(cfg.deploy.mt5_indicators)}`,
      `mt5_experts = ${q(cfg.deploy.mt5_experts)}`,
      '',
    ];
    return lines.join('\n');
  }
}

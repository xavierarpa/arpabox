import {
  Component,
  ChangeDetectionStrategy,
  signal,
  computed,
  inject,
  OnInit,
} from '@angular/core';
import { Router } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatRadioModule } from '@angular/material/radio';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatChipsModule } from '@angular/material/chips';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';
import { FormsModule } from '@angular/forms';
import { KeyValuePipe } from '@angular/common';
import {
  ApiService,
  BacktestConfigResponse,
  BacktestRunResponse,
} from '../../core/api.service';

interface SymbolOption {
  symbol: string;
  label: string;
  group: string;
}

@Component({
  selector: 'app-backtest',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatCardModule,
    MatIconModule,
    MatButtonModule,
    MatSelectModule,
    MatFormFieldModule,
    MatInputModule,
    MatCheckboxModule,
    MatRadioModule,
    MatProgressBarModule,
    MatChipsModule,
    MatSlideToggleModule,
    MatTooltipModule,
    KeyValuePipe,
  ],
  templateUrl: './backtest.component.html',
  styleUrl: './backtest.component.scss',
})
export class BacktestComponent implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  // Loading states
  loading = signal(true);
  running = signal(false);

  // Config data from backend
  config = signal<BacktestConfigResponse | null>(null);

  // Form fields
  source = signal('etoro');
  selectedSymbols = signal<string[]>([]);
  customSymbols = signal('');
  indicator = signal('');
  strategy = signal('');
  period = signal('1m');
  rangeMode = signal('count');
  count = signal(1000);
  rangePeriod = signal('1y');
  rangeStart = signal('');
  rangeEnd = signal('');
  capital = signal(10_000);
  riskPct = signal(1);
  maxTrades = signal(3);
  session = signal('always');
  useCache = signal(true);

  // Execution output
  output = signal<BacktestRunResponse | null>(null);
  phase = signal<'form' | 'running' | 'done'>('form');

  // Derived
  availableSources = computed(() => this.config()?.sources ?? []);
  timeframes = computed(() => this.config()?.timeframes ?? []);
  sessions = computed(() => this.config()?.sessions ?? []);
  scripts = computed(() => this.config()?.scripts ?? []);
  rangePeriods = computed(() => this.config()?.range_periods ?? []);

  rangeCapabilities = computed(() => {
    const caps = this.config()?.range_capabilities ?? {};
    return caps[this.source()] ?? ['count'];
  });

  symbols = computed((): SymbolOption[] => {
    const all = this.config()?.symbols ?? {};
    return all[this.source()] ?? [];
  });

  symbolGroups = computed(() => {
    const syms = this.symbols();
    const groups = new Map<string, SymbolOption[]>();
    for (const s of syms) {
      const group = s.group || 'Other';
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group)!.push(s);
    }
    return groups;
  });

  allSymbols = computed(() => this.symbols().map(s => s.symbol));

  finalSymbols = computed(() => {
    const selected = [...this.selectedSymbols()];
    const custom = this.customSymbols()
      .split(',')
      .map(s => s.trim())
      .filter(s => s.length > 0);
    return [...new Set([...selected, ...custom])];
  });

  canRun = computed(() => {
    return (
      this.finalSymbols().length > 0 &&
      !this.running() &&
      this.source().length > 0
    );
  });

  summaryItems = computed(() => {
    const src = this.availableSources().find(s => s.id === this.source());
    const syms = this.finalSymbols();
    let rangeDisplay: string;
    switch (this.rangeMode()) {
      case 'period':
        rangeDisplay = `Period: ${this.rangePeriod()}`;
        break;
      case 'dates':
        rangeDisplay = `${this.rangeStart()} → ${this.rangeEnd() || 'today'}`;
        break;
      default:
        rangeDisplay = `${this.count()} candles`;
    }
    return [
      { label: 'Source', value: src?.label ?? this.source() },
      { label: 'Symbols', value: syms.join(', ') || '—' },
      { label: 'Timeframe', value: this.period() },
      { label: 'Range', value: rangeDisplay },
      { label: 'Capital', value: `$${this.capital().toLocaleString()}` },
      { label: 'Risk', value: `${this.riskPct()}%` },
      { label: 'Max trades', value: String(this.maxTrades()) },
      { label: 'Session', value: this.session() },
      { label: 'Cache', value: this.useCache() ? 'Yes' : 'No' },
    ];
  });

  ngOnInit(): void {
    this.api.getBacktestConfig().subscribe({
      next: (cfg) => {
        this.config.set(cfg);
        this._applyDefaults(cfg);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }

  toggleSymbol(symbol: string, checked: boolean): void {
    const current = this.selectedSymbols();
    if (checked) {
      this.selectedSymbols.set([...current, symbol]);
    } else {
      this.selectedSymbols.set(current.filter(s => s !== symbol));
    }
  }

  selectAllSymbols(): void {
    this.selectedSymbols.set([...this.allSymbols()]);
  }

  deselectAllSymbols(): void {
    this.selectedSymbols.set([]);
  }

  selectGroup(group: string): void {
    const groupSyms = this.symbolGroups().get(group) ?? [];
    const current = new Set(this.selectedSymbols());
    for (const s of groupSyms) current.add(s.symbol);
    this.selectedSymbols.set([...current]);
  }

  runBacktest(): void {
    if (!this.canRun()) return;

    this.phase.set('running');
    this.running.set(true);
    this.output.set(null);

    this.api
      .runBacktest({
        source: this.source(),
        symbols: this.finalSymbols(),
        indicator: this.indicator(),
        strategy: this.strategy(),
        period: this.period(),
        range_mode: this.rangeMode(),
        count: this.count(),
        range_period: this.rangePeriod(),
        range_start: this.rangeStart(),
        range_end: this.rangeEnd(),
        capital: this.capital(),
        risk_pct: this.riskPct() / 100,
        max_trades: this.maxTrades(),
        session: this.session(),
        use_cache: this.useCache(),
      })
      .subscribe({
        next: (res) => {
          this.output.set(res);
          this.running.set(false);
          this.phase.set('done');
        },
        error: () => {
          this.running.set(false);
          this.phase.set('done');
        },
      });
  }

  backToForm(): void {
    this.phase.set('form');
    this.output.set(null);
  }

  goToLogs(): void {
    this.router.navigate(['/logs']);
  }

  private _applyDefaults(cfg: BacktestConfigResponse): void {
    const d = cfg.defaults;
    this.source.set((d['source'] as string) ?? 'etoro');
    this.selectedSymbols.set((d['symbols'] as string[]) ?? []);
    this.period.set((d['period'] as string) ?? '1m');
    this.count.set((d['count'] as number) ?? 1000);
    this.rangeMode.set((d['range_mode'] as string) ?? 'count');
    this.rangePeriod.set((d['range_period'] as string) ?? '1y');
    this.rangeStart.set((d['range_start'] as string) ?? '');
    this.rangeEnd.set((d['range_end'] as string) ?? '');
    this.capital.set((d['capital'] as number) ?? 10_000);
    this.riskPct.set(((d['risk_pct'] as number) ?? 0.01) * 100);
    this.maxTrades.set((d['max_trades'] as number) ?? 3);
    this.session.set((d['session'] as string) ?? 'always');
    this.useCache.set((d['use_cache'] as boolean) ?? true);
  }
}

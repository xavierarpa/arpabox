import {
  Component,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  signal,
  computed,
  inject,
  OnInit,
  OnDestroy,
  ElementRef,
  viewChild,
} from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatRadioModule } from '@angular/material/radio';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSliderModule } from '@angular/material/slider';
import { MatTooltipModule } from '@angular/material/tooltip';
import { FormsModule } from '@angular/forms';
import { KeyValuePipe, DecimalPipe, UpperCasePipe } from '@angular/common';
import {
  ApiService,
} from '../../core/api.service';
import {
  SimulatorConfigResponse,
  SimulatorRunResponse,
  SimulatorTrade,
  SimulatorPhase,
  LiveSimulatorTrade,
} from './models/simulator.models';
import { PineFileInfo, PineDetail, PineInputMeta } from '../pines/models/pine.models';
import { ChartManager } from '../logs/trade-viewer/services/chart-manager';

import {
  Time,
  SeriesMarker,
  LineStyle,
  ISeriesApi,
} from 'lightweight-charts';

interface SymbolOption {
  symbol: string;
  label: string;
  group: string;
}

@Component({
  selector: 'app-simulator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    KeyValuePipe,
    DecimalPipe,
    UpperCasePipe,
    MatCardModule,
    MatIconModule,
    MatButtonModule,
    MatSelectModule,
    MatFormFieldModule,
    MatInputModule,
    MatRadioModule,
    MatProgressBarModule,
    MatSlideToggleModule,
    MatSliderModule,
    MatTooltipModule,
  ],
  templateUrl: './simulator.component.html',
  styleUrl: './simulator.component.scss',
})
export class SimulatorComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly cdr = inject(ChangeDetectorRef);

  // Chart
  private chartManager = new ChartManager();
  readonly chartContainer = viewChild<ElementRef<HTMLDivElement>>('chartContainer');

  // Config from backend
  config = signal<SimulatorConfigResponse | null>(null);
  pines = signal<PineFileInfo[]>([]);
  pineDetail = signal<PineDetail | null>(null);
  loading = signal(true);

  // Form state
  source = signal('etoro');
  selectedSymbol = signal('');
  symbolSearch = signal('');
  strategy = signal('');
  period = signal('1H');
  count = signal(1000);
  capital = signal(10_000);
  riskPct = signal(1);
  maxTrades = signal(3);
  session = signal('always');
  useCache = signal(true);
  strategyInputs = signal<Record<string, unknown>>({});

  // Simulation state
  phase = signal<SimulatorPhase>('config');
  simResult = signal<SimulatorRunResponse | null>(null);
  currentBar = signal(0);
  speed = signal(50); // ms per bar
  errorMsg = signal('');

  // Replay
  private playTimer: ReturnType<typeof setInterval> | null = null;

  // Derived
  availableSources = computed(() => this.config()?.sources ?? []);
  timeframes = computed(() => this.config()?.timeframes ?? []);
  sessions = computed(() => this.config()?.sessions ?? []);
  scripts = computed(() => this.config()?.scripts ?? []);

  symbols = computed((): SymbolOption[] => {
    const all = this.config()?.symbols ?? {};
    return all[this.source()] ?? [];
  });

  filteredSymbols = computed(() => {
    const search = this.symbolSearch().toLowerCase();
    const syms = this.symbols();
    if (!search) return syms;
    return syms.filter(s =>
      s.symbol.toLowerCase().includes(search) ||
      s.label.toLowerCase().includes(search)
    );
  });

  symbolGroups = computed(() => {
    const syms = this.filteredSymbols();
    const groups = new Map<string, SymbolOption[]>();
    for (const s of syms) {
      const group = s.group || 'Other';
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group)!.push(s);
    }
    return groups;
  });

  strategies = computed(() => {
    return this.pines().filter(p => p.variants['py']);
  });

  pineInputs = computed((): PineInputMeta[] => {
    return this.pineDetail()?.inputs ?? [];
  });

  pineInputGroups = computed(() => {
    const inputs = this.pineInputs();
    const groups = new Map<string, PineInputMeta[]>();
    for (const inp of inputs) {
      const group = inp.group || 'General';
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group)!.push(inp);
    }
    return groups;
  });

  totalBars = computed(() => this.simResult()?.candles.length ?? 0);
  progress = computed(() => {
    const total = this.totalBars();
    return total > 0 ? Math.round((this.currentBar() / total) * 100) : 0;
  });

  currentTrades = computed((): SimulatorTrade[] => {
    const result = this.simResult();
    if (!result) return [];
    const bar = this.currentBar();
    return result.trades.filter(t => {
      const exitBar = t.exit_bar ?? result.candles.length;
      return t.entry_bar <= bar && bar < exitBar;
    });
  });

  completedTrades = computed((): SimulatorTrade[] => {
    const result = this.simResult();
    if (!result) return [];
    const bar = this.currentBar();
    return result.trades.filter(t => t.exit_bar !== null && t.exit_bar <= bar);
  });

  visibleTrades = computed((): LiveSimulatorTrade[] => {
    const result = this.simResult();
    if (!result) return [];
    const bar = this.currentBar();
    const candles = result.candles;

    return result.trades
      .filter(t => t.entry_bar <= bar)
      .map(t => {
        const isOpen = t.exit_bar === null || t.exit_bar > bar;
        const effectiveExitBar = isOpen ? bar : t.exit_bar!;
        const currentClose = candles[bar]?.c ?? t.entry_price;
        const isLong = t.dir === 'LONG';

        let live_exit: number | null;
        let live_pnl: number;
        let live_pips: number;

        if (isOpen) {
          live_exit = currentClose;
          const diff = isLong ? currentClose - t.entry_price : t.entry_price - currentClose;
          live_pnl = Math.round(diff * 100) / 100;
          live_pips = Math.round(diff * 10) / 10;
        } else {
          live_exit = t.exit_price;
          live_pnl = t.pnl;
          live_pips = t.pips;
        }

        // MFE/MAE computed from candle range [entry_bar, current position]
        const risk = Math.abs(t.entry_price - t.sl);
        let mfeRaw = 0, maeRaw = 0;
        for (let i = t.entry_bar; i <= Math.min(effectiveExitBar, candles.length - 1); i++) {
          const c = candles[i];
          if (isLong) {
            mfeRaw = Math.max(mfeRaw, c.h - t.entry_price);
            maeRaw = Math.max(maeRaw, t.entry_price - c.l);
          } else {
            mfeRaw = Math.max(mfeRaw, t.entry_price - c.l);
            maeRaw = Math.max(maeRaw, c.h - t.entry_price);
          }
        }
        const mfe = risk > 0 ? Math.round((mfeRaw / risk) * 100) / 100 : 0;
        const mae = risk > 0 ? Math.round((maeRaw / risk) * 100) / 100 : 0;

        return { ...t, is_open: isOpen, live_exit, live_pnl, live_pips, mfe, mae };
      });
  });

  liveStats = computed(() => {
    const trades = this.completedTrades();
    if (trades.length === 0) {
      return { trades: 0, won: 0, lost: 0, winRate: 0, pnl: 0, pf: 0, maxDD: 0 };
    }
    const won = trades.filter(t => t.pnl > 0);
    const lost = trades.filter(t => t.pnl <= 0);
    const totalProfit = won.reduce((s, t) => s + t.pnl, 0);
    const totalLoss = Math.abs(lost.reduce((s, t) => s + t.pnl, 0));
    return {
      trades: trades.length,
      won: won.length,
      lost: lost.length,
      winRate: trades.length > 0 ? Math.round((won.length / trades.length) * 100) : 0,
      pnl: Math.round(trades.reduce((s, t) => s + t.pnl, 0) * 100) / 100,
      pf: totalLoss > 0 ? Math.round((totalProfit / totalLoss) * 100) / 100 : 0,
      maxDD: 0,
    };
  });

  canRun = computed(() =>
    this.selectedSymbol().length > 0 &&
    this.strategy().length > 0 &&
    this.phase() !== 'loading'
  );

  isPlaying = computed(() => this.phase() === 'playing');
  isPaused = computed(() => this.phase() === 'paused');
  hasResult = computed(() => this.simResult() !== null);

  /** Pre-computed chart candles (full set, converted once) */
  private chartCandles: { time: Time; open: number; high: number; low: number; close: number }[] = [];
  private chartVolumes: { time: Time; value: number; color: string }[] = [];

  /** Trade connector line series (entry→exit dashed lines) */
  private tradeLines: ISeriesApi<'Line'>[] = [];

  ngOnInit(): void {
    this.api.getSimulatorConfig().subscribe({
      next: (cfg) => {
        this.config.set(cfg);
        this._applyDefaults(cfg);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });

    this.api.getPines().subscribe({
      next: (pines) => this.pines.set(pines),
    });
  }

  ngOnDestroy(): void {
    this.stopPlayback();
    this._clearTradeLines();
    this.chartManager.destroy();
  }

  // ── Navigation ─────────────────────────────────────────

  backToConfig(): void {
    this.stopPlayback();
    this._clearTradeLines();
    this.simResult.set(null);
    this.currentBar.set(0);
    this.chartCandles = [];
    this.chartVolumes = [];
    this.chartManager.destroy();
    this.phase.set('config');
  }

  // ── Symbol ──────────────────────────────────────────────

  selectSymbol(symbol: string): void {
    this.selectedSymbol.set(symbol);
  }

  // ── Strategy ────────────────────────────────────────────

  onStrategyChange(filename: string): void {
    this.strategy.set(filename);
    if (!filename) {
      this.pineDetail.set(null);
      this.strategyInputs.set({});
      return;
    }
    const pine = this.pines().find(p => p.filename === filename.replace('.py', '.pine'));
    if (pine) {
      this.api.getPine(pine.path).subscribe({
        next: (detail) => {
          this.pineDetail.set(detail);
          const defaults: Record<string, unknown> = {};
          for (const inp of detail.inputs) {
            defaults[inp.key] = inp.value;
          }
          this.strategyInputs.set(defaults);
        },
      });
    }
  }

  onInputChange(key: string, value: unknown): void {
    this.strategyInputs.update(prev => ({ ...prev, [key]: value }));
  }

  resetInputs(): void {
    const detail = this.pineDetail();
    if (!detail) return;
    const defaults: Record<string, unknown> = {};
    for (const inp of detail.inputs) {
      defaults[inp.key] = inp.default;
    }
    this.strategyInputs.set(defaults);
  }

  // ── Run ─────────────────────────────────────────────────

  runSimulation(): void {
    if (!this.canRun()) return;

    this.phase.set('loading');
    this.errorMsg.set('');
    this.simResult.set(null);
    this.currentBar.set(0);

    this.api.runSimulator({
      source: this.source(),
      symbol: this.selectedSymbol(),
      strategy: this.strategy(),
      period: this.period(),
      count: this.count(),
      capital: this.capital(),
      risk_pct: this.riskPct() / 100,
      max_trades: this.maxTrades(),
      session: this.session(),
      use_cache: this.useCache(),
      strategy_inputs: this.strategyInputs(),
    }).subscribe({
      next: (result) => {
        this.simResult.set(result);
        this.phase.set('ready');
        this._initChart(result);
      },
      error: (err) => {
        this.errorMsg.set(err?.error?.detail ?? 'Simulation failed');
        this.phase.set('config');
      },
    });
  }

  // ── Playback controls ──────────────────────────────────

  play(): void {
    const result = this.simResult();
    if (!result) return;

    this.phase.set('playing');
    this.playTimer = setInterval(() => {
      const next = this.currentBar() + 1;
      if (next >= result.candles.length) {
        this.stopPlayback();
        this.phase.set('done');
        this._updateChartToBar(result.candles.length - 1);
        this.cdr.markForCheck();
        return;
      }
      this.currentBar.set(next);
      this._updateChartToBar(next);
      this.cdr.markForCheck();
    }, this.speed());
  }

  pause(): void {
    this.stopPlayback();
    this.phase.set('paused');
  }

  stop(): void {
    this.stopPlayback();
    this.currentBar.set(0);
    this.phase.set('ready');
    const result = this.simResult();
    if (result) this._updateChartToBar(0);
  }

  stepForward(): void {
    const result = this.simResult();
    if (!result) return;
    const next = Math.min(this.currentBar() + 1, result.candles.length - 1);
    this.currentBar.set(next);
    this.phase.set('paused');
    this._updateChartToBar(next);
  }

  stepBack(): void {
    const next = Math.max(this.currentBar() - 1, 0);
    this.currentBar.set(next);
    this.phase.set('paused');
    this._updateChartToBar(next);
  }

  runAll(): void {
    const result = this.simResult();
    if (!result) return;
    this.stopPlayback();
    this.currentBar.set(result.candles.length - 1);
    this.phase.set('done');
    this._updateChartToBar(result.candles.length - 1);
  }

  onSpeedChange(value: number): void {
    this.speed.set(value);
    if (this.playTimer) {
      this.stopPlayback();
      this.play();
    }
  }

  goToTrade(trade: SimulatorTrade): void {
    this.currentBar.set(trade.entry_bar);
    this._updateChartToBar(trade.entry_bar);
  }

  private stopPlayback(): void {
    if (this.playTimer) {
      clearInterval(this.playTimer);
      this.playTimer = null;
    }
  }

  // ── Chart ───────────────────────────────────────────────

  private _initChart(result: SimulatorRunResponse): void {
    // Pre-compute all chart data once
    this.chartCandles = result.candles.map(c => ({
      time: this.chartManager.toChartTime(c.t),
      open: c.o, high: c.h, low: c.l, close: c.c,
    }));
    this.chartVolumes = result.candles.map(c => ({
      time: this.chartManager.toChartTime(c.t),
      value: c.v,
      color: c.c >= c.o ? 'rgba(34,197,94,0.35)' : 'rgba(239,68,68,0.35)',
    }));

    setTimeout(() => {
      const el = this.chartContainer()?.nativeElement;
      if (!el) return;

      this.chartManager.destroy();
      this.chartManager = new ChartManager();
      this.chartManager.create(el);

      // Show first candle so chart is not empty
      this._updateChartToBar(0);
    });
  }

  private _updateChartToBar(barIdx: number): void {
    const result = this.simResult();
    if (!result) return;

    const series = this.chartManager.getSeries();
    if (!series) return;

    // Progressive candles: show only up to current bar
    const sliceEnd = barIdx + 1;
    const candleSlice = this.chartCandles.slice(0, sliceEnd);
    (series as unknown as { setData(d: unknown[]): void }).setData(candleSlice);

    // Progressive volume
    const volSeries = this.chartManager['volumeSeries'] as { setData(d: unknown[]): void } | null;
    if (volSeries) {
      const volSlice = this.chartVolumes.slice(0, sliceEnd);
      volSeries.setData(volSlice);
    } else {
      const chart = this.chartManager.getChart();
      if (chart && this.chartVolumes.some(v => v.value > 0)) {
        const vs = (chart as unknown as { addHistogramSeries(o: unknown): { setData(d: unknown[]): void } })
          .addHistogramSeries({ priceFormat: { type: 'volume' }, priceScaleId: 'volume' });
        (chart as unknown as { priceScale(id: string): { applyOptions(o: unknown): void } })
          .priceScale('volume').applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } });
        (this.chartManager as unknown as { volumeSeries: unknown }).volumeSeries = vs;
        vs.setData(this.chartVolumes.slice(0, sliceEnd));
      }
    }

    // Clear candle series markers
    (series as unknown as { setMarkers(m: SeriesMarker<Time>[]): void }).setMarkers([]);

    // Trade lines: entry→exit connectors (TradeViewer style)
    this._clearTradeLines();
    const chart = this.chartManager.getChart();
    if (!chart) return;

    for (const trade of result.trades) {
      if (trade.entry_bar > barIdx) continue;

      const isLong = trade.dir === 'LONG';
      const entryCandle = this.chartCandles[trade.entry_bar];
      if (!entryCandle) continue;

      const isOpen = trade.exit_bar === null || trade.exit_bar > barIdx;
      const exitBarIdx = isOpen ? barIdx : trade.exit_bar!;
      const exitCandle = this.chartCandles[exitBarIdx];
      if (!exitCandle) continue;

      const exitPrice = isOpen
        ? this.chartCandles[barIdx]?.close ?? trade.entry_price
        : trade.exit_price!;

      // Ensure strictly ascending time for line series
      let exitTime = exitCandle.time;
      if ((exitTime as number) <= (entryCandle.time as number)) {
        exitTime = ((entryCandle.time as number) + 1) as Time;
      }

      // White dashed connector line
      const line = chart.addLineSeries({
        color: '#ffffff',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        crosshairMarkerVisible: false,
        lastValueVisible: false,
        priceLineVisible: false,
      });
      line.setData([
        { time: entryCandle.time, value: trade.entry_price },
        { time: exitTime, value: exitPrice },
      ]);

      // Arrow markers on the line series
      const entryColor = isLong ? '#3b82f6' : '#ef4444';
      const exitColor = isLong ? '#ef4444' : '#3b82f6';
      const markers: SeriesMarker<Time>[] = [
        {
          time: entryCandle.time,
          position: isLong ? 'belowBar' : 'aboveBar',
          shape: isLong ? 'arrowUp' : 'arrowDown',
          color: entryColor,
          text: `#${trade.id}`,
        },
      ];

      // Exit arrow only when trade is closed
      if (!isOpen) {
        markers.push({
          time: exitTime,
          position: isLong ? 'aboveBar' : 'belowBar',
          shape: isLong ? 'arrowDown' : 'arrowUp',
          color: exitColor,
          text: '',
        });
      }

      markers.sort((a, b) => (a.time as number) - (b.time as number));
      line.setMarkers(markers);
      this.tradeLines.push(line);
    }

    // Scroll behavior: fit on first bars, scroll on subsequent
    if (chart) {
      if (barIdx <= 1) {
        chart.timeScale().fitContent();
      } else {
        chart.timeScale().scrollToRealTime();
      }
    }
  }

  /** Remove all trade connector line series */
  private _clearTradeLines(): void {
    const chart = this.chartManager.getChart();
    if (!chart) return;
    for (const s of this.tradeLines) {
      try { chart.removeSeries(s); } catch { /* already removed */ }
    }
    this.tradeLines = [];
  }

  // ── Defaults ────────────────────────────────────────────

  private _applyDefaults(cfg: SimulatorConfigResponse): void {
    const d = cfg.defaults;
    this.source.set((d['source'] as string) ?? 'etoro');
    this.period.set((d['period'] as string) ?? '1H');
    this.count.set((d['count'] as number) ?? 1000);
    this.capital.set((d['capital'] as number) ?? 10_000);
    this.riskPct.set(((d['risk_pct'] as number) ?? 0.01) * 100);
    this.maxTrades.set((d['max_trades'] as number) ?? 3);
    this.session.set((d['session'] as string) ?? 'always');
    this.useCache.set((d['use_cache'] as boolean) ?? true);
  }

  // ── Template helpers ────────────────────────────────────

  protected readonly Math = Math;

  protected inputTrackFn(_: number, inp: PineInputMeta): string {
    return inp.key;
  }
}

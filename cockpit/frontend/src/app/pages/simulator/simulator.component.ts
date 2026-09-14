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
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSliderModule } from '@angular/material/slider';
import { MatTooltipModule } from '@angular/material/tooltip';
import { FormsModule } from '@angular/forms';
import { DecimalPipe, UpperCasePipe } from '@angular/common';
import { RouterLink, ActivatedRoute, Router } from '@angular/router';
import {
  ApiService,
} from '../../core/api.service';
import {
  SimulatorConfigResponse,
  SimulatorRunResponse,
  SimulatorTrade,
  SimulatorPhase,
  LiveSimulatorTrade,
  ManualTrade,
  TradeOrder,
} from './models/simulator.models';
import { PineFileInfo, PineDetail, PineInputMeta } from '../pines/models/pine.models';
import { ChartManager } from '../logs/trade-viewer/services/chart-manager';
import { DrawingManager } from '../logs/trade-viewer/services/drawing-manager';
import { PineEvaluatorService } from '../logs/trade-viewer/services/pine-evaluator.service';
import { DrawingToolType, PineArtifacts, PineInput, RawCandle } from '../logs/trade-viewer/models/trade-viewer.models';
import { TvToolbarComponent } from '../logs/trade-viewer/components/toolbar.component';
import { TvObjectsPanelComponent } from '../logs/trade-viewer/components/objects-panel.component';
import { TvSelectionToolbarComponent } from '../logs/trade-viewer/components/selection-toolbar.component';
import { TvDrawingSettingsComponent } from '../logs/trade-viewer/components/drawing-settings.component';
import { PineInputEditorComponent } from '../../shared/components/pine-input-editor/pine-input-editor.component';
import { TradePanelComponent } from './components/trade-panel/trade-panel.component';

import {
  Time,
  SeriesMarker,
  LineStyle,
  ISeriesApi,
  IPriceLine,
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
    DecimalPipe,
    UpperCasePipe,
    MatIconModule,
    MatButtonModule,
    MatProgressBarModule,
    MatSliderModule,
    MatTooltipModule,
    TradePanelComponent,
    TvToolbarComponent,
    TvObjectsPanelComponent,
    TvSelectionToolbarComponent,
    TvDrawingSettingsComponent,
    PineInputEditorComponent,
    RouterLink,
  ],
  templateUrl: './simulator.component.html',
  styleUrl: './simulator.component.scss',
})
export class SimulatorComponent implements OnInit, OnDestroy {
  private readonly api = inject(ApiService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly pineEvaluator = inject(PineEvaluatorService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  // Chart
  private chartManager = new ChartManager();
  readonly chartContainer = viewChild<ElementRef<HTMLDivElement>>('chartContainer');
  readonly drawingCanvas = viewChild<ElementRef<HTMLCanvasElement>>('drawingCanvas');

  // Drawing tools
  private drawingManager = new DrawingManager();
  readonly activeTool = this.drawingManager.activeTool;
  readonly selectedDrawingId = this.drawingManager.selectedId;
  readonly drawings = this.drawingManager.drawings;
  readonly magnetActive = this.drawingManager.magnetActive;
  readonly drawingCursor = this.drawingManager.cursorStyle;
  readonly chartLocked = signal(false);
  readonly settingsOpen = signal(false);
  readonly selectedDrawing = computed(() => {
    const id = this.selectedDrawingId();
    return id ? this.drawingManager.getSelectedDrawing() : null;
  });
  readonly selectionBounds = computed(() => {
    const id = this.selectedDrawingId();
    return id ? this.drawingManager.getDrawingScreenBounds(id) : null;
  });
  readonly selectionAnchorX = computed(() => this.selectionBounds()?.x ?? 0);
  readonly selectionAnchorY = computed(() => this.selectionBounds()?.y ?? 0);

  // Pine indicator overlay
  readonly pineArtifacts = signal<PineArtifacts | null>(null);
  readonly pineVisible = signal(true);
  readonly availableIndicators = signal<PineFileInfo[]>([]);
  readonly selectedIndicatorPath = signal<string | null>(null);
  readonly indicatorInputPanelOpen = signal(false);
  readonly indicatorInputs = signal<PineInput[]>([]);
  readonly indicatorInputValues = signal<Record<string, unknown>>({});
  private indicatorJsCache = new Map<string, string>();

  // Keyboard handlers
  private readonly keydownBound = (e: KeyboardEvent) => this._onKeyDown(e);
  private readonly keyupBound = (e: KeyboardEvent) => this._onKeyUp(e);

  // Resize observer
  private resizeObserver: ResizeObserver | null = null;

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
    return this.pines().filter(p => p.kind === 'strategy' && p.variants?.['js']);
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
    const stratClosed = result.trades.filter(t => t.exit_bar !== null && t.exit_bar <= bar);
    const manualClosed = this.manualTrades().filter(mt => mt.status !== 'open');
    return [...stratClosed, ...manualClosed];
  });

  visibleTrades = computed((): LiveSimulatorTrade[] => {
    const result = this.simResult();
    if (!result) return [];
    const bar = this.currentBar();
    const candles = result.candles;

    // Strategy trades
    const stratTrades: LiveSimulatorTrade[] = result.trades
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

    // Manual trades → same LiveSimulatorTrade shape
    const manualLive: LiveSimulatorTrade[] = this.manualTrades()
      .filter(mt => mt.entry_bar <= bar)
      .map(mt => {
        const isOpen = mt.status === 'open';
        const effectiveExitBar = isOpen ? bar : mt.exit_bar!;
        const currentClose = candles[bar]?.c ?? mt.entry_price;
        const isLong = mt.dir === 'LONG';

        let live_exit: number | null;
        let live_pnl: number;
        let live_pips: number;

        if (isOpen) {
          live_exit = currentClose;
          const diff = isLong ? currentClose - mt.entry_price : mt.entry_price - currentClose;
          live_pnl = Math.round(diff * 100) / 100;
          live_pips = Math.round(diff * 10) / 10;
        } else {
          live_exit = mt.exit_price;
          live_pnl = mt.pnl;
          live_pips = mt.pips;
        }

        const risk = Math.abs(mt.entry_price - mt.sl);
        let mfeRaw = 0, maeRaw = 0;
        for (let i = mt.entry_bar; i <= Math.min(effectiveExitBar, candles.length - 1); i++) {
          const c = candles[i];
          if (isLong) {
            mfeRaw = Math.max(mfeRaw, c.h - mt.entry_price);
            maeRaw = Math.max(maeRaw, mt.entry_price - c.l);
          } else {
            mfeRaw = Math.max(mfeRaw, mt.entry_price - c.l);
            maeRaw = Math.max(maeRaw, c.h - mt.entry_price);
          }
        }
        const mfe = risk > 0 ? Math.round((mfeRaw / risk) * 100) / 100 : 0;
        const mae = risk > 0 ? Math.round((maeRaw / risk) * 100) / 100 : 0;

        return {
          id: mt.id,
          dir: mt.dir,
          entry_bar: mt.entry_bar,
          exit_bar: mt.exit_bar,
          entry_price: mt.entry_price,
          exit_price: mt.exit_price,
          sl: mt.sl,
          tp: mt.tp,
          pnl: mt.pnl,
          pips: mt.pips,
          is_open: isOpen,
          live_exit,
          live_pnl,
          live_pips,
          mfe,
          mae,
        };
      });

    return [...stratTrades, ...manualLive];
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
    this.phase() !== 'loading'
  );

  isManual = computed(() => !this.strategy());

  isPlaying = computed(() => this.phase() === 'playing');
  isPaused = computed(() => this.phase() === 'paused');
  hasResult = computed(() => this.simResult() !== null);
  savedReportId = signal<string | null>(null);

  /** All trades (strategy + manual) for saving as report */
  allTrades = computed(() => {
    const result = this.simResult();
    const stratTrades = (result?.trades ?? []).map(t => ({
      id: t.id, dir: t.dir, entry_bar: t.entry_bar, exit_bar: t.exit_bar,
      entry_price: t.entry_price, exit_price: t.exit_price,
      sl: t.sl, tp: t.tp, pnl: t.pnl, pips: t.pips, status: t.exit_bar != null ? 'closed' : 'open',
      sl_history: [{ bar: t.entry_bar, price: t.sl }],
      tp_history: t.tp != null ? [{ bar: t.entry_bar, price: t.tp }] : [],
    }));
    const manualT = this.manualTrades().map(mt => ({
      id: mt.id, dir: mt.dir, entry_bar: mt.entry_bar, exit_bar: mt.exit_bar,
      entry_price: mt.entry_price, exit_price: mt.exit_price,
      sl: mt.sl, tp: mt.tp, pnl: mt.pnl, pips: mt.pips, status: mt.status,
      sl_history: mt.sl_history,
      tp_history: mt.tp_history,
    }));
    return [...stratTrades, ...manualT];
  });

  /** Pre-computed chart candles (full set, converted once) */
  private chartCandles: { time: Time; open: number; high: number; low: number; close: number }[] = [];
  private chartVolumes: { time: Time; value: number; color: string }[] = [];

  /** Trade connector line series (entry→exit dashed lines) */
  private tradeLines: ISeriesApi<'Line'>[] = [];

  // ── Manual Trading ──────────────────────────────────────
  showTradePanel = signal(false);
  manualTrades = signal<ManualTrade[]>([]);
  visiblePriceRange = signal<{ high: number; low: number } | null>(null);
  private manualTradeCounter = 0;

  /** Price lines for pending trade config (SL/TP/Entry) */
  private entryPriceLine: IPriceLine | null = null;
  private slPriceLine: IPriceLine | null = null;
  private tpPriceLine: IPriceLine | null = null;

  /** Price lines for open manual trades */
  private openTradeLines: { tradeId: number; sl: IPriceLine | null; tp: IPriceLine | null; entry: IPriceLine | null }[] = [];

  /** Saved panel position for persistence across show/hide */
  private panelPos: { left: string; top: string } | null = null;

  /** Drag state */
  private dragging: 'sl' | 'tp' | null = null;
  private draggingTradeId: number | null = null; // null = pending panel, number = open trade ID
  private dragBound = {
    mousedown: (e: MouseEvent) => this._onDragStart(e),
    mousemove: (e: MouseEvent) => this._onDragMove(e),
    mouseup: () => this._onDragEnd(),
  };

  readonly tradePanelRef = viewChild<TradePanelComponent>('tradePanel');

  ngOnInit(): void {
    // The Simulator page is now chart-only. Configuration lives on /tester.
    // If the user reached /simulator without the wizard handoff, send them there.
    if (this.route.snapshot.queryParamMap.get('autorun') !== '1') {
      this.router.navigate(['/tester'], { replaceUrl: true });
      return;
    }

    this.api.getSimulatorConfig().subscribe({
      next: (cfg) => {
        this.config.set(cfg);
        this._applyDefaults(cfg);
        const autoRun = this._applyQueryParamPrefill();
        this.loading.set(false);
        if (autoRun && this.canRun()) {
          // Delay to allow change detection to settle the chart container view.
          queueMicrotask(() => this.runSimulation());
        }
      },
      error: (err) => {
        this.errorMsg.set(err?.message ?? 'Could not connect to backend. Is the cockpit server running?');
        this.loading.set(false);
      },
    });

    this.api.getPines().subscribe({
      next: (pines) => {
        this.pines.set(pines);
        this.availableIndicators.set(pines.filter(p => p.kind === 'indicator'));
      },
    });

    document.addEventListener('keydown', this.keydownBound);
    document.addEventListener('keyup', this.keyupBound);
  }

  ngOnDestroy(): void {
    this.stopPlayback();
    this._clearTradeLines();
    this._clearPendingPriceLines();
    this._detachDragListeners();
    this.drawingManager.detach();
    this.resizeObserver?.disconnect();
    this.chartManager.destroy();
    document.removeEventListener('keydown', this.keydownBound);
    document.removeEventListener('keyup', this.keyupBound);
  }

  // ── Navigation ─────────────────────────────────────────

  backToConfig(): void {
    // Configuration lives on /tester; go back to the wizard.
    this.router.navigate(['/tester']);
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
    const pine = this.pines().find(p => p.filename === filename.replace('.js', '.pine'));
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

    this.stopPlayback();
    this.phase.set('loading');
    this.errorMsg.set('');
    this.simResult.set(null);
    this.currentBar.set(0);
    this.savedReportId.set(null);
    this.manualTrades.set([]);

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
        const msg = err?.error?.error
          ?? err?.error?.detail
          ?? err?.message
          ?? 'Simulation failed';
        this.errorMsg.set(msg);
        this.phase.set('config');
      },
    });
  }

  // ── Playback controls ──────────────────────────────────

  play(): void {
    const result = this.simResult();
    if (!result) return;

    this.stopPlayback();
    this.phase.set('playing');
    this.playTimer = setInterval(() => {
      const next = this.currentBar() + 1;
      if (next >= result.candles.length) {
        this.stopPlayback();
        this.phase.set('done');
        this._updateChartToBar(result.candles.length - 1);
        this._checkManualTradeExits(result.candles.length - 1);
        this.cdr.markForCheck();
        return;
      }
      this.currentBar.set(next);
      this._updateChartToBar(next);
      this._checkManualTradeExits(next);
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
    this._checkManualTradeExits(next);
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
    const lastBar = result.candles.length - 1;
    // Check all bars for manual trade exits
    for (let i = this.currentBar(); i <= lastBar; i++) {
      this._checkManualTradeExits(i);
    }
    this.currentBar.set(lastBar);
    this.phase.set('done');
    this._updateChartToBar(lastBar);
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
      const canvas = this.drawingCanvas()?.nativeElement;
      if (!el) return;

      this.drawingManager.detach();
      this.resizeObserver?.disconnect();
      this.chartManager.destroy();
      this.chartManager = new ChartManager();
      this.chartManager.create(el);

      // Attach drawing manager
      const chart = this.chartManager.getChart();
      const series = this.chartManager.getSeries();
      if (chart && series && canvas) {
        this.drawingManager.attach(chart, series, canvas, this.chartCandles);
        this.drawingManager.setTradeIndex(0);
      }

      // Resize observer
      this.resizeObserver = new ResizeObserver(entries => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          this.chartManager.resize(width, height);
          this.drawingManager.resizeCanvas();
        }
      });
      this.resizeObserver.observe(el);

      // Show first candle so chart is not empty
      this._updateChartToBar(0);

      // Evaluate pine indicator if selected
      this._evaluateIndicator();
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

    // Manual trade connector lines
    for (const mt of this.manualTrades()) {
      if (mt.entry_bar > barIdx) continue;

      const isLong = mt.dir === 'LONG';
      const entryCandle = this.chartCandles[mt.entry_bar];
      if (!entryCandle) continue;

      // Treat as visually open if still open OR exit hasn't been reached yet
      const isVisuallyOpen = mt.status === 'open' || (mt.exit_bar !== null && mt.exit_bar > barIdx);
      const exitBarIdx = isVisuallyOpen ? barIdx : mt.exit_bar!;
      const exitCandle = this.chartCandles[exitBarIdx];
      if (!exitCandle) continue;

      const exitPrice = isVisuallyOpen
        ? this.chartCandles[barIdx]?.close ?? mt.entry_price
        : mt.exit_price!;

      let exitTime = exitCandle.time;
      if ((exitTime as number) <= (entryCandle.time as number)) {
        exitTime = ((entryCandle.time as number) + 1) as Time;
      }

      const line = chart.addLineSeries({
        color: '#ffffff',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        crosshairMarkerVisible: false,
        lastValueVisible: false,
        priceLineVisible: false,
      });
      line.setData([
        { time: entryCandle.time, value: mt.entry_price },
        { time: exitTime, value: exitPrice },
      ]);

      const entryColor = isLong ? '#3b82f6' : '#ef4444';
      const exitColor = isLong ? '#ef4444' : '#3b82f6';
      const mMarkers: SeriesMarker<Time>[] = [
        {
          time: entryCandle.time,
          position: isLong ? 'belowBar' : 'aboveBar',
          shape: isLong ? 'arrowUp' : 'arrowDown',
          color: entryColor,
          text: `#${mt.id - 1000}M`,
        },
      ];

      if (!isVisuallyOpen) {
        mMarkers.push({
          time: exitTime,
          position: isLong ? 'aboveBar' : 'belowBar',
          shape: isLong ? 'arrowDown' : 'arrowUp',
          color: exitColor,
          text: '',
        });
      }

      mMarkers.sort((a, b) => (a.time as number) - (b.time as number));
      line.setMarkers(mMarkers);
      this.tradeLines.push(line);
    }

    // Update open trade price lines (SL/TP/Entry for active manual trades)
    this._updateOpenTradePriceLines();

    // Scroll behavior: ensure reasonable zoom, then scroll to latest bar
    if (chart) {
      const MIN_VISIBLE_BARS = 50;
      if (sliceEnd < MIN_VISIBLE_BARS) {
        // Few bars → show a fixed logical range so bars aren't zoomed in too much
        chart.timeScale().setVisibleLogicalRange({ from: -2, to: MIN_VISIBLE_BARS });
      } else {
        chart.timeScale().scrollToRealTime();
      }
    }

    // Update drawing canvas candles + redraw
    this.drawingManager.setCandles(this.chartCandles.slice(0, sliceEnd));

    // Re-evaluate pine indicator with progressive candles
    this._evaluateIndicator();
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

  // ── Manual Trading ──────────────────────────────────────

  openTradePanel(): void {
    if (this.isPlaying()) this.pause();
    this.showTradePanel.set(true);
    // Restore saved panel position after DOM renders
    if (this.panelPos) {
      requestAnimationFrame(() => {
        const host = this.tradePanelRef()?.hostEl?.nativeElement;
        if (host) {
          host.style.left = this.panelPos!.left;
          host.style.top = this.panelPos!.top;
          host.style.right = 'unset';
        }
      });
    }
    const candles = this.simResult()?.candles;
    if (!candles) return;
    const price = candles[this.currentBar()]?.c ?? 0;

    // Compute visible price range from recent candles
    const bar = this.currentBar();
    const lookback = Math.min(50, bar + 1);
    let high = -Infinity, low = Infinity;
    for (let i = bar; i > bar - lookback; i--) {
      const c = candles[i];
      if (!c) continue;
      if (c.h > high) high = c.h;
      if (c.l < low) low = c.l;
    }
    this.visiblePriceRange.set(high > low ? { high, low } : null);

    // Entry price line
    this._setEntryPriceLine(price);
  }

  closeTradePanel(): void {
    this._savePanelPos();
    this.showTradePanel.set(false);
    this._clearPendingPriceLines();
    this._detachDragListeners();
  }

  onSlLineChange(price: number | null): void {
    this._setSlPriceLine(price);
  }

  onTpLineChange(price: number | null): void {
    this._setTpPriceLine(price);
  }

  onPlaceTrade(order: TradeOrder): void {
    const result = this.simResult();
    if (!result) return;
    const bar = this.currentBar();
    const candle = result.candles[bar];
    if (!candle) return;

    this.manualTradeCounter++;
    const trade: ManualTrade = {
      id: 1000 + this.manualTradeCounter,
      dir: order.dir,
      entry_bar: bar,
      entry_price: candle.c,
      sl: order.sl,
      tp: order.tp,
      sl_history: [{ bar, price: order.sl }],
      tp_history: order.tp != null ? [{ bar, price: order.tp }] : [],
      exit_bar: null,
      exit_price: null,
      pnl: 0,
      pips: 0,
      status: 'open',
    };

    this.manualTrades.update(trades => [...trades, trade]);
    this._savePanelPos();
    this.showTradePanel.set(false);
    this._clearPendingPriceLines();
    // Keep drag listeners alive for open trade SL/TP editing
    this._updateOpenTradePriceLines();
    this._updateChartToBar(bar);
  }

  closeManualTrade(tradeId: number): void {
    const result = this.simResult();
    if (!result) return;
    const bar = this.currentBar();
    const candle = result.candles[bar];
    if (!candle) return;

    this.manualTrades.update(trades =>
      trades.map(t => {
        if (t.id !== tradeId || t.status !== 'open') return t;
        const isLong = t.dir === 'LONG';
        const diff = isLong ? candle.c - t.entry_price : t.entry_price - candle.c;
        return {
          ...t,
          exit_bar: bar,
          exit_price: candle.c,
          pnl: Math.round(diff * 100) / 100,
          pips: Math.round(diff * 10) / 10,
          status: 'closed_manual' as const,
        };
      }),
    );
    this._updateOpenTradePriceLines();
    this._updateChartToBar(bar);
  }

  promptSaveReport(): void {
    const name = prompt('Report name:');
    if (!name?.trim()) return;

    const result = this.simResult();
    if (!result) return;

    this.api.saveSimulatorReport({
      name: name.trim(),
      symbol: this.selectedSymbol(),
      candles: result.candles,
      trades: this.allTrades(),
      summary: this.liveStats(),
      capital: this.capital(),
    }).subscribe({
      next: (res) => {
        this.savedReportId.set(res.run_id);
        this.cdr.markForCheck();
      },
      error: (err) => {
        alert(`Failed to save report: ${err?.error?.detail ?? err.message}`);
      },
    });
  }

  /** Check manual trades for SL/TP hits on given candle */
  private _checkManualTradeExits(barIdx: number): void {
    const result = this.simResult();
    if (!result) return;
    const candle = result.candles[barIdx];
    if (!candle) return;

    let changed = false;
    const updated = this.manualTrades().map(t => {
      if (t.status !== 'open') return t;
      const isLong = t.dir === 'LONG';

      // SL hit check
      if (isLong && candle.l <= t.sl) {
        changed = true;
        const diff = t.sl - t.entry_price;
        return { ...t, exit_bar: barIdx, exit_price: t.sl, pnl: Math.round(diff * 100) / 100, pips: Math.round(diff * 10) / 10, status: 'closed_sl' as const };
      }
      if (!isLong && candle.h >= t.sl) {
        changed = true;
        const diff = t.entry_price - t.sl;
        return { ...t, exit_bar: barIdx, exit_price: t.sl, pnl: Math.round(diff * 100) / 100, pips: Math.round(diff * 10) / 10, status: 'closed_sl' as const };
      }

      // TP hit check
      if (t.tp !== null) {
        if (isLong && candle.h >= t.tp) {
          changed = true;
          const diff = t.tp - t.entry_price;
          return { ...t, exit_bar: barIdx, exit_price: t.tp, pnl: Math.round(diff * 100) / 100, pips: Math.round(diff * 10) / 10, status: 'closed_tp' as const };
        }
        if (!isLong && candle.l <= t.tp) {
          changed = true;
          const diff = t.entry_price - t.tp;
          return { ...t, exit_bar: barIdx, exit_price: t.tp, pnl: Math.round(diff * 100) / 100, pips: Math.round(diff * 10) / 10, status: 'closed_tp' as const };
        }
      }

      return t;
    });

    if (changed) {
      this.manualTrades.set(updated);
      this._updateOpenTradePriceLines();
    }
  }

  // ── Price Lines ────────────────────────────────────────

  private _setEntryPriceLine(price: number): void {
    this._removeEntryPriceLine();
    const series = this.chartManager.getSeries();
    if (!series) return;
    this.entryPriceLine = (series as { createPriceLine(o: unknown): IPriceLine }).createPriceLine({
      price,
      color: '#3b82f6',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: 'Entry',
    });
    this._attachDragListeners();
  }

  private _setSlPriceLine(price: number | null): void {
    this._removeSlPriceLine();
    if (price === null) return;
    const series = this.chartManager.getSeries();
    if (!series) return;
    const panel = this.tradePanelRef();
    const money = panel ? panel.slMoney() : 0;
    const moneyStr = money !== 0 ? ` ($${money.toFixed(2)})` : '';
    this.slPriceLine = (series as { createPriceLine(o: unknown): IPriceLine }).createPriceLine({
      price,
      color: '#ef4444',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: `SL${moneyStr}`,
    });
  }

  private _setTpPriceLine(price: number | null): void {
    this._removeTpPriceLine();
    if (price === null) return;
    const series = this.chartManager.getSeries();
    if (!series) return;
    const panel = this.tradePanelRef();
    const money = panel ? panel.tpMoney() : 0;
    const moneyStr = money > 0 ? ` (+$${money.toFixed(2)})` : '';
    this.tpPriceLine = (series as { createPriceLine(o: unknown): IPriceLine }).createPriceLine({
      price,
      color: '#22c55e',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      axisLabelVisible: true,
      title: `TP${moneyStr}`,
    });
  }

  private _removeEntryPriceLine(): void {
    if (this.entryPriceLine) {
      const series = this.chartManager.getSeries();
      if (series) (series as { removePriceLine(l: IPriceLine): void }).removePriceLine(this.entryPriceLine);
      this.entryPriceLine = null;
    }
  }

  private _removeSlPriceLine(): void {
    if (this.slPriceLine) {
      const series = this.chartManager.getSeries();
      if (series) (series as { removePriceLine(l: IPriceLine): void }).removePriceLine(this.slPriceLine);
      this.slPriceLine = null;
    }
  }

  private _removeTpPriceLine(): void {
    if (this.tpPriceLine) {
      const series = this.chartManager.getSeries();
      if (series) (series as { removePriceLine(l: IPriceLine): void }).removePriceLine(this.tpPriceLine);
      this.tpPriceLine = null;
    }
  }

  private _clearPendingPriceLines(): void {
    this._removeEntryPriceLine();
    this._removeSlPriceLine();
    this._removeTpPriceLine();
  }

  /** Update price lines for currently open manual trades */
  private _updateOpenTradePriceLines(): void {
    // Remove old
    const series = this.chartManager.getSeries();
    if (series) {
      for (const ref of this.openTradeLines) {
        if (ref.sl) try { (series as { removePriceLine(l: IPriceLine): void }).removePriceLine(ref.sl); } catch {}
        if (ref.tp) try { (series as { removePriceLine(l: IPriceLine): void }).removePriceLine(ref.tp); } catch {}
        if (ref.entry) try { (series as { removePriceLine(l: IPriceLine): void }).removePriceLine(ref.entry); } catch {}
      }
    }
    this.openTradeLines = [];

    if (!series) return;
    const createPL = series as { createPriceLine(o: unknown): IPriceLine };
    const hasOpenTrades = this.manualTrades().some(t => t.status === 'open');
    for (const t of this.manualTrades()) {
      if (t.status !== 'open') continue;
      const entry = createPL.createPriceLine({ price: t.entry_price, color: '#3b82f6', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: '' });
      const sl = createPL.createPriceLine({ price: t.sl, color: '#ef4444', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: `SL #${t.id - 1000}` });
      const tp = t.tp !== null
        ? createPL.createPriceLine({ price: t.tp, color: '#22c55e', lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: `TP #${t.id - 1000}` })
        : null;
      this.openTradeLines.push({ tradeId: t.id, sl, tp, entry });
    }

    // Keep drag listeners alive when open trades exist (for SL/TP editing)
    if (hasOpenTrades) this._attachDragListeners();
  }

  // ── Drag SL/TP Lines ──────────────────────────────────

  private _savePanelPos(): void {
    const host = this.tradePanelRef()?.hostEl?.nativeElement;
    if (host && host.style.left) {
      this.panelPos = { left: host.style.left, top: host.style.top };
    }
  }

  private _attachDragListeners(): void {
    const el = this.chartContainer()?.nativeElement;
    if (!el) return;
    // Use capture phase to intercept before lightweight-charts handles mouse events
    el.addEventListener('mousedown', this.dragBound.mousedown, true);
  }

  private _detachDragListeners(): void {
    const el = this.chartContainer()?.nativeElement;
    if (!el) return;
    el.removeEventListener('mousedown', this.dragBound.mousedown, true);
    document.removeEventListener('mousemove', this.dragBound.mousemove);
    document.removeEventListener('mouseup', this.dragBound.mouseup);
  }

  private _onDragStart(e: MouseEvent): void {
    const series = this.chartManager.getSeries();
    if (!series) return;

    const el = this.chartContainer()?.nativeElement;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const price = (series as { coordinateToPrice(y: number): number }).coordinateToPrice(y);
    if (price == null) return;

    // Use pixel-based threshold (~10px) converted to price distance
    const priceAt10pxAbove = (series as { coordinateToPrice(y: number): number }).coordinateToPrice(y - 10);
    const threshold = priceAt10pxAbove != null ? Math.abs(priceAt10pxAbove - price) : Math.abs(price) * 0.002;

    // Collect all candidate SL/TP targets (pending panel + open trades)
    const candidates: { type: 'sl' | 'tp'; dist: number; tradeId: number | null }[] = [];

    // Pending panel SL/TP
    if (this.showTradePanel()) {
      const slPrice = this.tradePanelRef()?.slPrice();
      const tpPrice = this.tradePanelRef()?.tpPrice();
      if (slPrice != null) {
        const d = Math.abs(price - slPrice);
        if (d < threshold) candidates.push({ type: 'sl', dist: d, tradeId: null });
      }
      if (tpPrice != null) {
        const d = Math.abs(price - tpPrice);
        if (d < threshold) candidates.push({ type: 'tp', dist: d, tradeId: null });
      }
    }

    // Open trade SL/TP
    for (const t of this.manualTrades()) {
      if (t.status !== 'open') continue;
      const dSl = Math.abs(price - t.sl);
      if (dSl < threshold) candidates.push({ type: 'sl', dist: dSl, tradeId: t.id });
      if (t.tp !== null) {
        const dTp = Math.abs(price - t.tp);
        if (dTp < threshold) candidates.push({ type: 'tp', dist: dTp, tradeId: t.id });
      }
    }

    if (candidates.length === 0) return; // Let chart handle event

    // Pick nearest
    candidates.sort((a, b) => a.dist - b.dist);
    this.dragging = candidates[0].type;
    this.draggingTradeId = candidates[0].tradeId;

    // Block chart from panning when dragging SL/TP
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    el.style.cursor = 'ns-resize';
    document.addEventListener('mousemove', this.dragBound.mousemove);
    document.addEventListener('mouseup', this.dragBound.mouseup);
  }

  private _onDragMove(e: MouseEvent): void {
    if (!this.dragging) return;
    const series = this.chartManager.getSeries();
    if (!series) return;
    const el = this.chartContainer()?.nativeElement;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const y = e.clientY - rect.top;
    const price = (series as { coordinateToPrice(y: number): number }).coordinateToPrice(y);
    if (price == null) return;

    const rounded = Math.round(price * 100000) / 100000;

    if (this.draggingTradeId !== null) {
      // Dragging an open trade's SL/TP
      this.manualTrades.update(trades =>
        trades.map(t => {
          if (t.id !== this.draggingTradeId) return t;
          return this.dragging === 'sl'
            ? { ...t, sl: rounded }
            : { ...t, tp: rounded };
        }),
      );
      this._updateOpenTradePriceLines();
    } else {
      // Dragging pending panel SL/TP
      const panel = this.tradePanelRef();
      if (!panel) return;

      if (this.dragging === 'sl') {
        panel.updateSlFromDrag(rounded);
        this._setSlPriceLine(price);
        // TP money depends on lot size which depends on SL distance — refresh TP line title
        if (panel.tpEnabled()) this._setTpPriceLine(panel.tpPrice());
      } else if (this.dragging === 'tp') {
        panel.updateTpFromDrag(rounded);
        this._setTpPriceLine(price);
      }
    }
    this.cdr.markForCheck();
  }

  private _onDragEnd(): void {
    // Record SL/TP move in history for open trade
    if (this.draggingTradeId !== null && this.dragging) {
      const bar = this.currentBar();
      const field = this.dragging;
      this.manualTrades.update(trades =>
        trades.map(t => {
          if (t.id !== this.draggingTradeId) return t;
          if (field === 'sl') {
            return { ...t, sl_history: [...t.sl_history, { bar, price: t.sl }] };
          } else {
            return t.tp != null
              ? { ...t, tp_history: [...t.tp_history, { bar, price: t.tp }] }
              : t;
          }
        }),
      );
    }
    this.dragging = null;
    this.draggingTradeId = null;
    const el = this.chartContainer()?.nativeElement;
    if (el) el.style.cursor = '';
    document.removeEventListener('mousemove', this.dragBound.mousemove);
    document.removeEventListener('mouseup', this.dragBound.mouseup);
  }

  // ── Keyboard ─────────────────────────────────────────────

  private _onKeyDown(e: KeyboardEvent): void {
    if (this.phase() === 'config' || this.phase() === 'loading') return;

    if (e.key === 'Control') {
      this.drawingManager.magnetActive.set(true);
      this.drawingManager.scheduleRedraw();
      return;
    }

    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    if (e.ctrlKey && e.shiftKey && e.key === 'Z') {
      e.preventDefault();
      this.onRedo();
      return;
    }
    if (e.ctrlKey && e.key === 'z') {
      e.preventDefault();
      this.onUndo();
      return;
    }
    if (e.key === 'Delete' && this.selectedDrawingId()) {
      e.preventDefault();
      this.onDrawingDelete(this.selectedDrawingId()!);
      return;
    }
    if (e.key === 'Escape') {
      if (this.settingsOpen()) {
        this.settingsOpen.set(false);
      } else if (this.selectedDrawingId()) {
        this.drawingManager.selectDrawing(null);
      } else if (this.activeTool()) {
        this.drawingManager.setTool(null);
      }
      return;
    }

    const toolKeys: Record<string, DrawingToolType> = {
      '1': 'hline', '2': 'box', '3': 'trendline',
      '4': 'metric', '5': 'long_op', '6': 'short_op',
    };
    if (toolKeys[e.key] && !e.ctrlKey && !e.altKey) {
      this.onToolSelect(toolKeys[e.key]);
    }
  }

  private _onKeyUp(e: KeyboardEvent): void {
    if (e.key === 'Control') {
      this.drawingManager.magnetActive.set(false);
      this.drawingManager.magnetSnap.set(null);
      this.drawingManager.scheduleRedraw();
    }
  }

  // ── Drawing Tools ────────────────────────────────────────

  onToolSelect(tool: DrawingToolType): void {
    const current = this.activeTool();
    this.drawingManager.setTool(current === tool ? null : tool);
  }

  onUndo(): void { this.drawingManager.undo(); }
  onRedo(): void { this.drawingManager.redo(); }
  onClearDrawings(): void { this.drawingManager.clearAll(); }
  onMagnetToggle(): void { this.magnetActive.update(v => !v); }
  onResetScale(): void { this.chartManager.resetScale(); }
  onLockToggle(): void {
    const locked = !this.chartLocked();
    this.chartLocked.set(locked);
    this.chartManager.setLocked(locked);
  }

  onDrawingSelect(id: string): void { this.drawingManager.selectDrawing(id); }
  onDrawingToggle(id: string): void { this.drawingManager.toggleVisibility(id); }
  onDrawingToggleAll(visible: boolean): void { this.drawingManager.toggleAllVisibility(visible); }
  onDrawingDelete(id: string): void { this.drawingManager.deleteDrawing(id); }

  onSelColorChange(color: string): void {
    const id = this.selectedDrawingId();
    if (id) this.drawingManager.updateDrawing(id, { style: { color } as any });
  }

  onSelLineWidthChange(w: number): void {
    const id = this.selectedDrawingId();
    if (id) this.drawingManager.updateDrawing(id, { style: { lineWidth: w } as any });
  }

  onSelLineStyleChange(s: 'solid' | 'dashed' | 'dotted'): void {
    const id = this.selectedDrawingId();
    if (id) this.drawingManager.updateDrawing(id, { style: { lineStyle: s } as any });
  }

  onSelLock(): void {
    const d = this.selectedDrawing();
    if (d) this.drawingManager.updateDrawing(d.id, { locked: !d.locked });
  }

  onSelVisibility(): void {
    const d = this.selectedDrawing();
    if (d) this.drawingManager.updateDrawing(d.id, { visible: !d.visible });
  }

  onSelDelete(): void {
    const id = this.selectedDrawingId();
    if (id) this.drawingManager.deleteDrawing(id);
    this.settingsOpen.set(false);
  }

  onOpenSettings(): void { this.settingsOpen.set(true); }
  onCloseSettings(): void { this.settingsOpen.set(false); }

  onSettingsFieldChange(ev: { key: string; value: unknown }): void {
    const id = this.selectedDrawingId();
    if (!id) return;
    const [group, prop] = ev.key.split('.');
    if (group === 'style') {
      this.drawingManager.updateDrawing(id, { style: { [prop]: ev.value } as any });
    } else if (group === 'points') {
      this.drawingManager.updateDrawing(id, { points: { [prop]: ev.value } as any });
    }
  }

  onSettingsNameChange(name: string): void {
    const id = this.selectedDrawingId();
    if (id) this.drawingManager.updateDrawing(id, { name });
  }

  onScreenshot(): void {
    const url = this.chartManager.screenshot();
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = `simulator_${this.selectedSymbol()}_${this.currentBar()}.png`;
    link.click();
  }

  onCanvasMouseDown(event: MouseEvent): void {
    const coords = this._mouseToChartCoords(event);
    if (!coords) return;
    this.drawingManager.handleMouseDown(coords.time, coords.price);
  }

  onCanvasClick(event: MouseEvent): void {
    const coords = this._mouseToChartCoords(event);
    if (!coords) return;
    this.drawingManager.handleClick(coords.time, coords.price);
  }

  onCanvasMouseMove(event: MouseEvent): void {
    const container = this.chartContainer()?.nativeElement;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const rawX = event.clientX - rect.left;
    const rawY = event.clientY - rect.top;
    const time = this.drawingManager.coordToTime(rawX);
    const price = this.drawingManager.coordToPrice(rawY);
    if (time == null || price == null) return;
    this.drawingManager.handleMove(time, price, rawX, rawY);
  }

  onCanvasMouseUp(): void {
    this.drawingManager.handleMouseUp();
  }

  private _mouseToChartCoords(event: MouseEvent): { time: any; price: number } | null {
    const container = this.chartContainer()?.nativeElement;
    if (!container) return null;
    const rect = container.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const time = this.drawingManager.coordToTime(x);
    const price = this.drawingManager.coordToPrice(y);
    if (time == null || price == null) return null;
    return { time, price };
  }

  // ── Pine Indicator ──────────────────────────────────────

  onIndicatorSelect(path: string | null): void {
    if (!path) {
      this.selectedIndicatorPath.set(null);
      this.indicatorInputs.set([]);
      this.indicatorInputValues.set({});
      this.indicatorInputPanelOpen.set(false);
      this.pineArtifacts.set(null);
      this.chartManager.setPineArtifacts(null);
      return;
    }

    this.selectedIndicatorPath.set(path);
    this.api.getPineJs(path).subscribe({
      next: js => {
        if (this.selectedIndicatorPath() !== path) return;
        this.indicatorJsCache.set(path, js);
        this._initIndicatorFromJs(js);
      },
      error: err => {
        if (this.selectedIndicatorPath() !== path) return;
        this.pineArtifacts.set(null);
        this.chartManager.setPineArtifacts(null);
        this.errorMsg.set(`Failed to load indicator: ${err.message}`);
      },
    });
  }

  toggleIndicatorInputPanel(): void {
    this.indicatorInputPanelOpen.update(v => !v);
  }

  togglePineVisibility(): void {
    this.pineVisible.update(v => !v);
    if (this.pineVisible()) {
      this.chartManager.setPineArtifacts(this.pineArtifacts());
    } else {
      this.chartManager.setPineArtifacts(null);
    }
  }

  onIndicatorInputFieldChange(ev: { var: string; value: unknown }): void {
    this.indicatorInputValues.update(prev => ({ ...prev, [ev.var]: ev.value }));
    this._evaluateIndicator();
  }

  onResetIndicatorInputs(): void {
    const inputs = this.indicatorInputs();
    const defaults: Record<string, unknown> = {};
    for (const inp of inputs) {
      defaults[inp.key] = inp.default ?? inp.value;
    }
    this.indicatorInputValues.set(defaults);
    this._evaluateIndicator();
  }

  private _initIndicatorFromJs(jsText: string): void {
    try {
      const settings = this.pineEvaluator.extractSettings(jsText);
      const inputs: PineInput[] = settings.inputs.map(inp => ({
        key: (inp['key'] ?? inp['title'] ?? '') as string,
        var: (inp['key'] ?? inp['title'] ?? '') as string,
        group: (inp['group'] ?? 'General') as string,
        title: (inp['title'] ?? inp['key'] ?? '') as string,
        type: (inp['type'] ?? 'string') as string,
        value: inp['value'] ?? inp['defval'],
        default: inp['defval'] ?? inp['value'],
        min: inp['minval'] as number | undefined,
        max: inp['maxval'] as number | undefined,
        step: inp['step'] as number | undefined,
        tooltip: (inp['tooltip'] ?? '') as string,
        options: Array.isArray(inp['options']) ? (inp['options'] as string[]) : undefined,
      }));
      this.indicatorInputs.set(inputs);

      const defaults: Record<string, unknown> = {};
      for (const inp of inputs) {
        defaults[inp.key] = inp.value;
      }
      this.indicatorInputValues.set(defaults);
      this._evaluateIndicator();
    } catch (err) {
      this.errorMsg.set(`Pine parse error: ${err}`);
    }
  }

  private _evaluateIndicator(): void {
    const path = this.selectedIndicatorPath();
    if (!path) return;
    const js = this.indicatorJsCache.get(path);
    if (!js) return;
    const result = this.simResult();
    if (!result) return;

    // Progressive candles up to current bar
    const sliceEnd = this.currentBar() + 1;
    const candles: RawCandle[] = result.candles.slice(0, sliceEnd);
    if (!candles.length) return;

    try {
      const artifacts = this.pineEvaluator.evaluate(js, candles, this.indicatorInputValues(), {
        timeframe: this.period(),
        initialCapital: this.capital(),
        ...result.pine_runtime,
      });
      this.pineArtifacts.set(artifacts);
      if (this.pineVisible()) {
        this.chartManager.setPineArtifacts(artifacts);
      }
    } catch (err) {
      this.pineArtifacts.set(null);
      this.chartManager.setPineArtifacts(null);
      this.errorMsg.set(`Pine evaluation error: ${err}`);
    }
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

  /**
   * Override defaults from `/tester` wizard query params (manual handoff).
   * Returns true when the wizard requested an auto-run (`autorun=1`).
   */
  private _applyQueryParamPrefill(): boolean {
    const qp = this.route.snapshot.queryParamMap;
    const src = qp.get('source'); if (src) this.source.set(src);
    const sym = qp.get('symbol'); if (sym) this.selectedSymbol.set(sym);
    const tf = qp.get('timeframe'); if (tf) this.period.set(tf);
    const count = qp.get('count');
    if (count) {
      const parsed = Number(count);
      if (Number.isFinite(parsed) && parsed > 0) this.count.set(parsed);
    }
    const cap = qp.get('capital');
    if (cap) {
      const parsed = Number(cap);
      if (Number.isFinite(parsed) && parsed > 0) this.capital.set(parsed);
    }
    const risk = qp.get('risk_pct');
    if (risk) {
      const parsed = Number(risk);
      if (Number.isFinite(parsed) && parsed > 0) this.riskPct.set(parsed);
    }
    const maxT = qp.get('max_trades');
    if (maxT) {
      const parsed = Number(maxT);
      if (Number.isFinite(parsed) && parsed > 0) this.maxTrades.set(parsed);
    }
    const sess = qp.get('session'); if (sess) this.session.set(sess);
    // `range_mode`, `range_period`, `range_start`, `range_end` are sent by the
    // Tester wizard for traceability. They've already been folded into `count`
    // up-front (see TesterComponent.effectiveCount), so we don't need to act
    // on them here — but readers can still recover them from the URL.
    // Manual handoff from /tester page: no strategy → manual mode.
    if (qp.get('autorun') === '1') {
      this.strategy.set('');
      return true;
    }
    return false;
  }

  // ── Template helpers ────────────────────────────────────

  protected readonly Math = Math;

  protected inputTrackFn(_: number, inp: PineInputMeta): string {
    return inp.key;
  }
}

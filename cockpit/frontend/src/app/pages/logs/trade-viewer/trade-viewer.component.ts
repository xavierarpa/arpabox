import {
  Component,
  ChangeDetectionStrategy,
  signal,
  computed,
  inject,
  ElementRef,
  viewChild,
  afterNextRender,
  OnDestroy,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../../core/api.service';
import { BacktestTrade, DerivedTrade, PineRuntimeMetadata } from '../../../shared/models/backtest.models';
import { deriveTrades } from '../../../shared/utils/trade-derive.util';
import {
  RawCandle,
  PineArtifacts,
  PineInput,
  DrawingToolType,
} from './models/trade-viewer.models';
import { ChartManager } from './services/chart-manager';
import { DrawingManager } from './services/drawing-manager';
import { PineEvaluatorService } from './services/pine-evaluator.service';
import { TvToolbarComponent } from './components/toolbar.component';
import { TvObjectsPanelComponent } from './components/objects-panel.component';
import { TvSelectionToolbarComponent } from './components/selection-toolbar.component';
import { TvDrawingSettingsComponent } from './components/drawing-settings.component';
import { PineInputEditorComponent } from '../../../shared/components/pine-input-editor/pine-input-editor.component';
import { PineFileInfo } from '../../pines/models/pine.models';

@Component({
  selector: 'app-trade-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trade-viewer.component.html',
  styleUrl: './trade-viewer.component.scss',
  imports: [RouterLink, TvToolbarComponent, TvObjectsPanelComponent, TvSelectionToolbarComponent, TvDrawingSettingsComponent, PineInputEditorComponent],
})
export class TradeViewerComponent implements OnDestroy {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private api = inject(ApiService);
  private pineEvaluator = inject(PineEvaluatorService);

  private chartManager = new ChartManager();
  private drawingManager = new DrawingManager();

  // Route params
  readonly platform = signal('');
  readonly runId = signal('');

  // Data state
  readonly symbols = signal<string[]>([]);
  readonly selectedSymbol = signal<string | null>(null);
  readonly trades = signal<DerivedTrade[]>([]);
  readonly hasEstimatedTradeData = computed(() =>
    this.trades().some(t => t.pnl_source === 'estimated' || t.quantity_source === 'estimated'));
  readonly currentTradeIdx = signal(-1); // -1 = no specific trade (all-trades mode)
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  // View mode: 'all' = show all trades for symbol, 'single' = zoom on specific trade
  readonly viewMode = signal<'all' | 'single'>('all');

  // Pine overlay state
  readonly pineArtifacts = signal<PineArtifacts | null>(null);
  readonly pineVisible = signal(true);
  /** Pine evaluation lifecycle: idle | evaluating | error. */
  readonly pineStatus = signal<'idle' | 'evaluating' | 'error'>('idle');
  /** Pine-specific error, independent from the global `error` signal. */
  readonly pineError = signal<string | null>(null);

  // Pine selector state
  readonly availablePines = signal<PineFileInfo[]>([]);
  readonly selectedPinePath = signal<string | null>(null);
  readonly pineInputPanelOpen = signal(false);
  readonly pineInputs = signal<PineInput[]>([]);
  readonly pineInputValues = signal<Record<string, unknown>>({});
  private pineJsCache = new Map<string, string>();
  private rawCandles = signal<RawCandle[]>([]);
  private readonly reportPineRuntime = signal<PineRuntimeMetadata>({});
  private readonly symbolPineRuntime = signal<PineRuntimeMetadata>({});
  private pineInputDefaults: Record<string, unknown> = {};
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private evalTimer: ReturnType<typeof setTimeout> | null = null;
  private restoringIndicator = false;

  // Drawing state (from DrawingManager signals)
  readonly activeTool = this.drawingManager.activeTool;
  readonly selectedDrawingId = this.drawingManager.selectedId;
  readonly drawings = this.drawingManager.drawings;
  readonly magnetActive = this.drawingManager.magnetActive;
  readonly drawingCursor = this.drawingManager.cursorStyle;

  // Chart lock state
  readonly chartLocked = signal(false);

  // Selection toolbar + settings UI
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

  // OHLC legend (from ChartManager)
  readonly ohlcLegend = this.chartManager.ohlcLegend;

  // Symbol statistics for dropdown — only symbols with trades
  readonly symbolStats = computed(() => {
    const all = this.trades();
    const map = new Map<string, { count: number; totalPnl: number }>();
    for (const t of all) {
      const s = map.get(t.symbol);
      if (s) { s.count++; s.totalPnl += t.pnl; }
      else map.set(t.symbol, { count: 1, totalPnl: t.pnl });
    }
    return this.symbols()
      .filter(sym => map.has(sym))
      .map(sym => {
        const s = map.get(sym)!;
        return { sym, count: s.count, totalPnl: s.totalPnl };
      });
  });

  // Trades filtered by selected symbol
  readonly filteredTrades = computed(() => {
    const sym = this.selectedSymbol();
    if (!sym) return this.trades();
    return this.trades().filter(t => t.symbol === sym);
  });

  // Global indices of filtered trades (for mapping back)
  readonly filteredTradeIndices = computed(() => {
    const sym = this.selectedSymbol();
    const all = this.trades();
    if (!sym) return all.map((_, i) => i);
    return all.reduce<number[]>((acc, t, i) => { if (t.symbol === sym) acc.push(i); return acc; }, []);
  });

  // Current position within filtered list
  readonly currentFilteredIdx = computed(() => {
    return this.filteredTradeIndices().indexOf(this.currentTradeIdx());
  });

  // Current trade (null when viewMode='all')
  readonly currentTrade = computed(() => {
    const t = this.trades();
    const idx = this.currentTradeIdx();
    return idx >= 0 && idx < t.length ? t[idx] : null;
  });

  readonly tradeLabel = computed(() => {
    const sym = this.selectedSymbol();
    if (this.viewMode() === 'all') {
      const ft = this.filteredTrades();
      if (!ft.length) return sym ?? 'No trades';
      const totalPnl = ft.reduce((s, t) => s + t.pnl, 0);
      return `${sym} — ${ft.length} trades ${totalPnl >= 0 ? '+' : ''}${totalPnl.toFixed(2)}`;
    }
    const t = this.currentTrade();
    if (!t) return 'No trade';
    const fIdx = this.currentFilteredIdx();
    const fLen = this.filteredTrades().length;
    return `#${fIdx + 1}/${fLen} ${t.dir[0]} ${t.symbol} ${t.pnl >= 0 ? '+' : ''}${t.pnl.toFixed(2)}`;
  });

  // ViewChild refs
  private chartContainer = viewChild<ElementRef<HTMLDivElement>>('chartContainer');
  private drawingCanvas = viewChild<ElementRef<HTMLCanvasElement>>('drawingCanvas');

  private resizeObserver: ResizeObserver | null = null;
  private keyHandler = this.onKeyDown.bind(this);
  private keyUpHandler = this.onKeyUp.bind(this);
  private destroyed = false;

  constructor() {
    afterNextRender(() => {
      this.initFromRoute();
      document.addEventListener('keydown', this.keyHandler);
      document.addEventListener('keyup', this.keyUpHandler);
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    if (this.evalTimer) clearTimeout(this.evalTimer);
    this.chartManager.destroy();
    this.drawingManager.detach();
    this.resizeObserver?.disconnect();
    document.removeEventListener('keydown', this.keyHandler);
    document.removeEventListener('keyup', this.keyUpHandler);
  }

  // ── Initialization ─────────────────────────────────────────────

  private initFromRoute(): void {
    const params = this.route.snapshot.paramMap;
    this.platform.set(params.get('platform') ?? '');
    this.runId.set(params.get('runId') ?? '');

    // Load symbols
    const qpSymbol = this.route.snapshot.queryParamMap.get('symbol');
    this.api.getBacktestSymbols(this.platform(), this.runId()).subscribe({
      next: syms => {
        this.symbols.set(syms);
        const initial = (qpSymbol && syms.includes(qpSymbol)) ? qpSymbol : syms[0];
        if (initial) {
          this.selectedSymbol.set(initial);
          this.loadSymbolData(initial);
        }
      },
      error: err => this.error.set(`Failed to load symbols: ${err.message}`),
    });

    // Load trades (need summary for initial capital to derive pnl/r_multiple)
    this.api.getBacktestSummary(this.platform(), this.runId()).subscribe({
      next: summary => {
        const capital = summary.initial_capital_per_instrument ?? summary.total_initial_capital ?? 10000;
        this.reportPineRuntime.set({
          timeframe: summary.period,
          initialCapital: summary.initial_capital_per_instrument ?? summary.total_initial_capital,
        });
        this.evaluateSelectedPine();
        this.api.getBacktestTrades(this.platform(), this.runId()).subscribe({
          next: trades => {
            this.trades.set(deriveTrades(trades as BacktestTrade[], capital));
            this.updateTradeMarkers();
          },
          error: err => this.error.set(`Failed to load trades: ${err.message}`),
        });
      },
      error: () => {
        this.api.getBacktestTrades(this.platform(), this.runId()).subscribe({
          next: trades => {
            if (trades.some(t => typeof t.pnl !== 'number' || !Number.isFinite(t.pnl))) {
              this.error.set('Report capital is unavailable and these legacy trades have no reported P&L. Trade estimates cannot be calculated.');
              return;
            }
            this.trades.set(deriveTrades(trades, 0));
            this.updateTradeMarkers();
          },
          error: err => this.error.set(`Failed to load trades: ${err.message}`),
        });
      },
    });

    // Load available pine indicators
    this.loadAvailablePines();
  }

  private loadSymbolData(symbol: string): void {
    this.loading.set(true);
    this.api.getTradeViewerData(this.platform(), this.runId(), symbol).subscribe({
      next: data => {
        if (this.selectedSymbol() !== symbol) return;
        try {
          this.symbolPineRuntime.set(data.pine_runtime ?? {});
          this.rawCandles.set(this.chartManager.deduplicateRawCandles(data.candles));
          this.pineArtifacts.set(data.pine_artifacts);
          this.buildChart(data.candles);

          // Auto-restore: if indicator_config saved for this symbol, restore it
          if (data.indicator_config && !this.selectedPinePath()) {
            this.restoreIndicator(data.indicator_config.pine, data.indicator_config.inputs);
          } else if (this.selectedPinePath()) {
            // Re-evaluate with new candles
            this.evaluateSelectedPine();
          }
        } catch (err) {
          this.error.set(`Failed to render chart for ${symbol}: ${err}`);
        } finally {
          this.loading.set(false);
        }
      },
      error: err => {
        if (this.selectedSymbol() !== symbol) return;
        this.error.set(`Failed to load data for ${symbol}: ${err.message}`);
        this.loading.set(false);
      },
    });
  }

  private buildChart(candles: RawCandle[]): void {
    const container = this.chartContainer()?.nativeElement;
    const canvas = this.drawingCanvas()?.nativeElement;
    if (!container) return;

    this.chartManager.destroy();
    this.chartManager.create(container);
    this.chartManager.setData(candles);

    if (this.pineVisible()) {
      this.chartManager.setPineArtifacts(this.pineArtifacts());
    }

    // Markers for trades
    this.updateTradeMarkers();

    // Focus: zoom to trade in single mode, fit all in all mode
    if (this.viewMode() === 'single') {
      const trade = this.currentTrade();
      if (trade) this.chartManager.focusTrade(trade);
      else this.chartManager.fitContent();
    } else {
      this.chartManager.fitContent();
    }

    // Attach drawing manager
    const chart = this.chartManager.getChart();
    const series = this.chartManager.getSeries();
    if (chart && series && canvas) {
      this.drawingManager.attach(chart, series, canvas, this.chartManager.candles);
      this.drawingManager.setTradeIndex(this.currentTradeIdx());
    }

    // Resize observer
    this.resizeObserver?.disconnect();
    this.resizeObserver = new ResizeObserver(entries => {
      if (this.destroyed) return;
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        this.chartManager.resize(width, height);
        this.drawingManager.resizeCanvas();
      }
    });
    this.resizeObserver.observe(container);
  }

  private updateTradeMarkers(): void {
    const sym = this.selectedSymbol();
    if (!sym) return;
    const symTrades = this.trades().filter(t => t.symbol === sym);

    if (this.viewMode() === 'all') {
      // Show ALL trade markers for this symbol
      this.chartManager.setAllTradeMarkers(symTrades);
    } else {
      // Show only the selected trade
      const symIdx = symTrades.findIndex(
        (_, i) => this.trades().indexOf(symTrades[i]) === this.currentTradeIdx()
      );
      this.chartManager.setTradeMarkers(symTrades, symIdx >= 0 ? symIdx : -1);
    }
  }

  // ── Trade navigation ───────────────────────────────────────────

  /** Dropdown handler: -1 = show all trades, >=0 = specific trade */
  onTradeDropdown(idx: number): void {
    if (idx < 0) {
      // Switch to all-trades mode
      this.viewMode.set('all');
      this.currentTradeIdx.set(-1);
      this.updateTradeMarkers();
      this.chartManager.fitContent();
    } else {
      this.onTradeSelect(idx);
    }
  }

  onTradeSelect(idx: number): void {
    this.viewMode.set('single');
    this.currentTradeIdx.set(idx);
    this.drawingManager.setTradeIndex(idx);
    this.updateTradeMarkers();
    const trade = this.currentTrade();
    if (trade) {
      this.chartManager.focusTrade(trade);
      // Switch symbol if trade is on different symbol
      if (trade.symbol !== this.selectedSymbol()) {
        this.selectedSymbol.set(trade.symbol);
        this.loadSymbolData(trade.symbol);
        return;
      }
    }
  }

  prevTrade(): void {
    const indices = this.filteredTradeIndices();
    const pos = indices.indexOf(this.currentTradeIdx());
    if (pos > 0) this.onTradeSelect(indices[pos - 1]);
  }

  nextTrade(): void {
    const indices = this.filteredTradeIndices();
    const pos = indices.indexOf(this.currentTradeIdx());
    if (pos < indices.length - 1) this.onTradeSelect(indices[pos + 1]);
  }

  onSymbolChange(sym: string): void {
    this.viewMode.set('all');
    this.currentTradeIdx.set(-1);
    this.selectedSymbol.set(sym);
    this.loadSymbolData(sym);
    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: { symbol: sym },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  // ── Drawing tool actions ───────────────────────────────────────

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

  // ── Selection toolbar / settings actions ────────────────────────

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

  togglePine(): void {
    this.pineVisible.update(v => !v);
    if (this.pineVisible()) {
      this.chartManager.setPineArtifacts(this.pineArtifacts());
    } else {
      this.chartManager.setPineArtifacts(null);
    }
  }

  onScreenshot(): void {
    const url = this.chartManager.screenshot();
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = `trade_${this.currentTradeIdx() + 1}_${this.selectedSymbol()}.png`;
    link.click();
  }

  onExport(): void {
    const trade = this.currentTrade();
    const drawings = this.drawingManager.exportDrawings();
    const candles = this.chartManager.candles ?? [];
    const pine = this.pineArtifacts() ?? null;
    const data = {
      exported_at: new Date().toISOString(),
      trade,
      candles,
      drawings,
      pine,
    };
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const tradeName = this.tradeLabel().replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `ArpaBox_${tradeName}.json`;
    a.href = url;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ── Canvas mouse events ────────────────────────────────────────

  onCanvasMouseDown(event: MouseEvent): void {
    const coords = this.mouseToChartCoords(event);
    if (!coords) return;
    this.drawingManager.handleMouseDown(coords.time, coords.price);
  }

  onCanvasClick(event: MouseEvent): void {
    const coords = this.mouseToChartCoords(event);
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

  private mouseToChartCoords(event: MouseEvent): { time: any; price: number } | null {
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

  // ── Keyboard shortcuts ─────────────────────────────────────────

  private onKeyDown(event: KeyboardEvent): void {
    if (this.destroyed) return;

    // Magnet activation on Control key (always, even in form elements — matching charts.html)
    if (event.key === 'Control') {
      this.drawingManager.magnetActive.set(true);
      this.drawingManager.scheduleRedraw();
      return;
    }

    // Skip if focused on form elements (matching charts.html)
    const tag = (event.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

    // Redo (Ctrl+Shift+Z — key is uppercase when Shift held)
    if (event.ctrlKey && event.shiftKey && event.key === 'Z') {
      event.preventDefault();
      this.onRedo();
      return;
    }

    // Undo (Ctrl+Z)
    if (event.ctrlKey && event.key === 'z') {
      event.preventDefault();
      this.onUndo();
      return;
    }

    // Delete selected
    if (event.key === 'Delete' && this.selectedDrawingId()) {
      event.preventDefault();
      this.onDrawingDelete(this.selectedDrawingId()!);
      return;
    }

    // Arrow keys for trade navigation
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.prevTrade();
      return;
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.nextTrade();
      return;
    }

    // Escape: close settings first, then deselect, then cancel tool
    if (event.key === 'Escape') {
      if (this.settingsOpen()) {
        this.settingsOpen.set(false);
      } else if (this.selectedDrawingId()) {
        this.drawingManager.selectDrawing(null);
      } else if (this.activeTool()) {
        this.drawingManager.setTool(null);
      }
      return;
    }

    // Tool shortcuts 1-6
    const toolKeys: Record<string, DrawingToolType> = {
      '1': 'hline', '2': 'box', '3': 'trendline',
      '4': 'metric', '5': 'long_op', '6': 'short_op',
    };
    if (toolKeys[event.key] && !event.ctrlKey && !event.altKey) {
      this.onToolSelect(toolKeys[event.key]);
    }
  }

  private onKeyUp(event: KeyboardEvent): void {
    if (this.destroyed) return;
    if (event.key === 'Control') {
      this.drawingManager.magnetActive.set(false);
      this.drawingManager.magnetSnap.set(null);
      this.drawingManager.scheduleRedraw();
    }
  }

  // ── Pine selector & evaluation ─────────────────────────────────

  private loadAvailablePines(): void {
    this.api.getPines().subscribe({
      next: pines => {
        // Only show indicators that have a .ts variant (evaluable)
        this.availablePines.set(pines.filter(p => p.kind === 'indicator'));
      },
    });
  }

  onPineSelect(path: string | null): void {
    if (!path) {
      // "None" selected — clear custom pine, remove saved config
      this.selectedPinePath.set(null);
      this.pineInputs.set([]);
      this.pineInputValues.set({});
      this.pineInputPanelOpen.set(false);
      this.pineArtifacts.set(null);
      this.chartManager.setPineArtifacts(null);
      // Delete saved indicator config for this symbol
      const sym = this.selectedSymbol();
      if (sym) {
        this.api.deleteIndicatorConfig(this.platform(), this.runId(), sym).subscribe();
      }
      return;
    }

    this.selectedPinePath.set(path);
    this.pineStatus.set('evaluating');
    this.pineError.set(null);
    this.api.getPineJs(path).subscribe({
      next: js => {
        if (this.selectedPinePath() !== path) return;
        this.pineJsCache.set(path, js);
        this.initPineFromJs(js);
      },
      error: err => {
        if (this.selectedPinePath() !== path) return;
        this.pineArtifacts.set(null);
        this.chartManager.setPineArtifacts(null);
        this.pineError.set(`Failed to load pine: ${err.message}`);
        this.pineStatus.set('error');
      },
    });
  }

  private initPineFromJs(jsText: string): void {
    try {
      const settings = this.pineEvaluator.extractSettings(jsText);
      // Convert PineSettings.inputs to PineInput[]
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
      this.pineInputs.set(inputs);

      // Set default values
      const defaults: Record<string, unknown> = {};
      for (const inp of inputs) {
        defaults[inp.key] = inp.value;
      }
      this.pineInputDefaults = { ...defaults };
      this.pineInputValues.set(defaults);

      this.evaluateSelectedPine();
    } catch (err) {
      this.pineArtifacts.set(null);
      this.chartManager.setPineArtifacts(null);
      this.pineError.set(`Pine parse error: ${err instanceof Error ? err.message : String(err)}`);
      this.pineStatus.set('error');
    }
  }

  private evaluateSelectedPine(): void {
    const path = this.selectedPinePath();
    if (!path) return;
    const js = this.pineJsCache.get(path);
    if (!js) return;
    const candles = this.rawCandles();
    if (!candles.length) return;

    // Ensure spinner is visible and yield a frame so the browser paints the
    // 'evaluating' state BEFORE the synchronous (CPU-heavy) evaluation runs.
    // Without this yield, Angular batches state changes and the user never
    // sees the busy indicator for fast re-evaluations.
    this.pineStatus.set('evaluating');
    requestAnimationFrame(() => this.runPineEvaluation(path, js, candles));
  }

  private runPineEvaluation(path: string, js: string, candles: RawCandle[]): void {
    if (this.selectedPinePath() !== path || this.rawCandles() !== candles) return;
    try {
      const artifacts = this.pineEvaluator.evaluate(js, candles, this.pineInputValues(), {
        ...this.reportPineRuntime(), ...this.symbolPineRuntime(),
      });
      this.pineArtifacts.set(artifacts);
      if (this.pineVisible()) {
        this.chartManager.setPineArtifacts(artifacts);
      }
      this.pineError.set(null);
      this.pineStatus.set('idle');
      // Auto-save indicator config (debounced)
      this.scheduleSaveIndicator(path, artifacts);
    } catch (err) {
      // Clear stale artifacts so the user never sees previous indicator
      // drawings under a failing one.
      this.pineArtifacts.set(null);
      this.chartManager.setPineArtifacts(null);
      this.pineError.set(`Pine evaluation error: ${err instanceof Error ? err.message : String(err)}`);
      this.pineStatus.set('error');
    }
  }

  /**
   * Debounced evaluation — coalesces rapid input changes (slider drags,
   * keystrokes) into a single run.
   */
  private scheduleEvaluate(delay = 150): void {
    // Flip to 'evaluating' as soon as a change is queued so the spinner is
    // visible during the debounce window (slider drags, rapid keystrokes).
    this.pineStatus.set('evaluating');
    if (this.evalTimer) clearTimeout(this.evalTimer);
    this.evalTimer = setTimeout(() => {
      this.evalTimer = null;
      this.evaluateSelectedPine();
    }, delay);
  }

  private scheduleSaveIndicator(pine: string, artifacts: PineArtifacts): void {
    // Skip save during restore to avoid redundant write
    if (this.restoringIndicator) return;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => {
      const sym = this.selectedSymbol();
      if (!sym) return;
      this.api.saveIndicatorConfig(
        this.platform(), this.runId(), sym,
        pine, this.pineInputValues(), artifacts,
      ).subscribe();
    }, 500);
  }

  private restoreIndicator(pine: string, inputs: Record<string, unknown>): void {
    this.restoringIndicator = true;
    this.selectedPinePath.set(pine);
    const cached = this.pineJsCache.get(pine);
    if (cached) {
      this.initPineFromJsWithInputs(cached, inputs);
    } else {
      this.api.getPineJs(pine).subscribe({
        next: js => {
          this.pineJsCache.set(pine, js);
          this.initPineFromJsWithInputs(js, inputs);
        },
        error: () => {
          // Pine file no longer available — ignore
          this.restoringIndicator = false;
        },
      });
    }
  }

  private initPineFromJsWithInputs(jsText: string, savedInputs: Record<string, unknown>): void {
    this.initPineFromJs(jsText);
    // Override defaults with saved inputs
    this.pineInputValues.set({ ...this.pineInputDefaults, ...savedInputs });
    this.evaluateSelectedPine();
    this.restoringIndicator = false;
  }

  onPineInputChange(event: { var: string; value: unknown }): void {
    this.pineInputValues.update(v => ({ ...v, [event.var]: event.value }));
    this.scheduleEvaluate();
  }

  onPineInputReset(): void {
    this.pineInputValues.set({ ...this.pineInputDefaults });
    this.scheduleEvaluate();
  }

  togglePineInputPanel(): void {
    this.pineInputPanelOpen.update(v => !v);
  }

  dismissPineError(): void {
    this.pineError.set(null);
    this.pineStatus.set('idle');
  }
}

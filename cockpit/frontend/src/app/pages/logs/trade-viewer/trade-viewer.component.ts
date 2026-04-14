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
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../../core/api.service';
import { BacktestTrade } from '../../../shared/models/backtest.models';
import {
  RawCandle,
  PineArtifacts,
  PineSettings,
  DrawingToolType,
} from './models/trade-viewer.models';
import { ChartManager } from './services/chart-manager';
import { DrawingManager } from './services/drawing-manager';
import { TvToolbarComponent } from './components/toolbar.component';
import { TvObjectsPanelComponent } from './components/objects-panel.component';

@Component({
  selector: 'app-trade-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trade-viewer.component.html',
  styleUrl: './trade-viewer.component.scss',
  imports: [RouterLink, TvToolbarComponent, TvObjectsPanelComponent],
})
export class TradeViewerComponent implements OnDestroy {
  private route = inject(ActivatedRoute);
  private api = inject(ApiService);

  private chartManager = new ChartManager();
  private drawingManager = new DrawingManager();

  // Route params
  readonly platform = signal('');
  readonly runId = signal('');

  // Data state
  readonly symbols = signal<string[]>([]);
  readonly selectedSymbol = signal<string | null>(null);
  readonly trades = signal<BacktestTrade[]>([]);
  readonly currentTradeIdx = signal(0);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  // Pine overlay state
  readonly pineArtifacts = signal<PineArtifacts | null>(null);
  readonly pineSettings = signal<PineSettings | null>(null);
  readonly pineVisible = signal(true);

  // Drawing state (from DrawingManager signals)
  readonly activeTool = this.drawingManager.activeTool;
  readonly selectedDrawingId = this.drawingManager.selectedId;
  readonly drawings = this.drawingManager.drawings;
  readonly magnetActive = this.drawingManager.magnetActive;

  // OHLC legend (from ChartManager)
  readonly ohlcLegend = this.chartManager.ohlcLegend;

  // Current trade
  readonly currentTrade = computed(() => {
    const t = this.trades();
    const idx = this.currentTradeIdx();
    return idx >= 0 && idx < t.length ? t[idx] : null;
  });

  readonly tradeLabel = computed(() => {
    const t = this.currentTrade();
    if (!t) return 'No trade';
    const idx = this.currentTradeIdx();
    return `#${idx + 1} ${t.direction[0]} ${t.symbol} ${t.pnl >= 0 ? '+' : ''}${t.pnl.toFixed(2)}`;
  });

  // ViewChild refs
  private chartContainer = viewChild<ElementRef<HTMLDivElement>>('chartContainer');
  private drawingCanvas = viewChild<ElementRef<HTMLCanvasElement>>('drawingCanvas');

  private resizeObserver: ResizeObserver | null = null;
  private keyHandler = this.onKeyDown.bind(this);
  private destroyed = false;

  constructor() {
    afterNextRender(() => {
      this.initFromRoute();
      document.addEventListener('keydown', this.keyHandler);
    });
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.chartManager.destroy();
    this.drawingManager.detach();
    this.resizeObserver?.disconnect();
    document.removeEventListener('keydown', this.keyHandler);
  }

  // ── Initialization ─────────────────────────────────────────────

  private initFromRoute(): void {
    const params = this.route.snapshot.paramMap;
    this.platform.set(params.get('platform') ?? '');
    this.runId.set(params.get('runId') ?? '');

    // Load symbols
    this.api.getBacktestSymbols(this.platform(), this.runId()).subscribe({
      next: syms => {
        this.symbols.set(syms);
        if (syms.length) {
          this.selectedSymbol.set(syms[0]);
          this.loadSymbolData(syms[0]);
        }
      },
      error: err => this.error.set(`Failed to load symbols: ${err.message}`),
    });

    // Load trades
    this.api.getBacktestTrades(this.platform(), this.runId()).subscribe({
      next: trades => this.trades.set(trades),
      error: err => this.error.set(`Failed to load trades: ${err.message}`),
    });
  }

  private loadSymbolData(symbol: string): void {
    this.loading.set(true);
    this.api.getTradeViewerData(this.platform(), this.runId(), symbol).subscribe({
      next: data => {
        this.pineArtifacts.set(data.pine_artifacts);
        this.pineSettings.set(data.pine_settings);
        this.buildChart(data.candles);
        this.loading.set(false);
      },
      error: err => {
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

    // Markers for trades (all trades for selected symbol)
    this.updateTradeMarkers();

    // Focus on current trade
    const trade = this.currentTrade();
    if (trade) {
      this.chartManager.focusTrade(trade);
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
    const symIdx = symTrades.findIndex(
      (_, i) => this.trades().indexOf(symTrades[i]) === this.currentTradeIdx()
    );
    this.chartManager.setTradeMarkers(symTrades, symIdx >= 0 ? symIdx : 0);
  }

  // ── Trade navigation ───────────────────────────────────────────

  onTradeSelect(idx: number): void {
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
    const idx = this.currentTradeIdx();
    if (idx > 0) this.onTradeSelect(idx - 1);
  }

  nextTrade(): void {
    const idx = this.currentTradeIdx();
    if (idx < this.trades().length - 1) this.onTradeSelect(idx + 1);
  }

  onSymbolChange(sym: string): void {
    this.selectedSymbol.set(sym);
    this.loadSymbolData(sym);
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

  onDrawingSelect(id: string): void { this.drawingManager.selectDrawing(id); }
  onDrawingToggle(id: string): void { this.drawingManager.toggleVisibility(id); }
  onDrawingDelete(id: string): void { this.drawingManager.deleteDrawing(id); }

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
    // Magnet with Ctrl
    this.drawingManager.magnetActive.set(event.ctrlKey);

    const coords = this.mouseToChartCoords(event);
    if (!coords) return;
    this.drawingManager.handleMove(coords.time, coords.price);
  }

  onCanvasMouseUp(): void {
    this.drawingManager.handleMouseUp();
  }

  private mouseToChartCoords(event: MouseEvent): { time: any; price: number } | null {
    const canvas = this.drawingCanvas()?.nativeElement;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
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

    // Undo/Redo
    if (event.ctrlKey && !event.shiftKey && event.key === 'z') {
      event.preventDefault();
      this.onUndo();
    }
    if (event.ctrlKey && event.shiftKey && event.key === 'z') {
      event.preventDefault();
      this.onRedo();
    }

    // Delete selected
    if (event.key === 'Delete' || event.key === 'Backspace') {
      const sel = this.selectedDrawingId();
      if (sel) {
        event.preventDefault();
        this.onDrawingDelete(sel);
      }
    }

    // Escape → cancel tool / deselect
    if (event.key === 'Escape') {
      if (this.activeTool()) {
        this.drawingManager.setTool(null);
      } else {
        this.drawingManager.selectDrawing(null);
      }
    }

    // Arrow keys for trade navigation
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.prevTrade();
    }
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.nextTrade();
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
}

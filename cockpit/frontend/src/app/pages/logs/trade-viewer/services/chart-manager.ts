/**
 * ChartManager — wraps a single lightweight-charts instance.
 *
 * Responsible for creating/destroying the chart, managing candlestick +
 * volume series, attaching Pine primitives, and trade markers/price lines.
 */
import {
  createChart,
  IChartApi,
  ISeriesApi,
  SeriesType,
  Time,
  ColorType,
  CrosshairMode,
  LineStyle,
  SeriesMarker,
} from 'lightweight-charts';
import { signal, WritableSignal } from '@angular/core';
import {
  RawCandle,
  ChartCandle,
  VolumeBar,
  PineArtifacts,
  PinePlot,
} from '../models/trade-viewer.models';
import { BacktestTrade } from '../../../../shared/models/backtest.models';
import { PineBoxPrimitive } from '../primitives/pine-box.primitive';
import { PineLinePrimitive } from '../primitives/pine-line.primitive';
import { PineLabelPrimitive } from '../primitives/pine-label.primitive';

/** OHLCV bar shown in the legend overlay */
export interface OhlcLegend {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  change: number;
  changePct: number;
}

export class ChartManager {
  private chart: IChartApi | null = null;
  private candleSeries: ISeriesApi<'Candlestick'> | null = null;
  private volumeSeries: ISeriesApi<'Histogram'> | null = null;
  private plotSeries = new Map<string, ISeriesApi<'Line'>>();
  private primitiveRefs: unknown[] = [];
  private tradeLineSeries: ISeriesApi<'Line'>[] = [];
  private priceLineRefs: { series: ISeriesApi<'Candlestick'>; line: unknown }[] = [];

  candles: ChartCandle[] = [];
  volumes: VolumeBar[] = [];

  readonly ohlcLegend: WritableSignal<OhlcLegend | null> = signal(null);

  getChart(): IChartApi | null {
    return this.chart;
  }

  getSeries(): ISeriesApi<SeriesType> | null {
    return this.candleSeries as ISeriesApi<SeriesType> | null;
  }

  /** Whether the current data is intraday (multiple candles per day) */
  private intraday = false;

  /** Create the chart inside the given container */
  create(container: HTMLElement): void {
    this.chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: '#0a0a0a' },
        textColor: '#999999',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: '#1a1a1a' },
        horzLines: { color: '#1a1a1a' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { labelBackgroundColor: '#333333' },
        horzLine: { labelBackgroundColor: '#333333' },
      },
      timeScale: {
        borderColor: '#333333',
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 5,
        minBarSpacing: 1,
      },
      rightPriceScale: {
        borderColor: '#333333',
      },
    });

    // Candlestick series (B&W style matching charts.html)
    this.candleSeries = this.chart.addCandlestickSeries({
      upColor: '#ffffff',
      downColor: '#000000',
      borderUpColor: '#ffffff',
      borderDownColor: '#ffffff',
      wickUpColor: '#ffffff',
      wickDownColor: '#ffffff',
    });

    // Volume histogram — created lazily in setData() only if data has volume

    // OHLC crosshair legend
    this.chart.subscribeCrosshairMove(param => {
      if (!param.time || !this.candleSeries) {
        this.ohlcLegend.set(null);
        return;
      }
      const data = param.seriesData.get(this.candleSeries) as {
        time: Time; open: number; high: number; low: number; close: number
      } | undefined;
      if (!data) {
        this.ohlcLegend.set(null);
        return;
      }
      // Format time: intraday → "YYYY-MM-DD HH:MM", daily → date string
      let timeStr: string;
      if (this.intraday && typeof data.time === 'number') {
        const d = new Date(data.time * 1000);
        timeStr = d.toISOString().substring(0, 16).replace('T', ' ');
      } else {
        timeStr = String(data.time);
      }
      const volData = this.volumeSeries
        ? param.seriesData.get(this.volumeSeries) as { value: number } | undefined
        : undefined;
      this.ohlcLegend.set({
        time: timeStr,
        open: data.open,
        high: data.high,
        low: data.low,
        close: data.close,
        volume: volData?.value ?? 0,
        change: data.close - data.open,
        changePct: data.open !== 0 ? ((data.close - data.open) / data.open) * 100 : 0,
      });
    });
  }

  /** Set candle + volume data from raw JSON */
  setData(raw: RawCandle[]): void {
    // Detect intraday: more than one candle shares the same date
    this.intraday = this.detectIntraday(raw);
    if (this.chart) {
      this.chart.timeScale().applyOptions({ timeVisible: this.intraday });
    }

    this.candles = raw.map(c => ({
      time: this.toChartTime(c.t),
      open: c.o,
      high: c.h,
      low: c.l,
      close: c.c,
    }));
    this.candleSeries?.setData(this.candles);

    // Volume series — only create if data has non-zero volume (matches charts.html)
    const hasVolume = raw.some(c => c.v > 0);
    if (hasVolume && this.chart) {
      if (!this.volumeSeries) {
        this.volumeSeries = this.chart.addHistogramSeries({
          priceFormat: { type: 'volume' },
          priceScaleId: 'volume',
        });
        this.chart.priceScale('volume').applyOptions({
          scaleMargins: { top: 0.85, bottom: 0 },
        });
      }
      this.volumes = raw.map(c => ({
        time: this.toChartTime(c.t),
        value: c.v,
        color: c.c >= c.o ? 'rgba(34,197,94,0.35)' : 'rgba(239,68,68,0.35)',
      }));
      this.volumeSeries.setData(this.volumes);
    } else {
      if (this.volumeSeries && this.chart) {
        this.chart.removeSeries(this.volumeSeries);
        this.volumeSeries = null;
      }
      this.volumes = [];
    }
  }

  private detectIntraday(candles: RawCandle[]): boolean {
    if (candles.length < 2) return false;
    const days = new Set<string>();
    for (let i = 0; i < Math.min(candles.length, 50); i++) {
      const d = candles[i].t?.substring(0, 10) ?? '';
      if (days.has(d)) return true;
      days.add(d);
    }
    return false;
  }

  /** Attach Pine overlays (boxes, lines, labels, plot series) */
  setPineArtifacts(artifacts: PineArtifacts | null): void {
    this.clearPrimitives();
    if (!artifacts || !this.candleSeries) return;

    // Boxes
    if (artifacts.boxes?.length) {
      const boxItems = artifacts.boxes.map(b => ({
        t1: this.toChartTime(b.t1),
        t2: this.toChartTime(b.t2),
        top: b.top,
        bottom: b.bottom,
        bgColor: b.bgColor,
        borderColor: b.borderColor,
        borderWidth: b.borderWidth,
      }));
      const prim = new PineBoxPrimitive(boxItems);
      this.candleSeries.attachPrimitive(prim);
      this.primitiveRefs.push(prim);
    }

    // Lines
    if (artifacts.lines?.length) {
      const lineItems = artifacts.lines.map(l => ({
        t1: this.toChartTime(l.t1),
        t2: this.toChartTime(l.t2),
        y1: l.y1,
        y2: l.y2,
        color: l.color,
        style: l.style,
        width: l.width,
      }));
      const prim = new PineLinePrimitive(lineItems);
      this.candleSeries.attachPrimitive(prim);
      this.primitiveRefs.push(prim);
    }

    // Labels
    if (artifacts.labels?.length) {
      const labelItems = artifacts.labels.map(lb => ({
        t: this.toChartTime(lb.t),
        y: lb.y,
        text: lb.text,
        color: lb.color,
        textcolor: lb.textcolor,
        style: lb.style,
      }));
      const prim = new PineLabelPrimitive(labelItems);
      this.candleSeries.attachPrimitive(prim);
      this.primitiveRefs.push(prim);
    }

    // Plot series (e.g. MA500)
    if (artifacts.plots) {
      for (const [key, plot] of Object.entries(artifacts.plots)) {
        this.addPlotSeries(key, plot);
      }
    }
  }

  private addPlotSeries(key: string, plot: PinePlot): void {
    if (!this.chart || !plot.data?.length) return;

    const series = this.chart.addLineSeries({
      color: plot.color ?? '#f59e0b',
      lineWidth: (plot.linewidth ?? 1) as 1 | 2 | 3 | 4,
      priceLineVisible: false,
      lastValueVisible: false,
      title: key,
    });

    const data = plot.data
      .filter(d => d.value != null && !isNaN(d.value))
      .map(d => ({ time: this.toChartTime(d.time), value: d.value }));
    series.setData(data);
    this.plotSeries.set(key, series);
  }

  /** Set trade markers (entry ▲/▼, exit arrow) and SL price lines — matches charts.html */
  setTradeMarkers(trades: BacktestTrade[], currentIdx: number): void {
    if (!this.candleSeries) return;
    this.clearPriceLines();
    this.clearTradeLines();

    // Clear candle markers
    this.candleSeries.setMarkers([]);

    if (currentIdx >= 0 && currentIdx < trades.length) {
      const trade = trades[currentIdx];
      this.addTradeLine(trade);
      this.addTradePriceLines(trade);
    }
  }

  /** Show markers for ALL trades simultaneously (symbol overview mode) */
  setAllTradeMarkers(trades: BacktestTrade[]): void {
    if (!this.candleSeries) return;
    this.clearPriceLines();
    this.clearTradeLines();

    // Clear candle markers
    this.candleSeries.setMarkers([]);

    for (const trade of trades) {
      this.addTradeLine(trade);
    }
  }

  private addTradePriceLines(trade: BacktestTrade): void {
    if (!this.candleSeries) return;
    if (trade.sl > 0) {
      const pl = this.candleSeries.createPriceLine({
        price: trade.sl,
        color: '#ef4444',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'SL',
      });
      this.priceLineRefs.push({ series: this.candleSeries, line: pl });
    }
    if (trade.sl_final > 0 && Math.abs(trade.sl_final - trade.sl) > 1e-6) {
      const pl = this.candleSeries.createPriceLine({
        price: trade.sl_final,
        color: '#ff8800',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'SL final',
      });
      this.priceLineRefs.push({ series: this.candleSeries, line: pl });
    }
  }

  /** Remove all price lines from candle series */
  private clearPriceLines(): void {
    for (const ref of this.priceLineRefs) {
      try { ref.series.removePriceLine(ref.line as never); } catch { /* already removed */ }
    }
    this.priceLineRefs = [];
  }

  /** Add a white dashed line series from entry to exit, with arrow markers at price levels */
  private addTradeLine(trade: BacktestTrade): void {
    if (!this.chart) return;
    const isLong = trade.direction === 'BULLISH';
    const entryColor = isLong ? '#3b82f6' : '#ef4444';
    const entryTime = this.toChartTime(trade.entry_time);
    let exitTime = this.toChartTime(trade.exit_time);
    // Prevent duplicate timestamps — lightweight-charts requires strictly ascending time
    if ((exitTime as number) <= (entryTime as number)) {
      exitTime = ((entryTime as number) + 1) as Time;
    }
    const exitColor = trade.pnl > 0 ? '#22c55e' : trade.pnl < 0 ? '#ef4444' : '#666666';

    const line = this.chart.addLineSeries({
      color: '#ffffff',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      crosshairMarkerVisible: false,
      lastValueVisible: false,
      priceLineVisible: false,
    });
    line.setData([
      { time: entryTime, value: trade.entry },
      { time: exitTime, value: trade.exit },
    ]);

    // Markers on the line series → positioned at actual entry/exit prices
    const markers: SeriesMarker<Time>[] = [
      {
        time: entryTime,
        position: isLong ? 'belowBar' : 'aboveBar',
        shape: isLong ? 'arrowUp' : 'arrowDown',
        color: entryColor,
        text: '',
      },
      {
        time: exitTime,
        position: isLong ? 'aboveBar' : 'belowBar',
        shape: isLong ? 'arrowDown' : 'arrowUp',
        color: exitColor,
        text: '',
      },
    ];
    markers.sort((a, b) => (a.time as number) - (b.time as number));
    line.setMarkers(markers);

    this.tradeLineSeries.push(line);
  }

  /** Remove all trade entry→exit line series */
  private clearTradeLines(): void {
    if (!this.chart) return;
    for (const s of this.tradeLineSeries) {
      try { this.chart.removeSeries(s); } catch { /* already removed */ }
    }
    this.tradeLineSeries = [];
  }

  /** Focus chart time range on a specific trade — matching charts.html zoom margins */
  focusTrade(trade: BacktestTrade): void {
    if (!this.chart || !this.candles.length) return;

    const entryTime = this.toChartTime(trade.entry_time) as number;
    const exitTime = this.toChartTime(trade.exit_time) as number;

    // Find candle indices
    let entryIdx = this.candles.findIndex(c => (c.time as number) >= entryTime);
    let exitIdx = this.candles.findIndex(c => (c.time as number) >= exitTime);
    if (entryIdx < 0) entryIdx = 0;
    if (exitIdx < 0) exitIdx = this.candles.length - 1;

    // Matching charts.html: margin = 40 bars before, tailMargin = max(15, margin/3) after
    const margin = 40;
    const tailMargin = Math.max(15, Math.round(margin / 3));
    const tradeStart = Math.min(entryIdx, exitIdx);
    const tradeEnd = Math.max(entryIdx, exitIdx);
    const visStart = Math.max(0, tradeStart - margin);
    const visEnd = Math.min(this.candles.length - 1, tradeEnd + tailMargin);

    const applyZoom = (): void => {
      if (this.chart) {
        this.chart.timeScale().setVisibleLogicalRange({ from: visStart, to: visEnd });
      }
    };

    // charts.html uses requestAnimationFrame + setTimeout to handle autoSize reset
    requestAnimationFrame(() => {
      applyZoom();
      setTimeout(applyZoom, 250);
    });
  }

  /** Remove all Pine primitives and plot series */
  private clearPrimitives(): void {
    if (this.candleSeries) {
      for (const prim of this.primitiveRefs) {
        try {
          this.candleSeries.detachPrimitive(prim as never);
        } catch {
          // Ignore if already detached
        }
      }
    }
    this.primitiveRefs = [];

    if (this.chart) {
      for (const [, series] of this.plotSeries) {
        this.chart.removeSeries(series);
      }
    }
    this.plotSeries.clear();
  }

  /** Resize chart to fit container */
  resize(width: number, height: number): void {
    this.chart?.resize(width, height);
  }

  /** Fit all visible data */
  fitContent(): void {
    this.chart?.timeScale().fitContent();
  }

  /** Reset price scale to auto-fit */
  resetScale(): void {
    this.chart?.timeScale().resetTimeScale();
    this.candleSeries?.priceScale().applyOptions({ autoScale: true });
  }

  /** Lock/unlock chart scaling (zoom) — panning/dragging stays enabled */
  setLocked(locked: boolean): void {
    if (!this.chart) return;
    this.chart.applyOptions({
      handleScale: !locked,
    });
  }

  /** Take a screenshot as data URL */
  screenshot(): string | null {
    if (!this.chart) return null;
    const canvas = this.chart.takeScreenshot();
    return canvas.toDataURL('image/png');
  }

  /** Dispose chart completely */
  destroy(): void {
    this.clearPrimitives();
    this.clearTradeLines();
    this.chart?.remove();
    this.chart = null;
    this.candleSeries = null;
    this.volumeSeries = null;
    this.candles = [];
    this.volumes = [];
  }

  /** Convert ISO string → lightweight-charts UTCTimestamp */
  toChartTime(iso: string): Time {
    return (Math.floor(new Date(iso).getTime() / 1000)) as Time;
  }
}

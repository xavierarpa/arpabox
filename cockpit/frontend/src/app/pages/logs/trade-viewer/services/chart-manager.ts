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

  candles: ChartCandle[] = [];
  volumes: VolumeBar[] = [];

  readonly ohlcLegend: WritableSignal<OhlcLegend | null> = signal(null);

  getChart(): IChartApi | null {
    return this.chart;
  }

  getSeries(): ISeriesApi<SeriesType> | null {
    return this.candleSeries as ISeriesApi<SeriesType> | null;
  }

  /** Create the chart inside the given container */
  create(container: HTMLElement): void {
    this.chart = createChart(container, {
      layout: {
        background: { type: ColorType.Solid, color: '#000000' },
        textColor: '#cccccc',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(255,255,255,0.04)' },
        horzLines: { color: 'rgba(255,255,255,0.04)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: 'rgba(255,255,255,0.3)', labelBackgroundColor: '#333' },
        horzLine: { color: 'rgba(255,255,255,0.3)', labelBackgroundColor: '#333' },
      },
      timeScale: {
        borderColor: 'rgba(255,255,255,0.1)',
        timeVisible: true,
        secondsVisible: false,
        rightBarStaysOnScroll: true,
        rightOffset: 5,
      },
      rightPriceScale: {
        borderColor: 'rgba(255,255,255,0.1)',
        scaleMargins: { top: 0.1, bottom: 0.2 },
      },
    });

    // Candlestick series
    this.candleSeries = this.chart.addCandlestickSeries({
      upColor: '#22c55e',
      downColor: '#ef4444',
      borderUpColor: '#22c55e',
      borderDownColor: '#ef4444',
      wickUpColor: '#22c55e',
      wickDownColor: '#ef4444',
    });

    // Volume histogram (on separate price scale)
    this.volumeSeries = this.chart.addHistogramSeries({
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    });
    this.chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.85, bottom: 0 },
    });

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
      const change = data.close - data.open;
      const changePct = data.open !== 0 ? (change / data.open) * 100 : 0;
      const volData = param.seriesData.get(this.volumeSeries!) as { value: number } | undefined;
      this.ohlcLegend.set({
        time: String(data.time),
        open: data.open,
        high: data.high,
        low: data.low,
        close: data.close,
        volume: volData?.value ?? 0,
        change,
        changePct,
      });
    });
  }

  /** Set candle + volume data from raw JSON */
  setData(raw: RawCandle[]): void {
    this.candles = raw.map(c => ({
      time: this.toChartTime(c.t),
      open: c.o,
      high: c.h,
      low: c.l,
      close: c.c,
    }));
    this.volumes = raw.map(c => ({
      time: this.toChartTime(c.t),
      value: c.v,
      color: c.c >= c.o ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)',
    }));

    this.candleSeries?.setData(this.candles);
    this.volumeSeries?.setData(this.volumes);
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

  /** Set trade markers (entry ▲/▼, exit ✕) and SL price lines */
  setTradeMarkers(trades: BacktestTrade[], currentIdx: number): void {
    if (!this.candleSeries) return;

    // Clear all price lines first
    const existing = (this.candleSeries as unknown as { priceLinesSet?: boolean }).priceLinesSet;
    // Re-create
    const markers: SeriesMarker<Time>[] = [];

    for (let i = 0; i < trades.length; i++) {
      const t = trades[i];
      const isCurrent = i === currentIdx;
      const isLong = t.direction === 'BULLISH';
      const entryColor = isLong ? '#22c55e' : '#ef4444';

      // Entry marker
      markers.push({
        time: this.toChartTime(t.entry_time),
        position: isLong ? 'belowBar' : 'aboveBar',
        shape: isLong ? 'arrowUp' : 'arrowDown',
        color: isCurrent ? entryColor : '#666666',
        text: isCurrent ? `#${i + 1} ${t.direction[0]} Entry ${t.entry.toFixed(2)}` : '',
        size: isCurrent ? 2 : 1,
      });

      // Exit marker
      markers.push({
        time: this.toChartTime(t.exit_time),
        position: 'aboveBar',
        shape: 'circle',
        color: isCurrent ? (t.pnl >= 0 ? '#22c55e' : '#ef4444') : '#666666',
        text: isCurrent ? `Exit ${t.exit.toFixed(2)} (${t.pnl >= 0 ? '+' : ''}${t.pnl.toFixed(2)})` : '',
        size: isCurrent ? 2 : 1,
      });
    }

    // Sort markers by time (required by lightweight-charts)
    markers.sort((a, b) => {
      const ta = a.time as number;
      const tb = b.time as number;
      return ta - tb;
    });

    this.candleSeries.setMarkers(markers);

    // Price lines for current trade
    if (currentIdx >= 0 && currentIdx < trades.length) {
      const t = trades[currentIdx];
      this.candleSeries.createPriceLine({
        price: t.entry,
        color: '#3b82f6',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'Entry',
      });
      this.candleSeries.createPriceLine({
        price: t.sl,
        color: '#ef4444',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'SL',
      });
      if (t.sl_final && t.sl_final !== t.sl) {
        this.candleSeries.createPriceLine({
          price: t.sl_final,
          color: '#f59e0b',
          lineWidth: 1,
          lineStyle: LineStyle.Dotted,
          axisLabelVisible: true,
          title: 'SL Final',
        });
      }
    }
  }

  /** Focus chart time range on a specific trade */
  focusTrade(trade: BacktestTrade, paddingBars: number = 20): void {
    if (!this.chart || !this.candles.length) return;

    const entryTime = this.toChartTime(trade.entry_time) as number;
    const exitTime = this.toChartTime(trade.exit_time) as number;

    // Find candle indices
    let startIdx = this.candles.findIndex(c => (c.time as number) >= entryTime);
    let endIdx = this.candles.findIndex(c => (c.time as number) >= exitTime);
    if (startIdx < 0) startIdx = 0;
    if (endIdx < 0) endIdx = this.candles.length - 1;

    startIdx = Math.max(0, startIdx - paddingBars);
    endIdx = Math.min(this.candles.length - 1, endIdx + paddingBars);

    this.chart.timeScale().setVisibleLogicalRange({
      from: startIdx,
      to: endIdx,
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

  /** Take a screenshot as data URL */
  screenshot(): string | null {
    if (!this.chart) return null;
    const canvas = this.chart.takeScreenshot();
    return canvas.toDataURL('image/png');
  }

  /** Dispose chart completely */
  destroy(): void {
    this.clearPrimitives();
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

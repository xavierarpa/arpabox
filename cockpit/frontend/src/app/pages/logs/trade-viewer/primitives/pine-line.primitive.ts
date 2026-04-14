/**
 * Pine Line Primitive — renders lines with solid/dashed/dotted styles.
 */
import {
  ISeriesPrimitive,
  ISeriesPrimitivePaneView,
  ISeriesPrimitivePaneRenderer,
  SeriesAttachedParameter,
  IChartApiBase,
  ISeriesApi,
  SeriesType,
  Time,
} from 'lightweight-charts';
import { BitmapCoordinatesRenderingScope, CanvasRenderingTarget2D } from 'fancy-canvas';

interface LineItem {
  t1: Time;
  t2: Time;
  y1: number;
  y2: number;
  color: string;
  style: string;
  width: number;
}

interface ScreenLine {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  style: string;
  width: number;
}

class PineLineRenderer implements ISeriesPrimitivePaneRenderer {
  private _items: ScreenLine[] = [];

  update(items: ScreenLine[]): void {
    this._items = items;
  }

  draw(target: CanvasRenderingTarget2D): void {
    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context;
      const hr = scope.horizontalPixelRatio;
      const vr = scope.verticalPixelRatio;

      for (const ln of this._items) {
        ctx.strokeStyle = ln.color;
        ctx.lineWidth = Math.max(1, Math.round(ln.width * hr));

        if (ln.style === 'dashed') ctx.setLineDash([6 * hr, 3 * hr]);
        else if (ln.style === 'dotted') ctx.setLineDash([2 * hr, 2 * hr]);
        else ctx.setLineDash([]);

        ctx.beginPath();
        ctx.moveTo(Math.round(ln.x1 * hr), Math.round(ln.y1 * vr));
        ctx.lineTo(Math.round(ln.x2 * hr), Math.round(ln.y2 * vr));
        ctx.stroke();
      }

      ctx.setLineDash([]);
    });
  }
}

class PineLineView implements ISeriesPrimitivePaneView {
  private _source: PineLinePrimitive;
  private _renderer = new PineLineRenderer();

  constructor(source: PineLinePrimitive) {
    this._source = source;
  }

  update(): void {
    const chart = this._source.chart;
    const series = this._source.series;
    if (!chart || !series) return;

    const ts = chart.timeScale();
    const items: ScreenLine[] = [];

    for (const ln of this._source.items) {
      const x1 = ts.timeToCoordinate(ln.t1);
      const x2 = ts.timeToCoordinate(ln.t2);
      const y1 = series.priceToCoordinate(ln.y1);
      const y2 = series.priceToCoordinate(ln.y2);
      if (x1 == null || x2 == null || y1 == null || y2 == null) continue;
      items.push({ x1, y1, x2, y2, color: ln.color, style: ln.style || 'solid', width: ln.width || 1 });
    }
    this._renderer.update(items);
  }

  renderer(): ISeriesPrimitivePaneRenderer {
    return this._renderer;
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'bottom';
  }
}

export class PineLinePrimitive implements ISeriesPrimitive<Time> {
  items: LineItem[];
  chart: IChartApiBase<Time> | null = null;
  series: ISeriesApi<SeriesType, Time> | null = null;
  private _views: PineLineView[];

  constructor(items: LineItem[]) {
    this.items = items;
    this._views = [new PineLineView(this)];
  }

  attached(param: SeriesAttachedParameter<Time, SeriesType>): void {
    this.chart = param.chart;
    this.series = param.series;
  }

  detached(): void {
    this.chart = null;
    this.series = null;
  }

  updateAllViews(): void {
    this._views.forEach(v => v.update());
  }

  paneViews(): readonly ISeriesPrimitivePaneView[] {
    return this._views;
  }
}

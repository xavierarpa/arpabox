/**
 * Pine Box Primitive — renders filled/bordered rectangles on the chart pane.
 * Matches the PineBoxPrimitive from charts.html.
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

interface BoxItem {
  t1: Time;
  t2: Time;
  top: number;
  bottom: number;
  bgColor: string;
  borderColor: string;
  borderWidth: number;
}

interface ScreenBox {
  x1: number;
  x2: number;
  y1: number;
  y2: number;
  bgColor: string;
  borderColor: string;
  borderWidth: number;
}

class PineBoxRenderer implements ISeriesPrimitivePaneRenderer {
  private _items: ScreenBox[] = [];

  update(items: ScreenBox[]): void {
    this._items = items;
  }

  draw(target: CanvasRenderingTarget2D): void {
    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context;
      const hr = scope.horizontalPixelRatio;
      const vr = scope.verticalPixelRatio;

      for (const bx of this._items) {
        const x = Math.round(Math.min(bx.x1, bx.x2) * hr);
        const y = Math.round(Math.min(bx.y1, bx.y2) * vr);
        const w = Math.round(Math.abs(bx.x2 - bx.x1) * hr);
        const h = Math.round(Math.abs(bx.y2 - bx.y1) * vr);

        if (bx.bgColor && bx.bgColor !== 'transparent') {
          ctx.fillStyle = bx.bgColor;
          ctx.fillRect(x, y, w, h);
        }
        if (bx.borderColor && bx.borderWidth > 0) {
          ctx.strokeStyle = bx.borderColor;
          ctx.lineWidth = Math.max(1, Math.round(bx.borderWidth * hr));
          ctx.strokeRect(x, y, w, h);
        }
      }
    });
  }
}

class PineBoxView implements ISeriesPrimitivePaneView {
  private _source: PineBoxPrimitive;
  private _renderer = new PineBoxRenderer();

  constructor(source: PineBoxPrimitive) {
    this._source = source;
  }

  update(): void {
    const chart = this._source.chart;
    const series = this._source.series;
    if (!chart || !series) return;

    const ts = chart.timeScale();
    const items: ScreenBox[] = [];

    for (const bx of this._source.items) {
      const x1 = ts.timeToCoordinate(bx.t1);
      const x2 = ts.timeToCoordinate(bx.t2);
      const y1 = series.priceToCoordinate(bx.top);
      const y2 = series.priceToCoordinate(bx.bottom);
      if (x1 == null || x2 == null || y1 == null || y2 == null) continue;
      items.push({ x1, x2, y1, y2, bgColor: bx.bgColor, borderColor: bx.borderColor, borderWidth: bx.borderWidth });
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

export class PineBoxPrimitive implements ISeriesPrimitive<Time> {
  items: BoxItem[];
  chart: IChartApiBase<Time> | null = null;
  series: ISeriesApi<SeriesType, Time> | null = null;
  private _views: PineBoxView[];

  constructor(items: BoxItem[]) {
    this.items = items;
    this._views = [new PineBoxView(this)];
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

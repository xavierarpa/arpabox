/**
 * Pine Label Primitive — renders circle dots with text labels.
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

interface LabelItem {
  t: Time;
  y: number;
  text: string;
  color: string;
  textcolor: string;
  style: string;
}

interface ScreenLabel {
  x: number;
  y: number;
  text: string;
  color: string;
  textcolor: string;
  style: string;
}

class PineLabelRenderer implements ISeriesPrimitivePaneRenderer {
  private _items: ScreenLabel[] = [];

  update(items: ScreenLabel[]): void {
    this._items = items;
  }

  draw(target: CanvasRenderingTarget2D): void {
    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context;
      const hr = scope.horizontalPixelRatio;
      const vr = scope.verticalPixelRatio;

      for (const lb of this._items) {
        const x = Math.round(lb.x * hr);
        const y = Math.round(lb.y * vr);

        // Circle dot
        ctx.fillStyle = lb.color;
        ctx.beginPath();
        ctx.arc(x, y, 3 * hr, 0, Math.PI * 2);
        ctx.fill();

        // Text
        ctx.font = `bold ${Math.round(9 * hr)}px sans-serif`;
        ctx.fillStyle = lb.textcolor;
        ctx.textAlign = 'center';
        const yOffset = lb.style === 'label_up' ? -8 * vr : 12 * vr;
        ctx.fillText(lb.text, x, y + yOffset);
      }
    });
  }
}

class PineLabelView implements ISeriesPrimitivePaneView {
  private _source: PineLabelPrimitive;
  private _renderer = new PineLabelRenderer();

  constructor(source: PineLabelPrimitive) {
    this._source = source;
  }

  update(): void {
    const chart = this._source.chart;
    const series = this._source.series;
    if (!chart || !series) return;

    const ts = chart.timeScale();
    const items: ScreenLabel[] = [];

    for (const lb of this._source.items) {
      const x = ts.timeToCoordinate(lb.t);
      const y = series.priceToCoordinate(lb.y);
      if (x == null || y == null) continue;
      items.push({ x, y, text: lb.text, color: lb.color, textcolor: lb.textcolor, style: lb.style });
    }
    this._renderer.update(items);
  }

  renderer(): ISeriesPrimitivePaneRenderer {
    return this._renderer;
  }

  zOrder(): 'bottom' | 'normal' | 'top' {
    return 'normal';
  }
}

export class PineLabelPrimitive implements ISeriesPrimitive<Time> {
  items: LabelItem[];
  chart: IChartApiBase<Time> | null = null;
  series: ISeriesApi<SeriesType, Time> | null = null;
  private _views: PineLabelView[];

  constructor(items: LabelItem[]) {
    this.items = items;
    this._views = [new PineLabelView(this)];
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

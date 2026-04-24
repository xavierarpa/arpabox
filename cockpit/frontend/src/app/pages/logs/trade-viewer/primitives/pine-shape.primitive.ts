/**
 * Pine Shape Primitive — renders plotshape / plotchar / plotarrow markers
 * (triangleup, triangledown, circle, cross, xcross, arrowup, arrowdown,
 * square, diamond, flag) with location-aware placement
 * (abovebar, belowbar, absolute, top, bottom).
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
import { CanvasRenderingTarget2D } from 'fancy-canvas';

interface ShapeItem {
  t: Time;
  y: number;
  shape: string;
  location: string;
  color: string;
  text: string;
}

interface ScreenShape {
  x: number;
  y: number;
  shape: string;
  color: string;
  text: string;
}

const PX_SIZE = 6;      // half-extent in logical pixels
const ABOVE_GAP = 10;   // px above the bar high for abovebar shapes
const BELOW_GAP = 10;   // px below the bar low for belowbar shapes

class PineShapeRenderer implements ISeriesPrimitivePaneRenderer {
  private _items: ScreenShape[] = [];

  update(items: ScreenShape[]): void {
    this._items = items;
  }

  draw(target: CanvasRenderingTarget2D): void {
    target.useBitmapCoordinateSpace((scope) => {
      const ctx = scope.context;
      const hr = scope.horizontalPixelRatio;
      const vr = scope.verticalPixelRatio;
      const s = PX_SIZE * hr;

      for (const sh of this._items) {
        const x = Math.round(sh.x * hr);
        const y = Math.round(sh.y * vr);

        ctx.fillStyle = sh.color;
        ctx.strokeStyle = sh.color;
        ctx.lineWidth = Math.max(1, hr);

        this._drawShape(ctx, sh.shape, x, y, s);

        if (sh.text) {
          ctx.font = `${Math.round(9 * hr)}px sans-serif`;
          ctx.fillStyle = sh.color;
          ctx.textAlign = 'center';
          ctx.fillText(sh.text, x, y - s - 3 * hr);
        }
      }
    });
  }

  private _drawShape(
    ctx: CanvasRenderingContext2D, shape: string, x: number, y: number, s: number,
  ): void {
    switch (shape) {
      case 'triangleup':
        ctx.beginPath();
        ctx.moveTo(x, y - s);
        ctx.lineTo(x + s, y + s);
        ctx.lineTo(x - s, y + s);
        ctx.closePath();
        ctx.fill();
        break;
      case 'triangledown':
        ctx.beginPath();
        ctx.moveTo(x, y + s);
        ctx.lineTo(x + s, y - s);
        ctx.lineTo(x - s, y - s);
        ctx.closePath();
        ctx.fill();
        break;
      case 'arrowup':
        ctx.beginPath();
        ctx.moveTo(x, y - s);
        ctx.lineTo(x + s * 0.7, y);
        ctx.lineTo(x + s * 0.3, y);
        ctx.lineTo(x + s * 0.3, y + s);
        ctx.lineTo(x - s * 0.3, y + s);
        ctx.lineTo(x - s * 0.3, y);
        ctx.lineTo(x - s * 0.7, y);
        ctx.closePath();
        ctx.fill();
        break;
      case 'arrowdown':
        ctx.beginPath();
        ctx.moveTo(x, y + s);
        ctx.lineTo(x + s * 0.7, y);
        ctx.lineTo(x + s * 0.3, y);
        ctx.lineTo(x + s * 0.3, y - s);
        ctx.lineTo(x - s * 0.3, y - s);
        ctx.lineTo(x - s * 0.3, y);
        ctx.lineTo(x - s * 0.7, y);
        ctx.closePath();
        ctx.fill();
        break;
      case 'square':
        ctx.fillRect(x - s, y - s, s * 2, s * 2);
        break;
      case 'diamond':
        ctx.beginPath();
        ctx.moveTo(x, y - s);
        ctx.lineTo(x + s, y);
        ctx.lineTo(x, y + s);
        ctx.lineTo(x - s, y);
        ctx.closePath();
        ctx.fill();
        break;
      case 'cross':
        ctx.beginPath();
        ctx.moveTo(x - s, y);
        ctx.lineTo(x + s, y);
        ctx.moveTo(x, y - s);
        ctx.lineTo(x, y + s);
        ctx.stroke();
        break;
      case 'xcross':
        ctx.beginPath();
        ctx.moveTo(x - s, y - s);
        ctx.lineTo(x + s, y + s);
        ctx.moveTo(x - s, y + s);
        ctx.lineTo(x + s, y - s);
        ctx.stroke();
        break;
      case 'flag':
        ctx.beginPath();
        ctx.moveTo(x - s * 0.2, y + s);
        ctx.lineTo(x - s * 0.2, y - s);
        ctx.lineTo(x + s, y - s * 0.6);
        ctx.lineTo(x - s * 0.2, y - s * 0.2);
        ctx.closePath();
        ctx.fill();
        break;
      case 'circle':
      default:
        ctx.beginPath();
        ctx.arc(x, y, s * 0.8, 0, Math.PI * 2);
        ctx.fill();
        break;
    }
  }
}

class PineShapeView implements ISeriesPrimitivePaneView {
  private _source: PineShapePrimitive;
  private _renderer = new PineShapeRenderer();

  constructor(source: PineShapePrimitive) {
    this._source = source;
  }

  update(): void {
    const chart = this._source.chart;
    const series = this._source.series;
    if (!chart || !series) return;

    const ts = chart.timeScale();
    const items: ScreenShape[] = [];

    for (const sh of this._source.items) {
      const x = ts.timeToCoordinate(sh.t);
      if (x == null) continue;
      let y: number | null = null;
      if (sh.location === 'abovebar' || sh.location === 'belowbar') {
        // Use the bar's high/low if we can resolve it; otherwise fall back to y.
        const yFromPrice = series.priceToCoordinate(sh.y);
        if (yFromPrice == null) continue;
        y = yFromPrice + (sh.location === 'abovebar' ? -ABOVE_GAP : BELOW_GAP);
      } else if (sh.location === 'top') {
        y = 8;
      } else if (sh.location === 'bottom') {
        // Pane height is not directly available; use a sentinel that the renderer clamps.
        y = (chart as unknown as { chartElement?(): HTMLElement }).chartElement?.()?.clientHeight
          ? (chart as unknown as { chartElement(): HTMLElement }).chartElement().clientHeight - 16
          : 200;
      } else {
        // absolute
        y = series.priceToCoordinate(sh.y);
      }
      if (y == null) continue;
      items.push({ x, y, shape: sh.shape, color: sh.color, text: sh.text });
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

export class PineShapePrimitive implements ISeriesPrimitive<Time> {
  items: ShapeItem[];
  chart: IChartApiBase<Time> | null = null;
  series: ISeriesApi<SeriesType, Time> | null = null;
  private _views: PineShapeView[];

  constructor(items: ShapeItem[]) {
    this.items = items;
    this._views = [new PineShapeView(this)];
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

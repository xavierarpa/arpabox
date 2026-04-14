// pine-runtime.ts — Lightweight Pine Script runtime for TypeScript/Angular.
//
// Auto-exported by pine2ts. Import this file in your Angular project:
//   import { PineRuntime, na, nz } from './pine-runtime';

// ─── Core types ─────────────────────────────────────────────────────────────

export type PineNA = null | undefined;
export type PineFloat = number | PineNA;
export type PineInt = number | PineNA;
export type PineBool = boolean | PineNA;
export type PineString = string | PineNA;
export type PineColor = string | PineNA;

// ─── Series ─────────────────────────────────────────────────────────────────

export class Series<T = number> {
  private _data: T[] = [];

  push(value: T): void {
    this._data.push(value);
  }

  get(barsBack: number = 0): T | undefined {
    const idx = this._data.length - 1 - barsBack;
    return idx >= 0 ? this._data[idx] : undefined;
  }

  get current(): T | undefined {
    return this._data[this._data.length - 1];
  }

  get length(): number {
    return this._data.length;
  }

  toArray(): T[] {
    return [...this._data];
  }
}

// ─── na / nz helpers ────────────────────────────────────────────────────────

export function isNa(value: unknown): value is PineNA {
  return value === null || value === undefined || (typeof value === 'number' && isNaN(value));
}

export const na = null;

export function nz<T>(value: T | PineNA, replacement?: T): T {
  if (isNa(value)) {
    return replacement !== undefined ? replacement : (0 as unknown as T);
  }
  return value;
}

// ─── Safe arithmetic ────────────────────────────────────────────────────────

export function _add(a: PineFloat, b: PineFloat): PineFloat {
  if (isNa(a) || isNa(b)) return null;
  return a + b;
}

export function _sub(a: PineFloat, b: PineFloat): PineFloat {
  if (isNa(a) || isNa(b)) return null;
  return a - b;
}

export function _mul(a: PineFloat, b: PineFloat): PineFloat {
  if (isNa(a) || isNa(b)) return null;
  return a * b;
}

export function _div(a: PineFloat, b: PineFloat): PineFloat {
  if (isNa(a) || isNa(b) || b === 0) return null;
  return a / b;
}

export function _mod(a: PineFloat, b: PineFloat): PineFloat {
  if (isNa(a) || isNa(b) || b === 0) return null;
  return a % b;
}

export function _neg(a: PineFloat): PineFloat {
  if (isNa(a)) return null;
  return -a;
}

export function _cmp(a: PineFloat, b: PineFloat, op: string): boolean {
  if (isNa(a) || isNa(b)) return false;
  switch (op) {
    case '>': return a > b;
    case '<': return a < b;
    case '>=': return a >= b;
    case '<=': return a <= b;
    default: return false;
  }
}

// ─── String helpers ─────────────────────────────────────────────────────────

export function strTostring(value: unknown): string {
  if (isNa(value)) return 'NaN';
  return String(value);
}

// ─── Array helpers ──────────────────────────────────────────────────────────

export const array = {
  new<T>(): T[] { return []; },
  push<T>(arr: T[], val: T): void { arr.push(val); },
  get<T>(arr: T[], idx: number): T | undefined { return arr[idx]; },
  set<T>(arr: T[], idx: number, val: T): void { arr[idx] = val; },
  remove<T>(arr: T[], idx: number): T | undefined { return arr.splice(idx, 1)[0]; },
  size<T>(arr: T[]): number { return arr.length; },
  last<T>(arr: T[]): T | undefined { return arr[arr.length - 1]; },
  from<T>(...values: T[]): T[] { return [...values]; },
};

// ─── Math helpers ───────────────────────────────────────────────────────────

export const pineMath = {
  abs: (x: PineFloat): PineFloat => isNa(x) ? null : Math.abs(x),
  max: (a: PineFloat, b: PineFloat): PineFloat => (isNa(a) || isNa(b)) ? null : Math.max(a, b),
  min: (a: PineFloat, b: PineFloat): PineFloat => (isNa(a) || isNa(b)) ? null : Math.min(a, b),
  round: (x: PineFloat, precision?: number): PineFloat => {
    if (isNa(x)) return null;
    if (precision !== undefined) {
      const f = 10 ** precision;
      return Math.round(x * f) / f;
    }
    return Math.round(x);
  },
  floor: (x: PineFloat): PineFloat => isNa(x) ? null : Math.floor(x),
  ceil: (x: PineFloat): PineFloat => isNa(x) ? null : Math.ceil(x),
  sqrt: (x: PineFloat): PineFloat => isNa(x) ? null : Math.sqrt(x),
  pow: (base: PineFloat, exp: PineFloat): PineFloat =>
    (isNa(base) || isNa(exp)) ? null : Math.pow(base, exp),
  log: (x: PineFloat): PineFloat => isNa(x) ? null : Math.log(x),
  log10: (x: PineFloat): PineFloat => isNa(x) ? null : Math.log10(x),
  sign: (x: PineFloat): PineFloat => isNa(x) ? null : Math.sign(x),
};

// ─── Color module ───────────────────────────────────────────────────────────

export const color = {
  new: (r: number, g: number, b: number, transp: number = 0): string => {
    const a = Math.round((100 - transp) * 2.55);
    return `rgba(${r},${g},${b},${(a / 255).toFixed(2)})`;
  },
  rgb: (r: number, g: number, b: number, transp: number = 0): string =>
    color.new(r, g, b, transp),

  // Named colors
  red: '#ff0000',
  green: '#00ff00',
  blue: '#0000ff',
  white: '#ffffff',
  black: '#000000',
  orange: '#ff9800',
  yellow: '#ffeb3b',
  purple: '#9c27b0',
  aqua: '#00bcd4',
  gray: '#9e9e9e',
  lime: '#cddc39',
  maroon: '#880000',
  navy: '#000080',
  olive: '#808000',
  silver: '#c0c0c0',
  teal: '#008080',
  fuchsia: '#ff00ff',
};

// ─── Technical Analysis ─────────────────────────────────────────────────────

export const ta = {
  sma(src: Series<PineFloat>, length: number): PineFloat {
    if (src.length < length) return null;
    let sum = 0;
    let count = 0;
    for (let i = 0; i < length; i++) {
      const v = src.get(i);
      if (!isNa(v)) { sum += v; count++; }
    }
    return count > 0 ? sum / count : null;
  },

  ema(src: Series<PineFloat>, length: number): PineFloat {
    if (src.length < 1) return null;
    const k = 2 / (length + 1);
    // Simplified: use SMA for first value, then EMA
    const current = src.get(0);
    const prev = src.get(1);
    if (isNa(current)) return null;
    if (isNa(prev)) return current;
    return current * k + prev * (1 - k);
  },

  rsi(src: Series<PineFloat>, length: number): PineFloat {
    if (src.length < length + 1) return null;
    let gainSum = 0, lossSum = 0;
    for (let i = 0; i < length; i++) {
      const curr = src.get(i);
      const prev = src.get(i + 1);
      if (isNa(curr) || isNa(prev)) continue;
      const diff = curr - prev;
      if (diff > 0) gainSum += diff;
      else lossSum += Math.abs(diff);
    }
    const avgGain = gainSum / length;
    const avgLoss = lossSum / length;
    if (avgLoss === 0) return 100;
    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
  },

  atr(rt: PineRuntime, length: number): PineFloat {
    if (rt.barIndex < length) return null;
    let sum = 0;
    for (let i = 0; i < length; i++) {
      const h = rt.high.get(i);
      const l = rt.low.get(i);
      const pc = rt.close.get(i + 1);
      if (isNa(h) || isNa(l)) continue;
      const tr = isNa(pc)
        ? h - l
        : Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
      sum += tr;
    }
    return sum / length;
  },

  change(src: Series<PineFloat>, length: number = 1): PineFloat {
    const curr = src.get(0);
    const prev = src.get(length);
    if (isNa(curr) || isNa(prev)) return null;
    return curr - prev;
  },

  highest(src: Series<PineFloat>, length: number): PineFloat {
    let max: PineFloat = null;
    for (let i = 0; i < length; i++) {
      const v = src.get(i);
      if (!isNa(v) && (isNa(max) || v > max!)) max = v;
    }
    return max;
  },

  lowest(src: Series<PineFloat>, length: number): PineFloat {
    let min: PineFloat = null;
    for (let i = 0; i < length; i++) {
      const v = src.get(i);
      if (!isNa(v) && (isNa(min) || v < min!)) min = v;
    }
    return min;
  },

  crossover(a: Series<PineFloat>, b: Series<PineFloat> | number): boolean {
    const aCurr = a.get(0), aPrev = a.get(1);
    const bCurr = typeof b === 'number' ? b : b.get(0);
    const bPrev = typeof b === 'number' ? b : b.get(1);
    if (isNa(aCurr) || isNa(aPrev) || isNa(bCurr) || isNa(bPrev)) return false;
    return aPrev! <= bPrev! && aCurr! > bCurr!;
  },

  crossunder(a: Series<PineFloat>, b: Series<PineFloat> | number): boolean {
    const aCurr = a.get(0), aPrev = a.get(1);
    const bCurr = typeof b === 'number' ? b : b.get(0);
    const bPrev = typeof b === 'number' ? b : b.get(1);
    if (isNa(aCurr) || isNa(aPrev) || isNa(bCurr) || isNa(bPrev)) return false;
    return aPrev! >= bPrev! && aCurr! < bCurr!;
  },

  pivothigh(src: Series<PineFloat>, leftBars: number, rightBars: number): PineFloat {
    if (src.length < leftBars + rightBars + 1) return null;
    const pivotIdx = rightBars;
    const pivotVal = src.get(pivotIdx);
    if (isNa(pivotVal)) return null;
    for (let i = 0; i < leftBars + rightBars + 1; i++) {
      if (i === pivotIdx) continue;
      const v = src.get(i);
      if (!isNa(v) && v! >= pivotVal!) return null;
    }
    return pivotVal;
  },

  pivotlow(src: Series<PineFloat>, leftBars: number, rightBars: number): PineFloat {
    if (src.length < leftBars + rightBars + 1) return null;
    const pivotIdx = rightBars;
    const pivotVal = src.get(pivotIdx);
    if (isNa(pivotVal)) return null;
    for (let i = 0; i < leftBars + rightBars + 1; i++) {
      if (i === pivotIdx) continue;
      const v = src.get(i);
      if (!isNa(v) && v! <= pivotVal!) return null;
    }
    return pivotVal;
  },
};

// ─── Bar state ──────────────────────────────────────────────────────────────

export const barstate = {
  islast: false,
  isfirst: false,
  isconfirmed: true,
  isrealtime: false,
  isnew: true,
  ishistory: true,
};

// ─── Drawing objects ────────────────────────────────────────────────────────

export interface BoxDrawing {
  id: number;
  left: number; top: number; right: number; bottom: number;
  borderColor: PineColor; bgColor: PineColor;
  borderWidth: number; borderStyle: string;
  text: string; textColor: PineColor;
}

export interface LineDrawing {
  id: number;
  x1: number; y1: number; x2: number; y2: number;
  color: PineColor; width: number; style: string;
  extend: string;
}

export interface LabelDrawing {
  id: number;
  x: number; y: number;
  text: string; color: PineColor;
  textColor: PineColor; style: string;
  size: string;
}

// ─── Plot output ────────────────────────────────────────────────────────────

export interface PlotOutput {
  name: string;
  values: PineFloat[];
  color?: PineColor;
  linewidth?: number;
  style?: string;
}

export interface PlotShapeOutput {
  name: string;
  entries: Array<{ bar: number; value: PineFloat; shape: string; color: PineColor; text: string }>;
}

// ─── Runtime ────────────────────────────────────────────────────────────────

export interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume?: number;
}

export interface PineSettings {
  indicator: string;
  inputs: Array<Record<string, unknown>>;
  styles: Array<Record<string, unknown>>;
}

export class PineRuntime {
  // OHLCV series
  open = new Series<PineFloat>();
  high = new Series<PineFloat>();
  low = new Series<PineFloat>();
  close = new Series<PineFloat>();
  volume = new Series<PineFloat>();
  time = new Series<PineFloat>();

  barIndex = 0;
  lastBarIndex = 0;

  // Persistent state
  state: Record<string, unknown> = {};

  // Input values (populated from settings)
  private _inputs: Record<string, unknown> = {};

  // Drawing storage
  boxes: BoxDrawing[] = [];
  lines: LineDrawing[] = [];
  labels: LabelDrawing[] = [];
  private _nextDrawingId = 1;

  // Plot outputs
  plots: Record<string, PlotOutput> = {};
  plotShapes: Record<string, PlotShapeOutput> = {};

  // Settings
  settings: PineSettings = { indicator: '', inputs: [], styles: [] };

  constructor(settings?: PineSettings) {
    if (settings) {
      this.settings = settings;
      for (const inp of settings.inputs) {
        const key = (inp['key'] ?? inp['title'] ?? '') as string;
        if (key) this._inputs[key] = inp['defval'];
      }
    }
  }

  // ─── Feed candles ───────────────────────────────────────────────────

  feedCandle(candle: Candle): void {
    this.open.push(candle.open);
    this.high.push(candle.high);
    this.low.push(candle.low);
    this.close.push(candle.close);
    this.volume.push(candle.volume ?? 0);
    this.time.push(candle.time);
    this.barIndex = this.open.length - 1;
  }

  // ─── Series access ─────────────────────────────────────────────────

  seriesGet<T>(series: Series<T> | T, barsBack: number): T | undefined {
    if (series instanceof Series) return series.get(barsBack);
    return series;
  }

  // ─── Input accessors ──────────────────────────────────────────────

  inputBool(defval: boolean, title?: string, group?: string): boolean {
    const key = this._inputKey(title, group);
    const v = this._inputs[key];
    return typeof v === 'boolean' ? v : defval;
  }

  inputInt(defval: number, title?: string, group?: string): number {
    const key = this._inputKey(title, group);
    const v = this._inputs[key];
    return typeof v === 'number' ? v : defval;
  }

  inputFloat(defval: number, title?: string, group?: string): number {
    return this.inputInt(defval, title, group);
  }

  inputString(defval: string, title?: string, group?: string): string {
    const key = this._inputKey(title, group);
    const v = this._inputs[key];
    return typeof v === 'string' ? v : defval;
  }

  inputColor(defval: string, title?: string, group?: string): string {
    return this.inputString(defval, title, group);
  }

  inputSource(defval: string, title?: string, group?: string): Series<PineFloat> {
    const src = this.inputString(defval, title, group);
    const map: Record<string, Series<PineFloat>> = {
      open: this.open, high: this.high, low: this.low,
      close: this.close, volume: this.volume,
    };
    return map[src] ?? this.close;
  }

  inputSession(defval: string, title?: string, group?: string): string {
    return this.inputString(defval, title, group);
  }

  setInput(key: string, value: unknown): void {
    this._inputs[key] = value;
  }

  private _inputKey(title?: string, group?: string): string {
    if (group && title) return `${group}::${title}`;
    return title ?? '';
  }

  // ─── Plotting ─────────────────────────────────────────────────────

  plot(value: PineFloat, title?: string, color?: PineColor, linewidth?: number, style?: string): void {
    const name = title ?? `plot_${Object.keys(this.plots).length}`;
    if (!this.plots[name]) {
      this.plots[name] = { name, values: [], color, linewidth, style };
    }
    this.plots[name].values.push(value);
  }

  plotshape(
    series: PineFloat | boolean,
    title?: string, style?: string,
    location?: string, color?: PineColor,
    text?: string, textcolor?: PineColor,
  ): void {
    const name = title ?? `shape_${Object.keys(this.plotShapes).length}`;
    if (!this.plotShapes[name]) {
      this.plotShapes[name] = { name, entries: [] };
    }
    const val = typeof series === 'boolean' ? (series ? this.close.current ?? null : null) : series;
    if (!isNa(val)) {
      this.plotShapes[name].entries.push({
        bar: this.barIndex, value: val, shape: style ?? 'circle', color: color ?? null,
        text: text ?? '',
      });
    }
  }

  hline(price: PineFloat, title?: string, color?: PineColor, linestyle?: string, linewidth?: number): void {
    this.plot(price, title ?? 'hline', color, linewidth, linestyle);
  }

  // ─── Drawing: Box ─────────────────────────────────────────────────

  boxNew(
    left: number, top: number, right: number, bottom: number,
    borderColor?: PineColor, bgColor?: PineColor,
    borderWidth?: number, borderStyle?: string,
    text?: string, textColor?: PineColor,
  ): number {
    const id = this._nextDrawingId++;
    this.boxes.push({
      id, left, top, right, bottom,
      borderColor: borderColor ?? color.gray,
      bgColor: bgColor ?? null,
      borderWidth: borderWidth ?? 1,
      borderStyle: borderStyle ?? 'solid',
      text: text ?? '', textColor: textColor ?? null,
    });
    return id;
  }

  boxSetRight(id: number, right: number): void {
    const b = this.boxes.find(b => b.id === id);
    if (b) b.right = right;
  }

  boxSetTop(id: number, top: number): void {
    const b = this.boxes.find(b => b.id === id);
    if (b) b.top = top;
  }

  boxSetBottom(id: number, bottom: number): void {
    const b = this.boxes.find(b => b.id === id);
    if (b) b.bottom = bottom;
  }

  boxSetBgcolor(id: number, bgColor: PineColor): void {
    const b = this.boxes.find(b => b.id === id);
    if (b) b.bgColor = bgColor;
  }

  boxSetBorderColor(id: number, borderColor: PineColor): void {
    const b = this.boxes.find(b => b.id === id);
    if (b) b.borderColor = borderColor;
  }

  boxDelete(id: number): void {
    const idx = this.boxes.findIndex(b => b.id === id);
    if (idx >= 0) this.boxes.splice(idx, 1);
  }

  // ─── Drawing: Line ────────────────────────────────────────────────

  lineNew(
    x1: number, y1: number, x2: number, y2: number,
    lineColor?: PineColor, width?: number, style?: string, extend?: string,
  ): number {
    const id = this._nextDrawingId++;
    this.lines.push({
      id, x1, y1, x2, y2,
      color: lineColor ?? color.gray,
      width: width ?? 1,
      style: style ?? 'solid',
      extend: extend ?? 'none',
    });
    return id;
  }

  lineSetXy1(id: number, x: number, y: number): void {
    const l = this.lines.find(l => l.id === id);
    if (l) { l.x1 = x; l.y1 = y; }
  }

  lineSetXy2(id: number, x: number, y: number): void {
    const l = this.lines.find(l => l.id === id);
    if (l) { l.x2 = x; l.y2 = y; }
  }

  lineSetX2(id: number, x: number): void {
    const l = this.lines.find(l => l.id === id);
    if (l) l.x2 = x;
  }

  lineSetColor(id: number, c: PineColor): void {
    const l = this.lines.find(l => l.id === id);
    if (l) l.color = c;
  }

  lineSetStyle(id: number, style: string): void {
    const l = this.lines.find(l => l.id === id);
    if (l) l.style = style;
  }

  lineSetY1(id: number, y: number): void {
    const l = this.lines.find(l => l.id === id);
    if (l) l.y1 = y;
  }

  lineSetY2(id: number, y: number): void {
    const l = this.lines.find(l => l.id === id);
    if (l) l.y2 = y;
  }

  lineDelete(id: number): void {
    const idx = this.lines.findIndex(l => l.id === id);
    if (idx >= 0) this.lines.splice(idx, 1);
  }

  // ─── Drawing: Label ───────────────────────────────────────────────

  labelNew(
    x: number, y: number, text?: string,
    labelColor?: PineColor, textColor?: PineColor,
    style?: string, size?: string,
  ): number {
    const id = this._nextDrawingId++;
    this.labels.push({
      id, x, y,
      text: text ?? '',
      color: labelColor ?? color.gray,
      textColor: textColor ?? null,
      style: style ?? 'label_down',
      size: size ?? 'normal',
    });
    return id;
  }

  labelDelete(id: number): void {
    const idx = this.labels.findIndex(l => l.id === id);
    if (idx >= 0) this.labels.splice(idx, 1);
  }

  // ─── Time utilities ───────────────────────────────────────────────

  timeFunc(session: string, _resolution?: string): PineFloat {
    // Simplified: return current time (session filtering not implemented)
    return this.time.current ?? null;
  }

  // ─── Run full dataset ─────────────────────────────────────────────

  run(candles: Candle[], mainFn: (rt: PineRuntime) => void): void {
    this.lastBarIndex = candles.length - 1;
    for (let i = 0; i < candles.length; i++) {
      this.feedCandle(candles[i]);
      barstate.isfirst = i === 0;
      barstate.islast = i === candles.length - 1;
      barstate.ishistory = !barstate.islast;
      mainFn(this);
    }
  }
}

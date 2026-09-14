// pine-runtime.ts — Partial Pine Script runtime for TypeScript/Angular.
//
// Supported primitives (not TradingView broker-emulator equivalence):
// Series, ta.*, strategy, drawing artifacts, plotting, barstate, timeframe.
//
// Import in your Angular project:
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

  set(barsBack: number, value: T): void {
    const idx = this._data.length - 1 - barsBack;
    if (idx >= 0 && idx < this._data.length) this._data[idx] = value;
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

/**
 * Auto-dereference a Pine "series" value to its current scalar.
 *
 * In Pine Script, bare identifiers like `close`, `high`, `low`, `open` are
 * technically series, but in scalar contexts (arithmetic, comparison) they
 * resolve to the current bar's value. The codegen passes the whole array
 * into `_cmp`/`_add`/... so we flatten here.
 *
 * Rules:
 *   - Array → last element (current bar).
 *   - `Series` instance → `.current`.
 *   - Anything else → returned as-is.
 */
function _scalar<T>(v: T | T[] | Series<T>): T | undefined {
  if (v == null) return v as T | undefined;
  if (Array.isArray(v)) return v[v.length - 1];
  if (v instanceof Series) return v.current as T | undefined;
  if (typeof v === 'object' && 'valueOf' in v && typeof v.valueOf === 'function') {
    const primitive = v.valueOf();
    if (typeof primitive === 'number') return primitive as T;
  }
  return v as T;
}
export { _scalar };

export function isNa(value: unknown): value is PineNA {
  const v = _scalar(value as never);
  return v === null || v === undefined || (typeof v === 'number' && isNaN(v));
}

export const na = null;

export function nz<T>(value: T | PineNA, replacement?: T): T {
  const v = _scalar(value as never) as T | PineNA;
  if (isNa(v)) {
    return replacement !== undefined ? replacement : (0 as unknown as T);
  }
  return v as T;
}

// ─── Safe arithmetic ────────────────────────────────────────────────────────

export function _add(a: PineFloat, b: PineFloat): PineFloat {
  const x = _scalar(a as never) as PineFloat;
  const y = _scalar(b as never) as PineFloat;
  if (isNa(x) || isNa(y)) return null;
  return (x as number) + (y as number);
}

export function _sub(a: PineFloat, b: PineFloat): PineFloat {
  const x = _scalar(a as never) as PineFloat;
  const y = _scalar(b as never) as PineFloat;
  if (isNa(x) || isNa(y)) return null;
  return (x as number) - (y as number);
}

export function _mul(a: PineFloat, b: PineFloat): PineFloat {
  const x = _scalar(a as never) as PineFloat;
  const y = _scalar(b as never) as PineFloat;
  if (isNa(x) || isNa(y)) return null;
  return (x as number) * (y as number);
}

export function _div(a: PineFloat, b: PineFloat, integer = false): PineFloat {
  const x = _scalar(a as never) as PineFloat;
  const y = _scalar(b as never) as PineFloat;
  if (isNa(x) || isNa(y) || y === 0) return null;
  const result = (x as number) / (y as number);
  return integer ? Math.trunc(result) : result;
}

export function _mod(a: PineFloat, b: PineFloat): PineFloat {
  const x = _scalar(a as never) as PineFloat;
  const y = _scalar(b as never) as PineFloat;
  if (isNa(x) || isNa(y) || y === 0) return null;
  return (x as number) - (y as number) * Math.floor((x as number) / (y as number));
}

export function _neg(a: PineFloat): PineFloat {
  const x = _scalar(a as never) as PineFloat;
  if (isNa(x)) return null;
  return -(x as number);
}

export function _cmp(a: PineFloat, b: PineFloat, op: string, version = 6): PineBool {
  const x = _scalar(a as never) as PineFloat;
  const y = _scalar(b as never) as PineFloat;
  if (isNa(x) || isNa(y)) return version < 6 ? null : false;
  switch (op) {
    case '>': return (x as number) > (y as number);
    case '<': return (x as number) < (y as number);
    case '>=': return (x as number) >= (y as number);
    case '<=': return (x as number) <= (y as number);
    default: return false;
  }
}

export function _eq(a: unknown, b: unknown, negate = false, version = 6): PineBool {
  const x = _scalar(a as never);
  const y = _scalar(b as never);
  if (isNa(x) || isNa(y)) return version < 6 ? null : false;
  return negate ? x !== y : x === y;
}

export function _not(value: unknown, version = 6): PineBool {
  return isNa(value) && version < 6 ? null : !_scalar(value as never);
}

export function _logic(a: unknown, b: unknown, operator: 'and' | 'or'): PineBool {
  const x = _scalar(a as never);
  const y = _scalar(b as never);
  if (operator === 'and' && ((!isNa(x) && !x) || (!isNa(y) && !y))) return false;
  if (operator === 'or' && ((!isNa(x) && x) || (!isNa(y) && y))) return true;
  if (isNa(a) || isNa(b)) return null;
  return operator === 'and'
    ? Boolean(x) && Boolean(y)
    : Boolean(x) || Boolean(y);
}

/** Coerce a Pine value to a plain `number` (used for `for` bounds, array indices, etc.). */
export function _toNum(v: PineFloat | boolean | string | unknown): number {
  const x = _scalar(v as never);
  if (isNa(x)) return 0;
  if (typeof x === 'number') return x;
  if (typeof x === 'boolean') return x ? 1 : 0;
  const n = Number(x);
  return Number.isFinite(n) ? n : 0;
}

// ─── String helpers ─────────────────────────────────────────────────────────

export function strTostring(value: unknown, fmt?: string): string {
  value = _scalar(value as never);
  if (isNa(value)) return 'NaN';
  if (fmt && typeof value === 'number') {
    // Basic format support: fixed decimal places
    const match = fmt.match(/\.(\d+)f/);
    if (match) return value.toFixed(parseInt(match[1]));
  }
  return String(value);
}

export const str = {
  tostring: strTostring,
  contains(source: PineString, substr: PineString): boolean {
    if (isNa(source) || isNa(substr)) return false;
    return source.includes(substr);
  },
  length(s: PineString): PineInt {
    if (isNa(s)) return null;
    return s.length;
  },
  replace_all(source: PineString, target: PineString, replacement: PineString): PineString {
    if (isNa(source) || isNa(target) || isNa(replacement)) return null;
    return source.split(target).join(replacement);
  },
  lower(s: PineString): PineString {
    if (isNa(s)) return null;
    return s.toLowerCase();
  },
  upper(s: PineString): PineString {
    if (isNa(s)) return null;
    return s.toUpperCase();
  },
  startswith(s: PineString, prefix: PineString): boolean {
    if (isNa(s) || isNa(prefix)) return false;
    return s.startsWith(prefix);
  },
  endswith(s: PineString, suffix: PineString): boolean {
    if (isNa(s) || isNa(suffix)) return false;
    return s.endsWith(suffix);
  },
  substring(s: PineString, begin: number, end?: number): PineString {
    if (isNa(s)) return null;
    return s.substring(begin, end);
  },
};

export const format = {
  mintick: 'mintick' as const,
  percent: 'percent' as const,
  volume: 'volume' as const,
};

// ─── Array helpers ──────────────────────────────────────────────────────────

export const array = {
  new<T>(): T[] { return []; },
  new_float(size: number = 0, initval: PineFloat = null): PineFloat[] {
    return Array.from({ length: size }, () => initval);
  },
  new_int(size: number = 0, initval: number | null = null): (number | null)[] {
    return Array.from({ length: size }, () => initval);
  },
  new_bool(size: number = 0, initval: boolean = false): boolean[] {
    return Array.from({ length: size }, () => initval);
  },
  new_string(size: number = 0, initval: string = ''): string[] {
    return Array.from({ length: size }, () => initval);
  },
  new_line(size: number = 0, initval: number | null = null): (number | null)[] {
    return Array.from({ length: size }, () => initval);
  },
  new_box(size: number = 0, initval: number | null = null): (number | null)[] {
    return Array.from({ length: size }, () => initval);
  },
  new_label(size: number = 0, initval: number | null = null): (number | null)[] {
    return Array.from({ length: size }, () => initval);
  },
  push<T>(arr: T[], val: T): void { arr.push(val); },
  get<T>(arr: T[], idx: number): T | undefined { return arr[idx]; },
  set<T>(arr: T[], idx: number, val: T): void { arr[idx] = val; },
  remove<T>(arr: T[], idx: number): T | undefined { return arr.splice(idx, 1)[0]; },
  size<T>(arr: T[]): number { return arr.length; },
  last<T>(arr: T[]): T | undefined { return arr[arr.length - 1]; },
  first<T>(arr: T[]): T | undefined { return arr[0]; },
  from<T>(...values: T[]): T[] { return [...values]; },
  clear<T>(arr: T[]): void { arr.length = 0; },
  includes<T>(arr: T[], val: T): boolean { return arr.includes(val); },
  indexof<T>(arr: T[], val: T): number { return arr.indexOf(val); },
  sort<T>(arr: T[], order: number = 1): void {
    arr.sort((a, b) => {
      if (a < b) return -order;
      if (a > b) return order;
      return 0;
    });
  },
  slice<T>(arr: T[], begin?: number, end?: number): T[] { return arr.slice(begin, end); },
  copy<T>(arr: T[]): T[] { return [...arr]; },
  reverse<T>(arr: T[]): void { arr.reverse(); },
  concat<T>(a: T[], b: T[]): T[] { return [...a, ...b]; },
  pop<T>(arr: T[]): T | undefined { return arr.pop(); },
  shift<T>(arr: T[]): T | undefined { return arr.shift(); },
  unshift<T>(arr: T[], val: T): void { arr.unshift(val); },
  insert<T>(arr: T[], idx: number, val: T): void { arr.splice(idx, 0, val); },
  fill<T>(arr: T[], val: T, begin?: number, end?: number): void { arr.fill(val, begin, end); },
  min(arr: number[]): PineFloat {
    if (arr.length === 0) return null;
    return Math.min(...arr);
  },
  max(arr: number[]): PineFloat {
    if (arr.length === 0) return null;
    return Math.max(...arr);
  },
  sum(arr: number[]): number {
    return arr.reduce((a, b) => a + b, 0);
  },
  avg(arr: number[]): PineFloat {
    if (arr.length === 0) return null;
    return arr.reduce((a, b) => a + b, 0) / arr.length;
  },
};

// ─── Math helpers ───────────────────────────────────────────────────────────

type NumericInput = PineFloat | PineFloat[] | Series<PineFloat>;

export const pineMath = {
  abs: (x: NumericInput): PineFloat => {
    const value = _scalar<PineFloat>(x);
    return isNa(value) ? null : Math.abs(value);
  },
  max: (a: NumericInput, b: NumericInput): PineFloat => {
    const x = _scalar<PineFloat>(a);
    const y = _scalar<PineFloat>(b);
    if (isNa(x) || isNa(y)) return null;
    return Math.max(x, y);
  },
  min: (a: NumericInput, b: NumericInput): PineFloat => {
    const x = _scalar<PineFloat>(a);
    const y = _scalar<PineFloat>(b);
    if (isNa(x) || isNa(y)) return null;
    return Math.min(x, y);
  },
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
  avg: (...args: PineFloat[]): PineFloat => {
    const valid = args.filter(x => !isNa(x)) as number[];
    return valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
  },
  sum: (a: PineFloat, b: PineFloat): PineFloat => (isNa(a) || isNa(b)) ? null : a + b,
  pi: Math.PI,
  e: Math.E,
  phi: 1.618033988749895,
  rphi: 0.618033988749895,
  todegrees: (x: PineFloat): PineFloat => isNa(x) ? null : x * (180 / Math.PI),
  toradians: (x: PineFloat): PineFloat => isNa(x) ? null : x * (Math.PI / 180),
  sin: (x: PineFloat): PineFloat => isNa(x) ? null : Math.sin(x),
  cos: (x: PineFloat): PineFloat => isNa(x) ? null : Math.cos(x),
  tan: (x: PineFloat): PineFloat => isNa(x) ? null : Math.tan(x),
  asin: (x: PineFloat): PineFloat => isNa(x) ? null : Math.asin(x),
  acos: (x: PineFloat): PineFloat => isNa(x) ? null : Math.acos(x),
  atan: (x: PineFloat): PineFloat => isNa(x) ? null : Math.atan(x),
  exp: (x: PineFloat): PineFloat => isNa(x) ? null : Math.exp(x),
  random: (): number => Math.random(),
};

// ─── Color module ───────────────────────────────────────────────────────────

/**
 * Map a named CSS color (or pass-through hex/rgb) to a hex string.
 * Returned value is always either a `#` string, an `rgb(…)`, or the input
 * unchanged when unrecognised.
 */
function resolveNamedColor(raw: string): string {
  if (!raw || typeof raw !== 'string') return '#808080';
  const s = raw.trim();
  if (s.startsWith('#') || s.startsWith('rgb')) return s;
  const named: Record<string, string> = {
    red: '#ff0000', green: '#00ff00', blue: '#0000ff',
    white: '#ffffff', black: '#000000',
    orange: '#ff9800', yellow: '#ffeb3b', purple: '#9c27b0',
    aqua: '#00bcd4', gray: '#9e9e9e', grey: '#9e9e9e',
    lime: '#cddc39', maroon: '#880000', navy: '#000080',
    olive: '#808000', silver: '#c0c0c0', teal: '#008080',
    fuchsia: '#ff00ff',
  };
  return named[s.toLowerCase()] ?? s;
}

export const color = {
  new: (baseColor: string, transp: number = 0): string => {
    // Pine transp is 0 (opaque) … 100 (fully transparent).
    const alpha = Math.max(0, Math.min(1, (100 - transp) / 100));
    const resolved = resolveNamedColor(baseColor);

    if (resolved.startsWith('#')) {
      // Normalize #RGB / #RRGGBB / #RRGGBBAA to rgba() — this is supported
      // by every Canvas 2D and lightweight-charts consumer.
      const hex = resolved.slice(1);
      let r = 0, g = 0, b = 0;
      if (hex.length === 3) {
        r = parseInt(hex[0] + hex[0], 16);
        g = parseInt(hex[1] + hex[1], 16);
        b = parseInt(hex[2] + hex[2], 16);
      } else if (hex.length >= 6) {
        r = parseInt(hex.slice(0, 2), 16);
        g = parseInt(hex.slice(2, 4), 16);
        b = parseInt(hex.slice(4, 6), 16);
      }
      return `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
    }

    if (resolved.startsWith('rgb(')) {
      // Convert rgb(r,g,b) → rgba(r,g,b,a)
      return resolved.replace(/^rgb\(/, 'rgba(').replace(/\)$/, `,${alpha.toFixed(3)})`);
    }
    if (resolved.startsWith('rgba(')) {
      // Replace existing alpha.
      return resolved.replace(/,[\d.]+\)$/, `,${alpha.toFixed(3)})`);
    }

    // Unknown format — fall back to an opaque gray.
    return `rgba(128,128,128,${alpha.toFixed(3)})`;
  },
  rgb: (r: number, g: number, b: number, transp: number = 0): string => {
    const a = Math.max(0, Math.min(1, (100 - transp) / 100));
    return `rgba(${r},${g},${b},${a.toFixed(3)})`;
  },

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

// ─── line/box/label style constants ─────────────────────────────────────────

export const line = {
  style_solid: 'solid',
  style_dashed: 'dashed',
  style_dotted: 'dotted',
  style_arrow_left: 'arrow_left',
  style_arrow_right: 'arrow_right',
  style_arrow_both: 'arrow_both',
};

export const box = {};

export const label = {
  style_label_up: 'label_up',
  style_label_down: 'label_down',
  style_none: 'none',
  style_label_left: 'label_left',
  style_label_right: 'label_right',
  style_label_center: 'label_center',
  style_label_lower_left: 'label_lower_left',
  style_label_lower_right: 'label_lower_right',
  style_label_upper_left: 'label_upper_left',
  style_label_upper_right: 'label_upper_right',
};

// ─── Technical Analysis ─────────────────────────────────────────────────────

/**
 * Series-like read adapter: accepts either a `Series` instance or a plain
 * `number[]` (as produced by the codegen bindings `const high = rt.high`).
 * Returns the value `barsBack` bars in the past (0 = current bar).
 */
type SeriesLike = Series<PineFloat> | (PineFloat | null | undefined)[];

function _srcLen(src: SeriesLike): number {
  return Array.isArray(src) ? src.length : src.length;
}

function _srcGet(src: SeriesLike, barsBack: number): PineFloat {
  if (Array.isArray(src)) {
    const idx = src.length - 1 - barsBack;
    return idx >= 0 ? (src[idx] ?? null) : null;
  }
  return src.get(barsBack) ?? null;
}

export const ta = {
  sma(src: SeriesLike, length: number): PineFloat {
    if (_srcLen(src) < length) return null;
    let sum = 0;
    let count = 0;
    for (let i = 0; i < length; i++) {
      const v = _srcGet(src, i);
      if (!isNa(v)) { sum += v as number; count++; }
    }
    return count > 0 ? sum / count : null;
  },

  ema(src: SeriesLike, length: number, rt?: PineRuntime): PineFloat {
    // Stateful EMA using Wilder's smoothing — requires rt for state storage
    if (_srcLen(src) < 1) return null;
    const current = _srcGet(src, 0);
    if (isNa(current)) return null;

    if (rt) {
      // Use a stable key based on the length param
      const stateKey = `_ta_ema_${length}`;
      const prevEma = rt.state[stateKey] as number | undefined;
      const k = 2 / (length + 1);

      let emaVal: number;
      if (prevEma === undefined || isNa(prevEma)) {
        // First bar or no previous: use SMA seed
        if (_srcLen(src) >= length) {
          let sum = 0, count = 0;
          for (let i = 0; i < length; i++) {
            const v = _srcGet(src, i);
            if (!isNa(v)) { sum += v as number; count++; }
          }
          emaVal = count > 0 ? sum / count : (current as number);
        } else {
          emaVal = current as number;
        }
      } else {
        emaVal = (current as number) * k + prevEma * (1 - k);
      }
      rt.state[stateKey] = emaVal;
      return emaVal;
    }

    // Fallback: simplified EMA (no state)
    const k = 2 / (length + 1);
    const prev = _srcGet(src, 1);
    if (isNa(prev)) return current;
    return (current as number) * k + (prev as number) * (1 - k);
  },

  rma(src: SeriesLike, length: number, rt?: PineRuntime): PineFloat {
    // Wilder's RMA (Running Moving Average) — used internally by RSI, ATR
    if (_srcLen(src) < 1) return null;
    const current = _srcGet(src, 0);
    if (isNa(current)) return null;

    if (rt) {
      const stateKey = `_ta_rma_${length}`;
      const prevRma = rt.state[stateKey] as number | undefined;

      let rmaVal: number;
      if (prevRma === undefined || isNa(prevRma)) {
        if (_srcLen(src) >= length) {
          let sum = 0, count = 0;
          for (let i = 0; i < length; i++) {
            const v = _srcGet(src, i);
            if (!isNa(v)) { sum += v as number; count++; }
          }
          rmaVal = count > 0 ? sum / count : (current as number);
        } else {
          return null;
        }
      } else {
        rmaVal = (prevRma * (length - 1) + (current as number)) / length;
      }
      rt.state[stateKey] = rmaVal;
      return rmaVal;
    }

    // Fallback without state
    if (_srcLen(src) < length) return null;
    let sum = 0;
    for (let i = 0; i < length; i++) {
      const v = _srcGet(src, i);
      if (!isNa(v)) sum += v as number;
    }
    return sum / length;
  },

  wma(src: SeriesLike, length: number): PineFloat {
    if (_srcLen(src) < length) return null;
    let weightedSum = 0;
    let weightTotal = 0;
    for (let i = 0; i < length; i++) {
      const v = _srcGet(src, i);
      if (isNa(v)) return null;
      const w = length - i;
      weightedSum += (v as number) * w;
      weightTotal += w;
    }
    return weightedSum / weightTotal;
  },

  vwma(src: SeriesLike, vol: SeriesLike, length: number): PineFloat {
    if (_srcLen(src) < length || _srcLen(vol) < length) return null;
    let sumSV = 0;
    let sumV = 0;
    for (let i = 0; i < length; i++) {
      const s = _srcGet(src, i);
      const v = _srcGet(vol, i);
      if (isNa(s) || isNa(v)) return null;
      sumSV += (s as number) * (v as number);
      sumV += v as number;
    }
    return sumV === 0 ? null : sumSV / sumV;
  },

  stdev(src: SeriesLike, length: number): PineFloat {
    if (_srcLen(src) < length) return null;
    let sum = 0, count = 0;
    for (let i = 0; i < length; i++) {
      const v = _srcGet(src, i);
      if (isNa(v)) return null;
      sum += v as number;
      count++;
    }
    const mean = sum / count;
    let sqDiffSum = 0;
    for (let i = 0; i < length; i++) {
      const v = _srcGet(src, i) as number;
      sqDiffSum += (v - mean) ** 2;
    }
    return Math.sqrt(sqDiffSum / count);
  },

  variance(src: SeriesLike, length: number): PineFloat {
    if (_srcLen(src) < length) return null;
    let sum = 0;
    for (let i = 0; i < length; i++) {
      const v = _srcGet(src, i);
      if (isNa(v)) return null;
      sum += v as number;
    }
    const mean = sum / length;
    let sqDiffSum = 0;
    for (let i = 0; i < length; i++) {
      sqDiffSum += ((_srcGet(src, i) as number) - mean) ** 2;
    }
    return sqDiffSum / length;
  },

  rsi(src: SeriesLike, length: number): PineFloat {
    if (_srcLen(src) < length + 1) return null;
    let gainSum = 0, lossSum = 0;
    for (let i = 0; i < length; i++) {
      const curr = _srcGet(src, i);
      const prev = _srcGet(src, i + 1);
      if (isNa(curr) || isNa(prev)) continue;
      const diff = (curr as number) - (prev as number);
      if (diff > 0) gainSum += diff;
      else lossSum += Math.abs(diff);
    }
    const avgGain = gainSum / length;
    const avgLoss = lossSum / length;
    if (avgLoss === 0) return 100;
    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
  },

  tr(rt: PineRuntime, handleNa: boolean = false): PineFloat {
    const h = _srcGet(rt.high, 0);
    const l = _srcGet(rt.low, 0);
    const pc = _srcGet(rt.close, 1);
    if (isNa(h) || isNa(l)) return null;
    if (isNa(pc)) {
      return handleNa ? (h as number) - (l as number) : null;
    }
    return Math.max((h as number) - (l as number), Math.abs((h as number) - (pc as number)), Math.abs((l as number) - (pc as number)));
  },

  atr(rt: PineRuntime, length: number): PineFloat {
    // Stateful ATR with Wilder's RMA matching pine2py behavior
    const stateKeyTr = '_ta_atr_series';
    const stateKeyVal = '_ta_atr_val';

    const h = _srcGet(rt.high, 0);
    const l = _srcGet(rt.low, 0);
    const pc = _srcGet(rt.close, 1);

    let trVal: number;
    if (isNa(h) || isNa(l)) {
      trVal = 0;
    } else if (isNa(pc)) {
      trVal = (h as number) - (l as number);
    } else {
      trVal = Math.max((h as number) - (l as number), Math.abs((h as number) - (pc as number)), Math.abs((l as number) - (pc as number)));
    }

    let trSeries = rt.state[stateKeyTr] as number[] | undefined;
    if (!trSeries) { trSeries = []; rt.state[stateKeyTr] = trSeries; }
    trSeries.push(trVal);

    if (trSeries.length < length) return null;

    const prevAtr = rt.state[stateKeyVal] as number | undefined;
    let atrVal: number;
    if (prevAtr === undefined) {
      // First ATR: SMA of TR
      let sum = 0;
      for (let i = trSeries.length - length; i < trSeries.length; i++) sum += trSeries[i];
      atrVal = sum / length;
    } else {
      // Wilder's RMA
      atrVal = (prevAtr * (length - 1) + trVal) / length;
    }
    rt.state[stateKeyVal] = atrVal;
    return atrVal;
  },

  macd(src: SeriesLike, fastLen: number, slowLen: number, signalLen: number, rt?: PineRuntime):
    [PineFloat, PineFloat, PineFloat] {
    const fast = ta.ema(src, fastLen, rt);
    const slow = ta.ema(src, slowLen, rt);
    if (isNa(fast) || isNa(slow)) return [null, null, null];
    const macdLine = (fast as number) - (slow as number);

    // Signal line (EMA of MACD)
    const stateKey = '_ta_macd_signal';
    if (rt) {
      let macdSeries = rt.state[`${stateKey}_series`] as Series<PineFloat> | undefined;
      if (!macdSeries) { macdSeries = new Series<PineFloat>(); rt.state[`${stateKey}_series`] = macdSeries; }
      macdSeries.push(macdLine);

      const prevSignal = rt.state[stateKey] as number | undefined;
      const k = 2 / (signalLen + 1);
      let signalVal: number;
      if (prevSignal === undefined || isNa(prevSignal)) {
        if (macdSeries.length >= signalLen) {
          let sum = 0;
          for (let i = 0; i < signalLen; i++) {
            const v = macdSeries.get(i);
            sum += isNa(v) ? 0 : v;
          }
          signalVal = sum / signalLen;
        } else {
          signalVal = macdLine;
        }
      } else {
        signalVal = macdLine * k + prevSignal * (1 - k);
      }
      rt.state[stateKey] = signalVal;
      return [macdLine, signalVal, macdLine - signalVal];
    }

    return [macdLine, null, null];
  },

  bb(src: Series<PineFloat>, length: number, mult: number = 2):
    [PineFloat, PineFloat, PineFloat] {
    const basis = ta.sma(src, length);
    const dev = ta.stdev(src, length);
    if (isNa(basis) || isNa(dev)) return [null, null, null];
    return [basis + mult * dev, basis, basis - mult * dev];
  },

  cci(src: Series<PineFloat>, length: number): PineFloat {
    const mean = ta.sma(src, length);
    if (isNa(mean)) return null;
    let madSum = 0;
    for (let i = 0; i < length; i++) {
      const v = src.get(i);
      if (isNa(v)) return null;
      madSum += Math.abs(v - mean);
    }
    const mad = madSum / length;
    if (mad === 0) return 0;
    const current = src.get(0);
    if (isNa(current)) return null;
    return (current - mean) / (0.015 * mad);
  },

  mfi(rt: PineRuntime, length: number): PineFloat {
    if (rt.barIndex < length) return null;
    let posFlow = 0, negFlow = 0;
    for (let i = 0; i < length; i++) {
      const h = rt.high.get(i), l = rt.low.get(i), c = rt.close.get(i), v = rt.volume.get(i);
      const ph = rt.high.get(i + 1), pl = rt.low.get(i + 1), pc = rt.close.get(i + 1);
      if (isNa(h) || isNa(l) || isNa(c) || isNa(v) || isNa(ph) || isNa(pl) || isNa(pc)) continue;
      const tp = (h + l + c) / 3;
      const prevTp = (ph + pl + pc) / 3;
      const rawMf = tp * v;
      if (tp > prevTp) posFlow += rawMf;
      else if (tp < prevTp) negFlow += rawMf;
    }
    if (negFlow === 0) return 100;
    const mfRatio = posFlow / negFlow;
    return 100 - (100 / (1 + mfRatio));
  },

  obv(rt: PineRuntime): PineFloat {
    const stateKey = '_ta_obv';
    const prev = (rt.state[stateKey] as number) ?? 0;
    const c = rt.close.get(0), pc = rt.close.get(1), v = rt.volume.get(0);
    if (isNa(c) || isNa(v)) { rt.state[stateKey] = prev; return prev; }
    if (isNa(pc)) { rt.state[stateKey] = v; return v; }
    let newObv: number;
    if (c > pc) newObv = prev + v;
    else if (c < pc) newObv = prev - v;
    else newObv = prev;
    rt.state[stateKey] = newObv;
    return newObv;
  },

  cum(src: Series<PineFloat>, rt: PineRuntime): PineFloat {
    const stateKey = '_ta_cum';
    const prev = (rt.state[stateKey] as number) ?? 0;
    const current = src.get(0);
    const val = isNa(current) ? prev : prev + current;
    rt.state[stateKey] = val;
    return val;
  },

  change(src: Series<PineFloat> | unknown, length: number = 1, rt?: PineRuntime): PineFloat {
    // Stateful when rt provided (matches pine2py ta_change behavior)
    if (rt) {
      const counter = (rt.state['_ta_change_counter'] as number) ?? 0;
      const key = `_ta_change_${counter}`;
      rt.state['_ta_change_counter'] = counter + 1;

      let value: unknown;
      if (src instanceof Series) {
        value = src.get(0);
      } else {
        value = src;
      }

      const prev = rt.state[key];
      rt.state[key] = value;

      if (isNa(prev) || isNa(value)) return null;
      if (typeof value === 'number' && typeof prev === 'number') return value - prev;
      return value === prev ? 0 : 1;
    }

    // Stateless fallback
    if (src instanceof Series) {
      const curr = src.get(0);
      const prev = src.get(length);
      if (isNa(curr) || isNa(prev)) return null;
      return curr - prev;
    }
    return null;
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

  highestbars(src: Series<PineFloat>, length: number): PineInt {
    let maxVal: PineFloat = null;
    let maxIdx = 0;
    for (let i = 0; i < length; i++) {
      const v = src.get(i);
      if (!isNa(v) && (isNa(maxVal) || v > maxVal!)) { maxVal = v; maxIdx = i; }
    }
    return isNa(maxVal) ? null : -maxIdx;
  },

  lowestbars(src: Series<PineFloat>, length: number): PineInt {
    let minVal: PineFloat = null;
    let minIdx = 0;
    for (let i = 0; i < length; i++) {
      const v = src.get(i);
      if (!isNa(v) && (isNa(minVal) || v < minVal!)) { minVal = v; minIdx = i; }
    }
    return isNa(minVal) ? null : -minIdx;
  },

  valuewhen(cond: boolean, src: Series<PineFloat>, occurrence: number = 0): PineFloat {
    // Simplified — returns current value if condition is true
    if (cond && occurrence === 0) return src.get(0) ?? null;
    return null;
  },

  barssince(cond: boolean, rt?: PineRuntime): PineInt {
    if (rt) {
      const key = '_ta_barssince';
      if (cond) {
        rt.state[key] = 0;
        return 0;
      }
      const prev = rt.state[key] as number | undefined;
      if (prev === undefined) return null;
      const val = prev + 1;
      rt.state[key] = val;
      return val;
    }
    return cond ? 0 : null;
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

  rising(src: Series<PineFloat>, length: number): boolean {
    for (let i = 0; i < length; i++) {
      const curr = src.get(i);
      const prev = src.get(i + 1);
      if (isNa(curr) || isNa(prev) || curr <= prev) return false;
    }
    return true;
  },

  falling(src: Series<PineFloat>, length: number): boolean {
    for (let i = 0; i < length; i++) {
      const curr = src.get(i);
      const prev = src.get(i + 1);
      if (isNa(curr) || isNa(prev) || curr >= prev) return false;
    }
    return true;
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

  percentrank(src: Series<PineFloat>, length: number): PineFloat {
    if (src.length < length + 1) return null;
    const current = src.get(0);
    if (isNa(current)) return null;
    let count = 0;
    for (let i = 1; i <= length; i++) {
      const v = src.get(i);
      if (!isNa(v) && v! < current) count++;
    }
    return (count / length) * 100;
  },

  correlation(src1: Series<PineFloat>, src2: Series<PineFloat>, length: number): PineFloat {
    if (src1.length < length || src2.length < length) return null;
    let sum1 = 0, sum2 = 0;
    for (let i = 0; i < length; i++) {
      const v1 = src1.get(i), v2 = src2.get(i);
      if (isNa(v1) || isNa(v2)) return null;
      sum1 += v1; sum2 += v2;
    }
    const mean1 = sum1 / length, mean2 = sum2 / length;
    let cov = 0, var1 = 0, var2 = 0;
    for (let i = 0; i < length; i++) {
      const d1 = src1.get(i)! - mean1, d2 = src2.get(i)! - mean2;
      cov += d1 * d2;
      var1 += d1 * d1;
      var2 += d2 * d2;
    }
    const denom = Math.sqrt(var1 * var2);
    return denom === 0 ? 0 : cov / denom;
  },

  linreg(src: Series<PineFloat>, length: number, offset: number = 0): PineFloat {
    if (src.length < length + offset) return null;
    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
    for (let i = 0; i < length; i++) {
      const v = src.get(i + offset);
      if (isNa(v)) return null;
      const x = length - 1 - i;
      sumX += x; sumY += v; sumXY += x * v; sumX2 += x * x;
    }
    const n = length;
    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;
    return intercept + slope * (n - 1);
  },

  swma(src: Series<PineFloat>): PineFloat {
    if (src.length < 4) return null;
    const v0 = src.get(0), v1 = src.get(1), v2 = src.get(2), v3 = src.get(3);
    if (isNa(v0) || isNa(v1) || isNa(v2) || isNa(v3)) return null;
    return (v0 * 1 + v1 * 3 + v2 * 3 + v3 * 1) / 8;
  },

  hma(src: Series<PineFloat>, length: number): PineFloat {
    // Hull Moving Average — simplified (requires recursive WMA)
    const halfLen = Math.floor(length / 2);
    const sqrtLen = Math.floor(Math.sqrt(length));
    const wma1 = ta.wma(src, halfLen);
    const wma2 = ta.wma(src, length);
    if (isNa(wma1) || isNa(wma2)) return null;
    // Simplified: 2*WMA(half) - WMA(full)
    return 2 * wma1 - wma2;
  },

  supertrend(rt: PineRuntime, factor: number, length: number): [PineFloat, PineFloat] {
    const atrVal = ta.atr(rt, length);
    if (isNa(atrVal)) return [null, null];
    const hl2 = ((rt.high.get(0) ?? 0) + (rt.low.get(0) ?? 0)) / 2;
    const upperBand = hl2 + factor * atrVal;
    const lowerBand = hl2 - factor * atrVal;

    const stKey = '_ta_supertrend';
    const prev = rt.state[stKey] as { dir: number; upper: number; lower: number } | undefined;
    const close = rt.close.get(0) ?? 0;

    let dir: number, upper: number, lower: number;
    if (!prev) {
      dir = close > upperBand ? 1 : -1;
      upper = upperBand;
      lower = lowerBand;
    } else {
      upper = lowerBand > prev.upper ? lowerBand : (close > prev.upper ? prev.upper : lowerBand);
      lower = upperBand < prev.lower ? upperBand : (close < prev.lower ? prev.lower : upperBand);
      dir = close > prev.lower ? 1 : (close < prev.upper ? -1 : prev.dir);
    }
    rt.state[stKey] = { dir, upper, lower };
    return [dir === 1 ? upper : lower, dir];
  },
};

// ─── Bar state ──────────────────────────────────────────────────────────────

const initialBarState = {
  islast: false,
  isfirst: false,
  isconfirmed: true,
  isrealtime: false,
  isnew: true,
  ishistory: true,
};
export const barstate = { ...initialBarState };

// ─── Timeframe ──────────────────────────────────────────────────────────────

export const timeframe = {
  period: '' as string,
  multiplier: 1 as number,
  isintraday: true as boolean,
  isdaily: false as boolean,
  isweekly: false as boolean,
  ismonthly: false as boolean,
  isdwm: false as boolean,
};

// ─── Drawing objects ────────────────────────────────────────────────────────

export interface BoxDrawing {
  id: number;
  left: number; top: number; right: number; bottom: number;
  borderColor: PineColor; bgColor: PineColor;
  borderWidth: number; borderStyle: string;
  text: string; textColor: PineColor;
  xloc: string;
}

export interface LineDrawing {
  id: number;
  x1: number; y1: number; x2: number; y2: number;
  color: PineColor; width: number; style: string;
  extend: string; xloc: string;
}

export interface LabelDrawing {
  id: number;
  x: number; y: number;
  text: string; color: PineColor;
  textColor: PineColor; style: string;
  size: string; xloc: string;
  yloc?: string;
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
  entries: Array<{ bar: number; value: PineFloat; shape: string; location: string; color: PineColor; text: string }>;
}

// ─── Strategy types ─────────────────────────────────────────────────────────

export interface StrategyTrade {
  id: string;
  direction: number;  // 1=long, -1=short
  qty: number;
  entryPrice: number;
  entryBar: number;
  entryTime: number;
  exitPrice: number;
  exitBar: number;
  exitTime: number;
  pnl: number;
  exitReason: string;
  slPrice: number;
  originalSl: number;
  mae: number;
  mfe: number;
}

interface PendingEntry {
  id: string;
  direction: number;
  qty: number | null;
  limit: number | null;
  equity: number;
}

interface OpenPosition {
  direction: number;
  qty: number;
  entryPrice: number;
  entryBar: number;
  entryTime: number;
  originalSl: number;
  mae: number;
  mfe: number;
  entryCommission: number;
}

export interface PineStrategyOptions {
  pyramiding?: number;
  default_qty_type?: string;
  default_qty_value?: number;
  commission_type?: string;
  commission_value?: number;
  slippage?: number;
}

// ─── Strategy ───────────────────────────────────────────────────────────────

export class Strategy {
  static readonly long = 1;
  static readonly short = -1;
  static readonly percent_of_equity = 'percent_of_equity';
  static readonly fixed = 'fixed';
  static readonly cash = 'cash';
  static readonly commission = {
    percent: 'percent',
    cash_per_contract: 'cash_per_contract',
    cash_per_order: 'cash_per_order',
  };

  // Expose class constants as instance properties for generated code access
  readonly long = Strategy.long;
  readonly short = Strategy.short;
  readonly percent_of_equity = Strategy.percent_of_equity;
  readonly fixed = Strategy.fixed;
  readonly cash = Strategy.cash;
  readonly commission = Strategy.commission;

  private _live: boolean;
  private _initialCapital: number;
  private _pointValue: number;
  private _positions: Map<string, OpenPosition> = new Map();
  private _pendingEntries: Map<string, PendingEntry> = new Map();
  private _stops: Map<string, number> = new Map();
  private _limits: Map<string, number> = new Map();
  private _exitIds = new Map<string, string>();
  private _globalStop: number | null = null;
  private _barIdx = -1;
  private _barTime = 0;
  private _equity: number;
  private _lastClose = 0;
  private _minTick: number;
  private _options: PineStrategyOptions = {};

  closedTrades: StrategyTrade[] = [];
  equityCurve: number[] = [];

  constructor(initialCapital: number = 10_000, live: boolean = false, pointValue: number = 1, minTick = 0) {
    this._initialCapital = initialCapital;
    this._live = live;
    this._pointValue = pointValue;
    this._equity = initialCapital;
    this._minTick = minTick;
    this.equityCurve.push(initialCapital);
  }

  configure(options: PineStrategyOptions): void {
    for (const key of ['pyramiding', 'default_qty_value', 'commission_value', 'slippage'] as const) {
      const value = options[key];
      if (value !== undefined && (!Number.isFinite(value) || value < 0)) throw new Error(`Invalid strategy setting: ${key}`);
    }
    if ((options.pyramiding !== undefined && !Number.isInteger(options.pyramiding))
      || (options.slippage !== undefined && !Number.isInteger(options.slippage))) throw new Error('Pyramiding and slippage must be integers.');
    if (options.commission_type && options.commission_type !== 'percent') throw new Error('Only percentage commission is implemented.');
    if (options.default_qty_type && !['fixed', 'cash', 'percent_of_equity'].includes(options.default_qty_type)) {
      throw new Error(`Unsupported default quantity mode: ${options.default_qty_type}`);
    }
    if ((options.slippage ?? 0) > 0 && this._minTick <= 0) throw new Error('Minimum tick is required to apply strategy slippage.');
    this._options = { ...options };
  }

  get positionSize(): number {
    if (!this._live) return 0;
    let total = 0;
    for (const pos of this._positions.values()) {
      total += pos.qty * pos.direction;
    }
    return total;
  }

  // Pine-style snake_case alias
  get position_size(): number { return this.positionSize; }
  get position_avg_price(): number {
    const volume = [...this._positions.values()].reduce((sum, position) => sum + position.qty, 0);
    return volume ? [...this._positions.values()].reduce((sum, position) => sum + position.qty * position.entryPrice, 0) / volume : NaN;
  }
  get netprofit(): number { return this.closedTrades.reduce((sum, trade) => sum + trade.pnl, 0); }

  get closedtrades() {
    const trades = this.closedTrades;
    return {
      valueOf: () => trades.length,
      entry_id: (index: number) => trades[index]?.id ?? '',
      entry_bar_index: (index: number) => trades[index]?.entryBar ?? NaN,
      exit_bar_index: (index: number) => trades[index]?.exitBar ?? NaN,
      entry_price: (index: number) => trades[index]?.entryPrice ?? NaN,
      exit_price: (index: number) => trades[index]?.exitPrice ?? NaN,
      size: (index: number) => trades[index] ? trades[index].qty * trades[index].direction : NaN,
      profit: (index: number) => trades[index]?.pnl ?? NaN,
    };
  }

  /**
   * Pine `strategy.opentrades` — namespace that doubles as a count.
   *
   * Pine code uses it both as a number (`if strategy.opentrades > 0`) and as
   * a namespace exposing per-trade lookups (`strategy.opentrades.entry_id(i)`).
   * The returned object's `valueOf` yields the count so it works in JS
   * arithmetic / comparisons, while the methods read from the ordered
   * `_positions` map (insertion order = oldest first, matching Pine).
   *
   * `size(i)` returns signed qty (positive = long, negative = short) which
   * is how Pine reports it.
   */
  get opentrades(): {
    valueOf(): number;
    entry_id(idx: number): string;
    entry_price(idx: number): number;
    entry_bar_index(idx: number): number;
    size(idx: number): number;
  } {
    const positions = this._positions;
    const entries = (): Array<[string, OpenPosition]> => [...positions.entries()];
    return {
      valueOf: () => positions.size,
      entry_id: (idx: number) => entries()[idx]?.[0] ?? '',
      entry_price: (idx: number) => entries()[idx]?.[1].entryPrice ?? 0,
      entry_bar_index: (idx: number) => entries()[idx]?.[1].entryBar ?? 0,
      size: (idx: number) => {
        const p = entries()[idx]?.[1];
        return p ? p.qty * p.direction : 0;
      },
    };
  }

  get equity(): number {
    if (!this._live) return this._initialCapital;
    return this._equity + [...this._positions.values()].reduce((sum, position) =>
      sum + (this._lastClose - position.entryPrice) * position.qty * position.direction * this._pointValue, 0);
  }

  /**
   * Pine `strategy.entry` — accepts Pine's positional signature so that
   * pine2js-generated code can call this directly:
   *   strategy.entry(id, direction, qty, limit, stop, oca_name, oca_type, comment, alert_message)
   *
   * `stop` is an entry trigger, NOT a protective stop-loss. Stop-entry and
   * stop-limit orders are unsupported and rejected rather than filled as
   * market orders. Protection is configured separately by strategy.exit.
   */
  entry(
    id: string,
    direction: number,
    qty: number | null | undefined = null,
    limit: number | null | undefined = null,
    stop: number | null | undefined = null,
    _ocaName?: unknown,
    _ocaType?: unknown,
    _comment?: unknown,
    _alertMessage?: unknown,
  ): void {
    if (!this._live) return;
    qty = _scalar(qty as never) as number | null | undefined;
    limit = _scalar(limit as never) as number | null | undefined;
    stop = _scalar(stop as never) as number | null | undefined;
    if (!isNa(stop)) throw new Error('strategy.entry stop= is an unsupported entry trigger, not a stop-loss.');
    if (!isNa(_ocaName) || !isNa(_ocaType)) throw new Error('strategy.entry OCA orders are unsupported.');
    const safeQty = isNa(qty) ? null : qty as number;
    const safeLimit = isNa(limit) ? null : limit as number;
    if ((safeQty !== null && (!Number.isFinite(safeQty) || safeQty <= 0)) || ![Strategy.long, Strategy.short].includes(direction)
      || (safeLimit !== null && (!Number.isFinite(safeLimit) || safeLimit <= 0))) {
      throw new Error('Invalid strategy.entry quantity, direction, or limit price.');
    }
    this._pendingEntries.set(id, { id, direction, qty: safeQty, limit: safeLimit, equity: this.equity });
  }

  /**
   * Pine `strategy.exit` — accepts Pine's positional signature so that
   * pine2js-generated code can call this directly:
   *   strategy.exit(id, from_entry, qty, qty_percent, profit, limit, loss, stop,
   *                 trail_price, trail_points, trail_offset, oca_name,
   *                 comment, alert_message, ...)
   *
   * Only the SL (`stop`) and TP (`limit`) are honored today — they bind to
   * the position identified by `from_entry` (or globally when omitted).
   * Partial, relative-price, trailing-stop and OCA exits are rejected.
   */
  exit(
    id: string,
    fromEntry?: string,
    _qty?: unknown,
    _qtyPercent?: unknown,
    _profit?: unknown,
    limit?: number | null,
    _loss?: unknown,
    stop?: number | null,
    _trailPrice?: unknown,
    _trailPoints?: unknown,
    _trailOffset?: unknown,
    _ocaName?: unknown,
    _comment?: unknown,
    _commentProfit?: unknown,
    _commentLoss?: unknown,
    _commentTrailing?: unknown,
    _alertMessage?: unknown,
  ): void {
    if (!this._live) return;
    if (fromEntry) {
      const existingExit = this._exitIds.get(fromEntry);
      if (existingExit && existingExit !== id) throw new Error('Multiple exit IDs reserving one entry are unsupported.');
    }
    if ([_qty, _qtyPercent, _profit, _loss, _trailPrice, _trailPoints, _trailOffset, _ocaName].some(value => !isNa(value))) {
      throw new Error('Partial, relative-price, trailing and OCA strategy.exit orders are unsupported.');
    }
    stop = _scalar(stop as never) as number | null | undefined;
    limit = _scalar(limit as never) as number | null | undefined;
    if ([stop, limit].some(value => !isNa(value) && (!Number.isFinite(value) || (value as number) <= 0))) {
      throw new Error('Invalid strategy.exit stop or limit price.');
    }
    if (fromEntry) this._exitIds.set(fromEntry, id);
    const stopValid = !isNa(stop);
    const limitValid = !isNa(limit);
    if (stopValid) {
      if (fromEntry) this._stops.set(fromEntry, stop as number);
      else this._globalStop = stop as number;
    }
    if (limitValid) {
      if (fromEntry) this._limits.set(fromEntry, limit as number);
    }
  }

  /**
   * Pine `strategy.close` — closes the open position identified by `id` at
   * the next bar's open. qty_percent is applied to its remaining quantity.
   */
  close(id: string, _comment?: unknown, qty?: unknown, qtyPercent?: unknown,
    _alertMessage?: unknown, immediately?: boolean, _disableAlert?: boolean): void {
    if (!this._live) return;
    if (immediately === true) throw new Error('Immediate strategy.close orders are unsupported.');
    if ((!isNa(qty) && (typeof qty !== 'number' || !Number.isFinite(qty) || qty <= 0))
      || (!isNa(qtyPercent) && (typeof qtyPercent !== 'number' || !Number.isFinite(qtyPercent) || qtyPercent <= 0 || qtyPercent > 100))) {
      throw new Error('Invalid strategy.close quantity or percentage.');
    }
    if (!this._positions.has(id)) return;
    if (this._closeAtNextOpen.has(id)) throw new Error('Multiple close requests for one entry on the same bar are unsupported.');
    this._closeAtNextOpen.set(id, { qty: isNa(qty) ? undefined : qty as number, percent: isNa(qtyPercent) ? 100 : qtyPercent as number });
  }

  private _closeAtNextOpen = new Map<string, { qty?: number; percent: number }>();

  // Called by engine BEFORE pine_main each bar
  processBar(barIdx: number, time: number, o: number, h: number, l: number, c: number): void {
    this._barIdx = barIdx;
    this._barTime = time;
    // Pending market orders cannot use the future close to size their fills.
    this._lastClose = o;

    // 0. Honor close-at-next-open requests (strategy.close)
    if (this._closeAtNextOpen.size > 0) {
      for (const [posId, request] of this._closeAtNextOpen) {
        const position = this._positions.get(posId);
        if (position) {
          this._closePosition(posId, o - position.direction * (this._options.slippage ?? 0) * this._minTick, 'Close',
            request.qty ?? position.qty * request.percent / 100);
        }
      }
      this._closeAtNextOpen.clear();
    }

    // 1. Fill pending entries from previous bar
    const stillPending = new Map<string, PendingEntry>();
    for (const [eid, pe] of this._pendingEntries) {
      if (pe.limit === null) {
        this._fillEntry(pe, o + pe.direction * (this._options.slippage ?? 0) * this._minTick);
      } else {
        if (pe.direction === Strategy.long && l <= pe.limit) {
          this._fillEntry(pe, Math.min(o, pe.limit));
        } else if (pe.direction === Strategy.short && h >= pe.limit) {
          this._fillEntry(pe, Math.max(o, pe.limit));
        } else {
          stillPending.set(eid, pe);
        }
      }
    }
    this._pendingEntries = stillPending;

    // 2. Update MAE/MFE and check stops + TP limits
    const toClose: Array<[string, number, string]> = [];
    for (const [posId, pos] of this._positions) {
      const pv = this._pointValue;
      if (pos.direction === Strategy.long) {
        const adverse = (l - pos.entryPrice) * pos.qty * pv;
        const favorable = (h - pos.entryPrice) * pos.qty * pv;
        if (adverse < pos.mae) pos.mae = adverse;
        if (favorable > pos.mfe) pos.mfe = favorable;
      } else {
        const adverse = (pos.entryPrice - h) * pos.qty * pv;
        const favorable = (pos.entryPrice - l) * pos.qty * pv;
        if (adverse < pos.mae) pos.mae = adverse;
        if (favorable > pos.mfe) pos.mfe = favorable;
      }

      const stop = this._stops.get(posId) ?? this._globalStop;
      const limit = this._limits.get(posId) ?? null;
      // Default OHLC emulator path: visit the extreme nearest the open first.
      // Bar Magnifier/tick recalculation are deliberately not implemented.
      const stopReached = stop !== null && (pos.direction === Strategy.long ? l <= stop : h >= stop);
      const limitReached = limit !== null && (pos.direction === Strategy.long ? h >= limit : l <= limit);
      const stopAtOpen = stop !== null && (pos.direction === Strategy.long ? o <= stop : o >= stop);
      const limitAtOpen = limit !== null && (pos.direction === Strategy.long ? o >= limit : o <= limit);
      const lowFirst = Math.abs(o - l) <= Math.abs(o - h);
      const stopFirst = stopAtOpen || (!limitAtOpen && (pos.direction === Strategy.long ? lowFirst : !lowFirst));
      let hitStop = false;
      if (stop !== null && stopReached && (!limitReached || stopFirst)) {
        if (pos.direction === Strategy.long && l <= stop) {
          toClose.push([posId, Math.min(o, stop), 'SL hit']);
          hitStop = true;
        } else if (pos.direction === Strategy.short && h >= stop) {
          toClose.push([posId, Math.max(o, stop), 'SL hit']);
          hitStop = true;
        }
      }
      if (!hitStop && limit !== null) {
        if (pos.direction === Strategy.long && h >= limit) {
          toClose.push([posId, Math.max(o, limit), 'TP hit']);
        } else if (pos.direction === Strategy.short && l <= limit) {
          toClose.push([posId, Math.min(o, limit), 'TP hit']);
        }
      }
    }

    for (const [posId, exitPrice, reason] of toClose) {
      const direction = this._positions.get(posId)?.direction ?? 0;
      this._closePosition(posId, reason === 'SL hit'
        ? exitPrice - direction * (this._options.slippage ?? 0) * this._minTick : exitPrice, reason);
    }

    this._lastClose = c;
    this.equityCurve.push(this.equity);
  }

  private _fillEntry(pe: PendingEntry, fillPrice: number): void {
    for (const [id, position] of this._positions) {
      if (position.direction !== pe.direction) this._closePosition(id, fillPrice, 'Reversed');
    }
    const existing = this._positions.get(pe.id);
    if (existing) return;
    if (this._positions.size >= Math.max(1, this._options.pyramiding ?? 1)) return;
    const mode = this._options.default_qty_type ?? 'fixed';
    const value = this._options.default_qty_value ?? 1;
    const qty = pe.qty ?? (mode === 'percent_of_equity' ? pe.equity * value / 100 / (fillPrice * this._pointValue)
      : mode === 'cash' ? value / (fillPrice * this._pointValue) : value);
    if (!Number.isFinite(qty) || qty <= 0) throw new Error('Calculated Pine entry quantity is invalid.');
    const entryCommission = Math.abs(fillPrice * qty * this._pointValue) * (this._options.commission_value ?? 0) / 100;
    this._equity -= entryCommission;
    this._positions.set(pe.id, {
      direction: pe.direction,
      qty,
      entryPrice: fillPrice,
      entryBar: this._barIdx,
      entryTime: this._barTime,
      originalSl: this._stops.get(pe.id) ?? this._globalStop ?? 0,
      mae: 0,
      mfe: 0,
      entryCommission,
    });
  }

  private _closePosition(posId: string, exitPrice: number, reason: string, quantity?: number): void {
    const pos = this._positions.get(posId);
    if (!pos) return;
    const qty = Math.min(quantity ?? pos.qty, pos.qty);
    const proportion = qty / pos.qty;
    const gross = (exitPrice - pos.entryPrice) * pos.direction * qty * this._pointValue;
    const exitCommission = Math.abs(exitPrice * qty * this._pointValue) * (this._options.commission_value ?? 0) / 100;
    const pnl = gross - exitCommission - pos.entryCommission * proportion;
    this._equity += gross - exitCommission;

    this.closedTrades.push({
      id: posId,
      direction: pos.direction,
      qty,
      entryPrice: pos.entryPrice,
      entryBar: pos.entryBar,
      entryTime: pos.entryTime,
      exitPrice,
      exitBar: this._barIdx,
      exitTime: this._barTime,
      pnl,
      exitReason: reason,
      slPrice: this._stops.get(posId) ?? this._globalStop ?? 0,
      originalSl: pos.originalSl,
      mae: pos.mae * proportion,
      mfe: pos.mfe * proportion,
    });

    if (qty >= pos.qty) {
      this._positions.delete(posId);
      this._stops.delete(posId);
      this._limits.delete(posId);
      this._exitIds.delete(posId);
    } else {
      pos.qty -= qty;
      pos.entryCommission *= 1 - proportion;
      pos.mae *= 1 - proportion;
      pos.mfe *= 1 - proportion;
    }
  }

  closeRemaining(closePrice: number, time: number): void {
    this._barTime = time;
    for (const posId of [...this._positions.keys()]) {
      this._closePosition(posId, closePrice, 'End of data');
    }
  }

  // Snapshot for live agent state export
  getState(): {
    pendingEntries: Record<string, PendingEntry>;
    openPositions: Record<string, OpenPosition>;
    stops: Record<string, number>;
    positionSize: number;
  } {
    return {
      pendingEntries: Object.fromEntries(this._pendingEntries),
      openPositions: Object.fromEntries(this._positions),
      stops: Object.fromEntries(this._stops),
      positionSize: this.positionSize,
    };
  }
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

export interface PineResult {
  boxes: BoxDrawing[];
  lines: LineDrawing[];
  labels: LabelDrawing[];
  plots: Record<string, PlotOutput>;
  plotShapes: Record<string, PlotShapeOutput>;
  plotMeta: Record<string, Record<string, unknown>>;
  barCount: number;
  indicatorName: string;
  trades: StrategyTrade[];
  equityCurve: number[];
  strategyState: Record<string, unknown>;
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
  private _totalBars = 0;

  // Persistent state
  state: Record<string, unknown> = Object.create(null);
  private _history = new Map<string, Map<number, unknown>>();
  private _loopOperations = 0;

  // Input values (populated from settings)
  private _inputs: Record<string, unknown> = {};

  // Drawing storage
  boxes: BoxDrawing[] = [];
  lines: LineDrawing[] = [];
  labels: LabelDrawing[] = [];
  private _nextDrawingId = 1;

  // Plot outputs
  plots: Record<string, PlotOutput> = {};
  plotMeta: Record<string, Record<string, unknown>> = {};
  plotShapes: Record<string, PlotShapeOutput> = {};

  // Strategy
  strategy: Strategy;

  // Timeframe ref
  timeframe = { ...timeframe };
  barstate = { ...initialBarState };
  private _minTick: number | undefined;
  private _symbolPointValue = 1;
  private _timezone = 'UTC';

  get syminfo(): { mintick: number; pointvalue: number; timezone: string } {
    if (!Number.isFinite(this._minTick) || this._minTick! <= 0) {
      throw new Error('Symbol minimum tick is required for syminfo; provide broker/chart metadata.');
    }
    return { mintick: this._minTick!, pointvalue: this._symbolPointValue, timezone: this._timezone };
  }

  // Stubs for size/shape/location/xloc
  size = { tiny: 'tiny', small: 'small', normal: 'normal', large: 'large', huge: 'huge' };
  shape = {
    triangleup: 'triangleup', triangledown: 'triangledown', circle: 'circle',
    cross: 'cross', diamond: 'diamond', labelup: 'labelup', labeldown: 'labeldown',
    arrowup: 'arrowup', arrowdown: 'arrowdown', square: 'square', flag: 'flag', xcross: 'xcross',
  };
  location = { belowbar: 'belowbar', abovebar: 'abovebar', absolute: 'absolute', top: 'top', bottom: 'bottom' };
  xloc = { bar_index: 'bar_index', bar_time: 'bar_time' };
  yloc = { price: 'price', abovebar: 'abovebar', belowbar: 'belowbar' };

  // Stateful counters (reset per bar)
  private _taChangeCounter = 0;

  // Settings
  settings: PineSettings = { indicator: '', inputs: [], styles: [] };

  constructor(settings?: PineSettings, opts?: { strategyMode?: boolean; initialCapital?: number; pointValue?: number;
    minTick?: number; timezone?: string; timeframe?: string }) {
    this._minTick = opts?.minTick;
    this._symbolPointValue = opts?.pointValue ?? 1;
    this._timezone = opts?.timezone ?? 'UTC';
    this.timeframe.period = opts?.timeframe ?? '';
    if (settings) {
      this.settings = settings;
      for (const inp of settings.inputs) {
        const key = (inp['key'] ?? inp['title'] ?? '') as string;
        if (key) this._inputs[key] = inp['value'] ?? inp['defval'];
      }
    }
    this.strategy = new Strategy(
      opts?.initialCapital ?? 10_000,
      opts?.strategyMode ?? false,
      opts?.pointValue ?? 1,
      opts?.minTick ?? 0,
    );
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
    this.lastBarIndex = Math.max(this.lastBarIndex, this.barIndex);
    this.barstate.isfirst = this.barIndex === 0;
    this.barstate.islast = this.barIndex === this.lastBarIndex;
    this.barstate.isconfirmed = true;
    this.barstate.isnew = true;
    // Reset per-bar counters
    this._taChangeCounter = 0;
    this._loopOperations = 0;
  }

  // ─── Series access ─────────────────────────────────────────────────

  seriesGet<T>(series: Series<T> | T[] | T, barsBack: number): T | undefined {
    const back = _scalar(barsBack);
    const n = Math.max(0, Math.floor(Number(back) || 0));
    if (series instanceof Series) return series.get(n);
    if (Array.isArray(series)) {
      const idx = series.length - 1 - n;
      return idx >= 0 ? series[idx] : undefined;
    }

    if (n === 0) return series as T;
    return undefined;
  }

  historyGet(key: string, current: unknown, barsBack: number): unknown {
    const back = _scalar(barsBack);
    if (typeof back !== 'number' || !Number.isInteger(back) || back < 0) throw new Error('History offset must be a nonnegative integer.');
    return back === 0 ? _scalar(current) : this._history.get(key)?.get(this.barIndex - back) ?? null;
  }

  commitHistory(values: Record<string, unknown>): void {
    for (const [key, value] of Object.entries(values)) {
      let series = this._history.get(key);
      if (!series) this._history.set(key, series = new Map());
      series.set(this.barIndex, _scalar(value));
    }
  }

  stepLoop(): void {
    if (++this._loopOperations > 100_000) throw new Error('Pine iteration budget exceeded for one closed candle.');
  }

  // ─── Input accessors ───────────────────────────────────────────
  //
  // Signatures MUST match KWARG_SCHEMA in packages/tools/src/pine2js/codegen-js.ts
  // exactly — the codegen fills positional slots in that order when Pine
  // source uses named args (e.g. `input.bool(..., group=GRP, tooltip=...)`).
  // If the two drift apart, input keys stop matching PINE_SETTINGS and user
  // overrides are silently ignored.

  inputBool(
    defval: boolean, title?: string,
    _tooltip?: string, _inline?: string, group?: string, _confirm?: boolean,
  ): boolean {
    const key = this._inputKey(title, group);
    const v = this._inputs[key];
    return typeof v === 'boolean' ? v : defval;
  }

  inputInt(
    defval: number, title?: string,
    _minval?: number, _maxval?: number, _step?: number,
    _tooltip?: string, _inline?: string, group?: string,
    _options?: unknown, _confirm?: boolean,
  ): number {
    const key = this._inputKey(title, group);
    const v = this._inputs[key];
    return typeof v === 'number' ? v : defval;
  }

  inputFloat(
    defval: number, title?: string,
    _minval?: number, _maxval?: number, _step?: number,
    _tooltip?: string, _inline?: string, group?: string,
    _options?: unknown, _confirm?: boolean,
  ): number {
    return this.inputInt(defval, title, _minval, _maxval, _step,
      _tooltip, _inline, group, _options, _confirm);
  }

  inputString(
    defval: string, title?: string,
    _options?: unknown, _tooltip?: string, _inline?: string,
    group?: string, _confirm?: boolean,
  ): string {
    const key = this._inputKey(title, group);
    const v = this._inputs[key];
    const value = typeof v === 'string' ? v : defval;
    if (Array.isArray(_options) && !_options.includes(value)) throw new Error(`Invalid value for input "${title ?? key}": ${value}`);
    return value;
  }

  inputColor(
    defval: string, title?: string,
    _tooltip?: string, _inline?: string, group?: string, _confirm?: boolean,
  ): string {
    const key = this._inputKey(title, group);
    const v = this._inputs[key];
    return typeof v === 'string' ? v : defval;
  }

  inputSource(
    defval: string, title?: string,
    _tooltip?: string, _inline?: string, group?: string,
  ): Series<PineFloat> {
    const key = this._inputKey(title, group);
    const v = this._inputs[key];
    const src = typeof v === 'string' ? v : defval;
    const map: Record<string, Series<PineFloat>> = {
      open: this.open, high: this.high, low: this.low,
      close: this.close, volume: this.volume,
    };
    return map[src] ?? this.close;
  }

  inputSession(
    defval: string, title?: string,
    _options?: unknown, _tooltip?: string, _inline?: string,
    group?: string, _confirm?: boolean,
  ): string {
    const key = this._inputKey(title, group);
    const v = this._inputs[key];
    return typeof v === 'string' ? v : defval;
  }

  setInput(key: string, value: unknown): void {
    this._inputs[key] = value;
  }

  private _inputKey(title?: string, group?: string): string {
    if (group && title) return `${group}::${title}`;
    return title ?? '';
  }

  // ─── Stateful ta methods on rt ────────────────────────────────────

  taChange(value: unknown): PineFloat {
    const key = `_ta_change_${this._taChangeCounter}`;
    this._taChangeCounter++;
    const prev = this.state[key];
    this.state[key] = value;
    if (isNa(prev) || isNa(value)) return null;
    if (typeof value === 'number' && typeof prev === 'number') return value - prev;
    return value === prev ? 0 : 1;
  }

  taAtr(length: number): PineFloat {
    return ta.atr(this, length);
  }

  // ─── Plotting ─────────────────────────────────────────────────────

  plot(
    value: PineFloat, title?: string, color?: PineColor,
    linewidth?: number, style?: string,
    _trackprice?: boolean, _histbase?: PineFloat, _offset?: number,
    _join?: boolean, _editable?: boolean, _showLast?: number,
    display?: string,
  ): void {
    // Honour Pine `display=display.none` — the user intentionally hides the plot.
    if (display === 'none') return;
    const name = title ?? `plot_${Object.keys(this.plots).length}`;
    if (!this.plots[name]) {
      this.plots[name] = { name, values: [], color, linewidth, style };
      this.plotMeta[name] = { color, linewidth };
    }
    this.plots[name].values.push(value);
  }

  plotshape(
    series: PineFloat | boolean,
    title?: string, style?: string,
    location?: string, color?: PineColor,
    _offset?: number, text?: string, _textcolor?: PineColor,
    _editable?: boolean, _size?: string, _showLast?: number,
    display?: string,
  ): void {
    if (display === 'none') return;
    const name = title ?? `shape_${Object.keys(this.plotShapes).length}`;
    if (!this.plotShapes[name]) {
      this.plotShapes[name] = { name, entries: [] };
    }
    const val = typeof series === 'boolean' ? (series ? this.close.current ?? null : null) : series;
    if (!isNa(val)) {
      this.plotShapes[name].entries.push({
        bar: this.barIndex, value: val, shape: style ?? 'circle',
        location: location ?? 'abovebar', color: color ?? null,
        text: text ?? '',
      });
    }
  }

  hline(price: PineFloat, title?: string, color?: PineColor, linestyle?: string, linewidth?: number): void {
    this.plot(price, title ?? 'hline', color, linewidth, linestyle);
  }

  bgcolor(_color?: PineColor, _title?: string, _offset?: number): void {
    // No-op in runtime
  }

  fill(_plot1?: unknown, _plot2?: unknown, _color?: PineColor, _title?: string): void {
    // No-op in runtime
  }

  plotchar(
    series: PineFloat | boolean, title?: string, char?: string,
    location?: string, color?: PineColor, text?: string,
  ): void {
    this.plotshape(series, title, 'circle', location, color, undefined, text ?? char);
  }

  plotarrow(value: PineFloat, title?: string, colorup?: PineColor, colordown?: PineColor): void {
    if (isNa(value)) return;
    const arrowColor = value > 0 ? (colorup ?? color.green) : (colordown ?? color.red);
    this.plotshape(value !== 0, title, value > 0 ? 'arrowup' : 'arrowdown', 'abovebar', arrowColor);
  }

  // ─── Alerts (no-op stubs) ─────────────────────────────────────────

  alert(_message: string, _freq?: string): void {
    // No-op in runtime — alerts are fired by the TradingView platform only.
  }

  alertcondition(_condition: boolean, _title?: string, _message?: string): void {
    // No-op in runtime — alertcondition is a TradingView-only primitive.
  }

  // ─── request.* (stubs returning null series) ──────────────────────

  requestSecurity(_symbol: string, _tf: string, expression: unknown): unknown {
    // Backtest/browser runtime does not fetch external series; return the
    // current-symbol expression as a best-effort identity fallback.
    return expression ?? null;
  }

  requestDividends(_ticker?: string, _field?: string, _gaps?: unknown, _lookahead?: unknown): PineFloat { return null; }
  requestEarnings(_ticker?: string, _field?: string, _gaps?: unknown, _lookahead?: unknown): PineFloat { return null; }
  requestSplits(_ticker?: string, _field?: string, _gaps?: unknown, _lookahead?: unknown): PineFloat { return null; }
  requestFinancial(_ticker?: string, _field?: string, _period?: string): PineFloat { return null; }
  requestQuandl(_ticker?: string, _gaps?: unknown, _index?: number): PineFloat { return null; }

  // ─── table.* (no-op stubs) ────────────────────────────────────────

  tableNew(..._args: unknown[]): number { return this._nextDrawingId++; }
  tableCell(..._args: unknown[]): void { /* no-op */ }
  tableSetBgcolor(..._args: unknown[]): void { /* no-op */ }
  tableSetBorderColor(..._args: unknown[]): void { /* no-op */ }
  tableSetBorderWidth(..._args: unknown[]): void { /* no-op */ }
  tableSetFrameColor(..._args: unknown[]): void { /* no-op */ }
  tableSetFrameWidth(..._args: unknown[]): void { /* no-op */ }
  tableSetPosition(..._args: unknown[]): void { /* no-op */ }
  tableClear(..._args: unknown[]): void { /* no-op */ }
  tableDelete(..._args: unknown[]): void { /* no-op */ }
  tableMergeCells(..._args: unknown[]): void { /* no-op */ }
  tableCellSetText(..._args: unknown[]): void { /* no-op */ }
  tableCellSetTextColor(..._args: unknown[]): void { /* no-op */ }
  tableCellSetTextSize(..._args: unknown[]): void { /* no-op */ }
  tableCellSetBgcolor(..._args: unknown[]): void { /* no-op */ }
  tableCellSetTooltip(..._args: unknown[]): void { /* no-op */ }
  tableCellSetHeight(..._args: unknown[]): void { /* no-op */ }
  tableCellSetWidth(..._args: unknown[]): void { /* no-op */ }
  tableCellSetTextHalign(..._args: unknown[]): void { /* no-op */ }
  tableCellSetTextValign(..._args: unknown[]): void { /* no-op */ }
  tableCellSetTextFontFamily(..._args: unknown[]): void { /* no-op */ }

  // ─── Drawing: Box ─────────────────────────────────────────────────

  boxNew(
    left: number, top: number, right: number, bottom: number,
    borderColor?: PineColor, bgColor?: PineColor,
    borderWidth?: number, borderStyle?: string,
    text?: string, textColor?: PineColor,
    xloc?: string,
  ): number {
    left = _scalar(left as never) as unknown as number;
    top = _scalar(top as never) as unknown as number;
    right = _scalar(right as never) as unknown as number;
    bottom = _scalar(bottom as never) as unknown as number;
    const id = this._nextDrawingId++;
    this.boxes.push({
      id, left, top, right, bottom,
      borderColor: borderColor ?? color.gray,
      bgColor: bgColor ?? null,
      borderWidth: borderWidth ?? 1,
      borderStyle: borderStyle ?? 'solid',
      text: text ?? '', textColor: textColor ?? null,
      xloc: xloc ?? 'bar_index',
    });
    return id;
  }

  boxSetLeft(id: number, left: number): void {
    left = _scalar(left as never) as unknown as number;
    const b = this.boxes.find(b => b.id === id);
    if (b) b.left = left;
  }

  boxSetRight(id: number, right: number): void {
    right = _scalar(right as never) as unknown as number;
    const b = this.boxes.find(b => b.id === id);
    if (b) b.right = right;
  }

  boxSetTop(id: number, top: number): void {
    top = _scalar(top as never) as unknown as number;
    const b = this.boxes.find(b => b.id === id);
    if (b) b.top = top;
  }

  boxSetBottom(id: number, bottom: number): void {
    bottom = _scalar(bottom as never) as unknown as number;
    const b = this.boxes.find(b => b.id === id);
    if (b) b.bottom = bottom;
  }

  boxSetLeftTop(id: number, left: number, top: number): void {
    left = _scalar(left as never) as unknown as number;
    top = _scalar(top as never) as unknown as number;
    const b = this.boxes.find(b => b.id === id);
    if (b) { b.left = left; b.top = top; }
  }

  boxSetRightBottom(id: number, right: number, bottom: number): void {
    right = _scalar(right as never) as unknown as number;
    bottom = _scalar(bottom as never) as unknown as number;
    const b = this.boxes.find(b => b.id === id);
    if (b) { b.right = right; b.bottom = bottom; }
  }

  boxSetBgcolor(id: number, bgColor: PineColor): void {
    const b = this.boxes.find(b => b.id === id);
    if (b) b.bgColor = bgColor;
  }

  boxSetBorderColor(id: number, borderColor: PineColor): void {
    const b = this.boxes.find(b => b.id === id);
    if (b) b.borderColor = borderColor;
  }

  boxSetBorderWidth(id: number, width: number): void {
    const b = this.boxes.find(b => b.id === id);
    if (b) b.borderWidth = width;
  }

  boxSetBorderStyle(id: number, style: string): void {
    const b = this.boxes.find(b => b.id === id);
    if (b) b.borderStyle = style;
  }

  boxSetText(id: number, text: string): void {
    const b = this.boxes.find(b => b.id === id);
    if (b) b.text = text;
  }

  boxSetTextColor(id: number, textColor: PineColor): void {
    const b = this.boxes.find(b => b.id === id);
    if (b) b.textColor = textColor;
  }

  boxGetLeft(id: number): number { return this.boxes.find(b => b.id === id)?.left ?? 0; }
  boxGetRight(id: number): number { return this.boxes.find(b => b.id === id)?.right ?? 0; }
  boxGetTop(id: number): number { return this.boxes.find(b => b.id === id)?.top ?? 0; }
  boxGetBottom(id: number): number { return this.boxes.find(b => b.id === id)?.bottom ?? 0; }

  boxDelete(id: number): void {
    const idx = this.boxes.findIndex(b => b.id === id);
    if (idx >= 0) this.boxes.splice(idx, 1);
  }

  // ─── Drawing: Line ────────────────────────────────────────────────

  lineNew(
    x1: number, y1: number, x2: number, y2: number,
    lineColor?: PineColor, width?: number, style?: string, extend?: string,
    xloc?: string,
  ): number {
    x1 = _scalar(x1 as never) as unknown as number;
    y1 = _scalar(y1 as never) as unknown as number;
    x2 = _scalar(x2 as never) as unknown as number;
    y2 = _scalar(y2 as never) as unknown as number;
    const id = this._nextDrawingId++;
    this.lines.push({
      id, x1, y1, x2, y2,
      color: lineColor ?? color.gray,
      width: width ?? 1,
      style: style ?? 'solid',
      extend: extend ?? 'none',
      xloc: xloc ?? 'bar_index',
    });
    return id;
  }

  lineSetX1(id: number, x: number): void {
    x = _scalar(x as never) as unknown as number;
    const l = this.lines.find(l => l.id === id);
    if (l) l.x1 = x;
  }

  lineSetY1(id: number, y: number): void {
    y = _scalar(y as never) as unknown as number;
    const l = this.lines.find(l => l.id === id);
    if (l) l.y1 = y;
  }

  lineSetX2(id: number, x: number): void {
    x = _scalar(x as never) as unknown as number;
    const l = this.lines.find(l => l.id === id);
    if (l) l.x2 = x;
  }

  lineSetY2(id: number, y: number): void {
    y = _scalar(y as never) as unknown as number;
    const l = this.lines.find(l => l.id === id);
    if (l) l.y2 = y;
  }

  lineSetXy1(id: number, x: number, y: number): void {
    x = _scalar(x as never) as unknown as number;
    y = _scalar(y as never) as unknown as number;
    const l = this.lines.find(l => l.id === id);
    if (l) { l.x1 = x; l.y1 = y; }
  }

  lineSetXy2(id: number, x: number, y: number): void {
    x = _scalar(x as never) as unknown as number;
    y = _scalar(y as never) as unknown as number;
    const l = this.lines.find(l => l.id === id);
    if (l) { l.x2 = x; l.y2 = y; }
  }

  lineSetColor(id: number, c: PineColor): void {
    const l = this.lines.find(l => l.id === id);
    if (l) l.color = c;
  }

  lineSetStyle(id: number, style: string): void {
    const l = this.lines.find(l => l.id === id);
    if (l) l.style = style;
  }

  lineSetWidth(id: number, width: number): void {
    const l = this.lines.find(l => l.id === id);
    if (l) l.width = width;
  }

  lineSetExtend(id: number, extend: string): void {
    const l = this.lines.find(l => l.id === id);
    if (l) l.extend = extend;
  }

  lineGetX1(id: number): number { return this.lines.find(l => l.id === id)?.x1 ?? 0; }
  lineGetY1(id: number): number { return this.lines.find(l => l.id === id)?.y1 ?? 0; }
  lineGetX2(id: number): number { return this.lines.find(l => l.id === id)?.x2 ?? 0; }
  lineGetY2(id: number): number { return this.lines.find(l => l.id === id)?.y2 ?? 0; }

  lineDelete(id: number): void {
    const idx = this.lines.findIndex(l => l.id === id);
    if (idx >= 0) this.lines.splice(idx, 1);
  }

  // ─── Drawing: Label ───────────────────────────────────────────────

  labelNew(
    x: number, y: number, text?: string,
    labelColor?: PineColor, textColor?: PineColor,
    style?: string, size?: string, xloc?: string, yloc?: string,
  ): number {
    x = _scalar(x as never) as unknown as number;
    y = _scalar(y as never) as unknown as number;
    const id = this._nextDrawingId++;
    this.labels.push({
      id, x, y,
      text: text ?? '',
      color: labelColor ?? color.gray,
      textColor: textColor ?? null,
      style: style ?? 'label_down',
      size: size ?? 'normal',
      xloc: xloc ?? 'bar_index',
      yloc: yloc ?? 'price',
    });
    return id;
  }

  labelSetX(id: number, x: number): void {
    x = _scalar(x as never) as unknown as number;
    const lb = this.labels.find(l => l.id === id);
    if (lb) lb.x = x;
  }

  labelSetY(id: number, y: number): void {
    y = _scalar(y as never) as unknown as number;
    const lb = this.labels.find(l => l.id === id);
    if (lb) lb.y = y;
  }

  labelSetXy(id: number, x: number, y: number): void {
    x = _scalar(x as never) as unknown as number;
    y = _scalar(y as never) as unknown as number;
    const lb = this.labels.find(l => l.id === id);
    if (lb) { lb.x = x; lb.y = y; }
  }

  labelSetText(id: number, text: string): void {
    const lb = this.labels.find(l => l.id === id);
    if (lb) lb.text = text;
  }

  labelSetColor(id: number, c: PineColor): void {
    const lb = this.labels.find(l => l.id === id);
    if (lb) lb.color = c;
  }

  labelSetTextcolor(id: number, c: PineColor): void {
    const lb = this.labels.find(l => l.id === id);
    if (lb) lb.textColor = c;
  }

  labelSetStyle(id: number, style: string): void {
    const lb = this.labels.find(l => l.id === id);
    if (lb) lb.style = style;
  }

  labelSetSize(id: number, size: string): void {
    const lb = this.labels.find(l => l.id === id);
    if (lb) lb.size = size;
  }

  labelGetX(id: number): number { return this.labels.find(l => l.id === id)?.x ?? 0; }
  labelGetY(id: number): number { return this.labels.find(l => l.id === id)?.y ?? 0; }
  labelGetText(id: number): string { return this.labels.find(l => l.id === id)?.text ?? ''; }

  labelDelete(id: number): void {
    const idx = this.labels.findIndex(l => l.id === id);
    if (idx >= 0) this.labels.splice(idx, 1);
  }

  // ─── Time utilities ───────────────────────────────────────────────

  timeFunc(resolution = '', session?: string, timezone = this._timezone): PineFloat {
    const now = this.time.current;
    if (isNa(now)) return null;
    if (!['UTC', 'Etc/UTC', 'GMT', 'GMT+0'].includes(timezone)) {
      throw new Error(`Unsupported time() timezone: ${timezone}. UTC session alignment is implemented.`);
    }
    const date = new Date(now);
    const dayStart = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    let anchor = dayStart;
    if (session) {
      const [ranges, weekdays = '1234567'] = session.split(':');
      const minute = date.getUTCHours() * 60 + date.getUTCMinutes();
      let matched = false;
      for (const range of ranges.split(',')) {
        const match = /^(\d{2})(\d{2})-(\d{2})(\d{2})$/.exec(range);
        if (!match) throw new Error(`Unsupported session string: ${session}`);
        const start = Number(match[1]) * 60 + Number(match[2]);
        const end = Number(match[3]) * 60 + Number(match[4]);
        if (start >= 1440 || end > 1440 || Number(match[2]) > 59 || Number(match[4]) > 59) {
          throw new Error(`Invalid session time: ${session}`);
        }
        if (start >= end) throw new Error('Overnight sessions require trading-day alignment that is not implemented.');
        const weekday = date.getUTCDay() + 1;
        if (weekdays.includes(String(weekday)) && minute >= start && minute < end) {
          matched = true;
          anchor = dayStart + start * 60_000;
          break;
        }
      }
      if (!matched) return null;
    }
    const frame = resolution || this.timeframe.period;
    if (!frame) return now;
    if (frame === 'D' || frame === '1D') return dayStart;
    if (!/^[1-9]\d*$/.test(frame)) throw new Error(`Unsupported time() resolution: ${frame}`);
    const duration = Number(frame) * 60_000;
    return anchor + Math.floor((now - anchor) / duration) * duration;
  }

  // ─── Run full dataset ─────────────────────────────────────────────

  run(candles: Candle[], mainFn: (rt: PineRuntime) => void): PineResult {
    this._totalBars = candles.length;
    this.lastBarIndex = candles.length - 1;

    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];

      // Strategy: process pending orders before logic
      this.strategy.processBar(i, c.time, c.open, c.high, c.low, c.close);

      this.feedCandle(c);

      barstate.isfirst = i === 0;
      barstate.islast = i === candles.length - 1;
      barstate.ishistory = !barstate.islast;
      barstate.isnew = true;

      mainFn(this);
    }

    // Close remaining positions
    if (candles.length > 0) {
      const last = candles[candles.length - 1];
      this.strategy.closeRemaining(last.close, last.time);
    }

    return {
      boxes: this.boxes,
      lines: this.lines,
      labels: this.labels,
      plots: this.plots,
      plotShapes: this.plotShapes,
      plotMeta: this.plotMeta,
      barCount: candles.length,
      indicatorName: this.settings.indicator,
      trades: this.strategy.closedTrades,
      equityCurve: this.strategy.equityCurve,
      strategyState: { ...this.state },
    };
  }
}

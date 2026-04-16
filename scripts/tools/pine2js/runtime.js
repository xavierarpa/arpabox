var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// runtime.ts
var runtime_exports = {};
__export(runtime_exports, {
  PineRuntime: () => PineRuntime,
  Series: () => Series,
  Strategy: () => Strategy,
  _add: () => _add,
  _cmp: () => _cmp,
  _div: () => _div,
  _mod: () => _mod,
  _mul: () => _mul,
  _neg: () => _neg,
  _sub: () => _sub,
  _toNum: () => _toNum,
  array: () => array,
  barstate: () => barstate,
  box: () => box,
  color: () => color,
  format: () => format,
  isNa: () => isNa,
  label: () => label,
  line: () => line,
  na: () => na,
  nz: () => nz,
  pineMath: () => pineMath,
  str: () => str,
  strTostring: () => strTostring,
  ta: () => ta,
  timeframe: () => timeframe
});
module.exports = __toCommonJS(runtime_exports);
var Series = class {
  constructor() {
    __publicField(this, "_data", []);
  }
  push(value) {
    this._data.push(value);
  }
  get(barsBack = 0) {
    const idx = this._data.length - 1 - barsBack;
    return idx >= 0 ? this._data[idx] : void 0;
  }
  set(barsBack, value) {
    const idx = this._data.length - 1 - barsBack;
    if (idx >= 0 && idx < this._data.length) this._data[idx] = value;
  }
  get current() {
    return this._data[this._data.length - 1];
  }
  get length() {
    return this._data.length;
  }
  toArray() {
    return [...this._data];
  }
};
function isNa(value) {
  return value === null || value === void 0 || typeof value === "number" && isNaN(value);
}
var na = null;
function nz(value, replacement) {
  if (isNa(value)) {
    return replacement !== void 0 ? replacement : 0;
  }
  return value;
}
function _unwrap(a) {
  if (a instanceof Series) return a.current ?? null;
  return a;
}
function _add(a, b) {
  const ua = _unwrap(a), ub = _unwrap(b);
  if (isNa(ua) || isNa(ub)) return null;
  return ua + ub;
}
function _sub(a, b) {
  const ua = _unwrap(a), ub = _unwrap(b);
  if (isNa(ua) || isNa(ub)) return null;
  return ua - ub;
}
function _mul(a, b) {
  const ua = _unwrap(a), ub = _unwrap(b);
  if (isNa(ua) || isNa(ub)) return null;
  return ua * ub;
}
function _div(a, b) {
  const ua = _unwrap(a), ub = _unwrap(b);
  if (isNa(ua) || isNa(ub) || ub === 0) return null;
  return ua / ub;
}
function _mod(a, b) {
  const ua = _unwrap(a), ub = _unwrap(b);
  if (isNa(ua) || isNa(ub) || ub === 0) return null;
  return ua % ub;
}
function _neg(a) {
  const ua = _unwrap(a);
  if (isNa(ua)) return null;
  return -ua;
}
function _toNum(v) {
  if (typeof v === "number") return v;
  return 0;
}
function _cmp(a, b, op) {
  const ua = _unwrap(a), ub = _unwrap(b);
  if (isNa(ua) || isNa(ub)) return false;
  switch (op) {
    case ">":
      return ua > ub;
    case "<":
      return ua < ub;
    case ">=":
      return ua >= ub;
    case "<=":
      return ua <= ub;
    default:
      return false;
  }
}
function strTostring(value, fmt) {
  if (isNa(value)) return "NaN";
  if (fmt && typeof value === "number") {
    const match = fmt.match(/\.(\d+)f/);
    if (match) return value.toFixed(parseInt(match[1]));
  }
  return String(value);
}
var str = {
  tostring: strTostring,
  contains(source, substr) {
    if (isNa(source) || isNa(substr)) return false;
    return source.includes(substr);
  },
  length(s) {
    if (isNa(s)) return null;
    return s.length;
  },
  replace_all(source, target, replacement) {
    if (isNa(source) || isNa(target) || isNa(replacement)) return null;
    return source.split(target).join(replacement);
  },
  lower(s) {
    if (isNa(s)) return null;
    return s.toLowerCase();
  },
  upper(s) {
    if (isNa(s)) return null;
    return s.toUpperCase();
  },
  startswith(s, prefix) {
    if (isNa(s) || isNa(prefix)) return false;
    return s.startsWith(prefix);
  },
  endswith(s, suffix) {
    if (isNa(s) || isNa(suffix)) return false;
    return s.endsWith(suffix);
  },
  substring(s, begin, end) {
    if (isNa(s)) return null;
    return s.substring(begin, end);
  }
};
var format = {
  mintick: "mintick",
  percent: "percent",
  volume: "volume"
};
var array = {
  new() {
    return [];
  },
  push(arr, val) {
    arr.push(val);
  },
  get(arr, idx) {
    return arr[idx];
  },
  set(arr, idx, val) {
    arr[idx] = val;
  },
  remove(arr, idx) {
    return arr.splice(idx, 1)[0];
  },
  size(arr) {
    return arr.length;
  },
  last(arr) {
    return arr[arr.length - 1];
  },
  first(arr) {
    return arr[0];
  },
  from(...values) {
    return [...values];
  },
  clear(arr) {
    arr.length = 0;
  },
  includes(arr, val) {
    return arr.includes(val);
  },
  indexof(arr, val) {
    return arr.indexOf(val);
  },
  sort(arr, order = 1) {
    arr.sort((a, b) => {
      if (a < b) return -order;
      if (a > b) return order;
      return 0;
    });
  },
  slice(arr, begin, end) {
    return arr.slice(begin, end);
  },
  copy(arr) {
    return [...arr];
  },
  reverse(arr) {
    arr.reverse();
  },
  concat(a, b) {
    return [...a, ...b];
  },
  pop(arr) {
    return arr.pop();
  },
  shift(arr) {
    return arr.shift();
  },
  unshift(arr, val) {
    arr.unshift(val);
  },
  insert(arr, idx, val) {
    arr.splice(idx, 0, val);
  },
  fill(arr, val, begin, end) {
    arr.fill(val, begin, end);
  },
  min(arr) {
    if (arr.length === 0) return null;
    return Math.min(...arr);
  },
  max(arr) {
    if (arr.length === 0) return null;
    return Math.max(...arr);
  },
  sum(arr) {
    return arr.reduce((a, b) => a + b, 0);
  },
  avg(arr) {
    if (arr.length === 0) return null;
    return arr.reduce((a, b) => a + b, 0) / arr.length;
  }
};
var pineMath = {
  abs: (x) => {
    const v = _unwrap(x);
    return isNa(v) ? null : Math.abs(v);
  },
  max: (a, b) => {
    const ua = _unwrap(a), ub = _unwrap(b);
    if (isNa(ua)) return ub;
    if (isNa(ub)) return ua;
    return Math.max(ua, ub);
  },
  min: (a, b) => {
    const ua = _unwrap(a), ub = _unwrap(b);
    if (isNa(ua)) return ub;
    if (isNa(ub)) return ua;
    return Math.min(ua, ub);
  },
  round: (x, precision) => {
    const v = _unwrap(x);
    if (isNa(v)) return null;
    if (precision !== void 0) {
      const f = 10 ** precision;
      return Math.round(v * f) / f;
    }
    return Math.round(v);
  },
  floor: (x) => {
    const v = _unwrap(x);
    return isNa(v) ? null : Math.floor(v);
  },
  ceil: (x) => {
    const v = _unwrap(x);
    return isNa(v) ? null : Math.ceil(v);
  },
  sqrt: (x) => {
    const v = _unwrap(x);
    return isNa(v) ? null : Math.sqrt(v);
  },
  pow: (base, exp) => {
    const ub = _unwrap(base), ue = _unwrap(exp);
    return isNa(ub) || isNa(ue) ? null : Math.pow(ub, ue);
  },
  log: (x) => {
    const v = _unwrap(x);
    return isNa(v) ? null : Math.log(v);
  },
  log10: (x) => {
    const v = _unwrap(x);
    return isNa(v) ? null : Math.log10(v);
  },
  sign: (x) => {
    const v = _unwrap(x);
    return isNa(v) ? null : Math.sign(v);
  },
  avg: (...args) => {
    const valid = args.map((a) => _unwrap(a)).filter((x) => !isNa(x));
    return valid.length > 0 ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
  },
  sum: (a, b) => {
    const ua = _unwrap(a), ub = _unwrap(b);
    return isNa(ua) || isNa(ub) ? null : ua + ub;
  },
  pi: Math.PI,
  e: Math.E,
  phi: 1.618033988749895,
  rphi: 0.618033988749895,
  todegrees: (x) => {
    const v = _unwrap(x);
    return isNa(v) ? null : v * (180 / Math.PI);
  },
  toradians: (x) => {
    const v = _unwrap(x);
    return isNa(v) ? null : v * (Math.PI / 180);
  },
  sin: (x) => {
    const v = _unwrap(x);
    return isNa(v) ? null : Math.sin(v);
  },
  cos: (x) => {
    const v = _unwrap(x);
    return isNa(v) ? null : Math.cos(v);
  },
  tan: (x) => {
    const v = _unwrap(x);
    return isNa(v) ? null : Math.tan(v);
  },
  asin: (x) => {
    const v = _unwrap(x);
    return isNa(v) ? null : Math.asin(v);
  },
  acos: (x) => {
    const v = _unwrap(x);
    return isNa(v) ? null : Math.acos(v);
  },
  atan: (x) => {
    const v = _unwrap(x);
    return isNa(v) ? null : Math.atan(v);
  },
  exp: (x) => {
    const v = _unwrap(x);
    return isNa(v) ? null : Math.exp(v);
  },
  random: () => Math.random()
};
var color = {
  new: (baseColor, transp = 0) => {
    const a = Math.round((100 - transp) * 2.55);
    if (baseColor.startsWith("#")) {
      const rgb = baseColor.slice(0, 7);
      return `${rgb}${a.toString(16).padStart(2, "0")}`;
    }
    return `${baseColor}${a.toString(16).padStart(2, "0")}`;
  },
  rgb: (r, g, b, transp = 0) => {
    const a = Math.round((100 - transp) * 2.55);
    return `rgba(${r},${g},${b},${(a / 255).toFixed(2)})`;
  },
  // Named colors
  red: "#ff0000",
  green: "#00ff00",
  blue: "#0000ff",
  white: "#ffffff",
  black: "#000000",
  orange: "#ff9800",
  yellow: "#ffeb3b",
  purple: "#9c27b0",
  aqua: "#00bcd4",
  gray: "#9e9e9e",
  lime: "#cddc39",
  maroon: "#880000",
  navy: "#000080",
  olive: "#808000",
  silver: "#c0c0c0",
  teal: "#008080",
  fuchsia: "#ff00ff"
};
var line = {
  style_solid: "solid",
  style_dashed: "dashed",
  style_dotted: "dotted",
  style_arrow_left: "arrow_left",
  style_arrow_right: "arrow_right",
  style_arrow_both: "arrow_both"
};
var box = {};
var label = {
  style_label_up: "label_up",
  style_label_down: "label_down",
  style_none: "none",
  style_label_left: "label_left",
  style_label_right: "label_right",
  style_label_center: "label_center",
  style_label_lower_left: "label_lower_left",
  style_label_lower_right: "label_lower_right",
  style_label_upper_left: "label_upper_left",
  style_label_upper_right: "label_upper_right"
};
var ta = {
  sma(src, length) {
    if (src.length < length) return null;
    let sum = 0;
    let count = 0;
    for (let i = 0; i < length; i++) {
      const v = src.get(i);
      if (!isNa(v)) {
        sum += v;
        count++;
      }
    }
    return count > 0 ? sum / count : null;
  },
  ema(src, length, rt) {
    if (src.length < 1) return null;
    const current = src.get(0);
    if (isNa(current)) return null;
    if (rt) {
      const key = `_ta_ema_${length}_${src.length}`;
      const stateKey = `_ta_ema_${length}`;
      const prevEma = rt.state[stateKey];
      const k2 = 2 / (length + 1);
      let emaVal;
      if (prevEma === void 0 || isNa(prevEma)) {
        if (src.length >= length) {
          let sum = 0, count = 0;
          for (let i = 0; i < length; i++) {
            const v = src.get(i);
            if (!isNa(v)) {
              sum += v;
              count++;
            }
          }
          emaVal = count > 0 ? sum / count : current;
        } else {
          emaVal = current;
        }
      } else {
        emaVal = current * k2 + prevEma * (1 - k2);
      }
      rt.state[stateKey] = emaVal;
      return emaVal;
    }
    const k = 2 / (length + 1);
    const prev = src.get(1);
    if (isNa(prev)) return current;
    return current * k + prev * (1 - k);
  },
  rma(src, length, rt) {
    if (src.length < 1) return null;
    const current = src.get(0);
    if (isNa(current)) return null;
    if (rt) {
      const stateKey = `_ta_rma_${length}`;
      const prevRma = rt.state[stateKey];
      let rmaVal;
      if (prevRma === void 0 || isNa(prevRma)) {
        if (src.length >= length) {
          let sum2 = 0, count = 0;
          for (let i = 0; i < length; i++) {
            const v = src.get(i);
            if (!isNa(v)) {
              sum2 += v;
              count++;
            }
          }
          rmaVal = count > 0 ? sum2 / count : current;
        } else {
          return null;
        }
      } else {
        rmaVal = (prevRma * (length - 1) + current) / length;
      }
      rt.state[stateKey] = rmaVal;
      return rmaVal;
    }
    if (src.length < length) return null;
    let sum = 0;
    for (let i = 0; i < length; i++) {
      const v = src.get(i);
      if (!isNa(v)) sum += v;
    }
    return sum / length;
  },
  wma(src, length) {
    if (src.length < length) return null;
    let weightedSum = 0;
    let weightTotal = 0;
    for (let i = 0; i < length; i++) {
      const v = src.get(i);
      if (isNa(v)) return null;
      const w = length - i;
      weightedSum += v * w;
      weightTotal += w;
    }
    return weightedSum / weightTotal;
  },
  vwma(src, vol, length) {
    if (src.length < length || vol.length < length) return null;
    let sumSV = 0;
    let sumV = 0;
    for (let i = 0; i < length; i++) {
      const s = src.get(i);
      const v = vol.get(i);
      if (isNa(s) || isNa(v)) return null;
      sumSV += s * v;
      sumV += v;
    }
    return sumV === 0 ? null : sumSV / sumV;
  },
  stdev(src, length) {
    if (src.length < length) return null;
    let sum = 0, count = 0;
    for (let i = 0; i < length; i++) {
      const v = src.get(i);
      if (isNa(v)) return null;
      sum += v;
      count++;
    }
    const mean = sum / count;
    let sqDiffSum = 0;
    for (let i = 0; i < length; i++) {
      const v = src.get(i);
      sqDiffSum += (v - mean) ** 2;
    }
    return Math.sqrt(sqDiffSum / count);
  },
  variance(src, length) {
    if (src.length < length) return null;
    let sum = 0;
    for (let i = 0; i < length; i++) {
      const v = src.get(i);
      if (isNa(v)) return null;
      sum += v;
    }
    const mean = sum / length;
    let sqDiffSum = 0;
    for (let i = 0; i < length; i++) {
      sqDiffSum += (src.get(i) - mean) ** 2;
    }
    return sqDiffSum / length;
  },
  rsi(src, length) {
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
    return 100 - 100 / (1 + rs);
  },
  tr(rt, handleNa = false) {
    const h = rt.high.get(0);
    const l = rt.low.get(0);
    const pc = rt.close.get(1);
    if (isNa(h) || isNa(l)) return null;
    if (isNa(pc)) {
      return handleNa ? h - l : null;
    }
    return Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
  },
  atr(rt, length) {
    const stateKeyTr = "_ta_atr_series";
    const stateKeyVal = "_ta_atr_val";
    const h = rt.high.get(0);
    const l = rt.low.get(0);
    const pc = rt.close.get(1);
    let trVal;
    if (isNa(h) || isNa(l)) {
      trVal = 0;
    } else if (isNa(pc)) {
      trVal = h - l;
    } else {
      trVal = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
    }
    let trSeries = rt.state[stateKeyTr];
    if (!trSeries) {
      trSeries = [];
      rt.state[stateKeyTr] = trSeries;
    }
    trSeries.push(trVal);
    if (trSeries.length < length) return null;
    const prevAtr = rt.state[stateKeyVal];
    let atrVal;
    if (prevAtr === void 0) {
      let sum = 0;
      for (let i = trSeries.length - length; i < trSeries.length; i++) sum += trSeries[i];
      atrVal = sum / length;
    } else {
      atrVal = (prevAtr * (length - 1) + trVal) / length;
    }
    rt.state[stateKeyVal] = atrVal;
    return atrVal;
  },
  macd(src, fastLen, slowLen, signalLen, rt) {
    const fast = ta.ema(src, fastLen, rt);
    const slow = ta.ema(src, slowLen, rt);
    if (isNa(fast) || isNa(slow)) return [null, null, null];
    const macdLine = fast - slow;
    const stateKey = "_ta_macd_signal";
    if (rt) {
      let macdSeries = rt.state[`${stateKey}_series`];
      if (!macdSeries) {
        macdSeries = new Series();
        rt.state[`${stateKey}_series`] = macdSeries;
      }
      macdSeries.push(macdLine);
      const prevSignal = rt.state[stateKey];
      const k = 2 / (signalLen + 1);
      let signalVal;
      if (prevSignal === void 0 || isNa(prevSignal)) {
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
  bb(src, length, mult = 2) {
    const basis = ta.sma(src, length);
    const dev = ta.stdev(src, length);
    if (isNa(basis) || isNa(dev)) return [null, null, null];
    return [basis + mult * dev, basis, basis - mult * dev];
  },
  cci(src, length) {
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
  mfi(rt, length) {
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
    return 100 - 100 / (1 + mfRatio);
  },
  obv(rt) {
    const stateKey = "_ta_obv";
    const prev = rt.state[stateKey] ?? 0;
    const c = rt.close.get(0), pc = rt.close.get(1), v = rt.volume.get(0);
    if (isNa(c) || isNa(v)) {
      rt.state[stateKey] = prev;
      return prev;
    }
    if (isNa(pc)) {
      rt.state[stateKey] = v;
      return v;
    }
    let newObv;
    if (c > pc) newObv = prev + v;
    else if (c < pc) newObv = prev - v;
    else newObv = prev;
    rt.state[stateKey] = newObv;
    return newObv;
  },
  cum(src, rt) {
    const stateKey = "_ta_cum";
    const prev = rt.state[stateKey] ?? 0;
    const current = src.get(0);
    const val = isNa(current) ? prev : prev + current;
    rt.state[stateKey] = val;
    return val;
  },
  change(src, length = 1, rt) {
    if (rt) {
      const counter = rt.state["_ta_change_counter"] ?? 0;
      const key = `_ta_change_${counter}`;
      rt.state["_ta_change_counter"] = counter + 1;
      let value;
      if (src instanceof Series) {
        value = src.get(0);
      } else {
        value = src;
      }
      const prev = rt.state[key];
      rt.state[key] = value;
      if (isNa(prev) || isNa(value)) return null;
      if (typeof value === "number" && typeof prev === "number") return value - prev;
      return value === prev ? 0 : 1;
    }
    if (src instanceof Series) {
      const curr = src.get(0);
      const prev = src.get(length);
      if (isNa(curr) || isNa(prev)) return null;
      return curr - prev;
    }
    return null;
  },
  highest(src, length) {
    let max = null;
    for (let i = 0; i < length; i++) {
      const v = src.get(i);
      if (!isNa(v) && (isNa(max) || v > max)) max = v;
    }
    return max;
  },
  lowest(src, length) {
    let min = null;
    for (let i = 0; i < length; i++) {
      const v = src.get(i);
      if (!isNa(v) && (isNa(min) || v < min)) min = v;
    }
    return min;
  },
  highestbars(src, length) {
    let maxVal = null;
    let maxIdx = 0;
    for (let i = 0; i < length; i++) {
      const v = src.get(i);
      if (!isNa(v) && (isNa(maxVal) || v > maxVal)) {
        maxVal = v;
        maxIdx = i;
      }
    }
    return isNa(maxVal) ? null : -maxIdx;
  },
  lowestbars(src, length) {
    let minVal = null;
    let minIdx = 0;
    for (let i = 0; i < length; i++) {
      const v = src.get(i);
      if (!isNa(v) && (isNa(minVal) || v < minVal)) {
        minVal = v;
        minIdx = i;
      }
    }
    return isNa(minVal) ? null : -minIdx;
  },
  valuewhen(cond, src, occurrence = 0) {
    if (cond && occurrence === 0) return src.get(0) ?? null;
    return null;
  },
  barssince(cond, rt) {
    if (rt) {
      const key = "_ta_barssince";
      if (cond) {
        rt.state[key] = 0;
        return 0;
      }
      const prev = rt.state[key];
      if (prev === void 0) return null;
      const val = prev + 1;
      rt.state[key] = val;
      return val;
    }
    return cond ? 0 : null;
  },
  crossover(a, b) {
    const aCurr = a.get(0), aPrev = a.get(1);
    const bCurr = typeof b === "number" ? b : b.get(0);
    const bPrev = typeof b === "number" ? b : b.get(1);
    if (isNa(aCurr) || isNa(aPrev) || isNa(bCurr) || isNa(bPrev)) return false;
    return aPrev <= bPrev && aCurr > bCurr;
  },
  crossunder(a, b) {
    const aCurr = a.get(0), aPrev = a.get(1);
    const bCurr = typeof b === "number" ? b : b.get(0);
    const bPrev = typeof b === "number" ? b : b.get(1);
    if (isNa(aCurr) || isNa(aPrev) || isNa(bCurr) || isNa(bPrev)) return false;
    return aPrev >= bPrev && aCurr < bCurr;
  },
  rising(src, length) {
    for (let i = 0; i < length; i++) {
      const curr = src.get(i);
      const prev = src.get(i + 1);
      if (isNa(curr) || isNa(prev) || curr <= prev) return false;
    }
    return true;
  },
  falling(src, length) {
    for (let i = 0; i < length; i++) {
      const curr = src.get(i);
      const prev = src.get(i + 1);
      if (isNa(curr) || isNa(prev) || curr >= prev) return false;
    }
    return true;
  },
  pivothigh(src, leftBars, rightBars) {
    if (src.length < leftBars + rightBars + 1) return null;
    const pivotIdx = rightBars;
    const pivotVal = src.get(pivotIdx);
    if (isNa(pivotVal)) return null;
    for (let i = 0; i < leftBars + rightBars + 1; i++) {
      if (i === pivotIdx) continue;
      const v = src.get(i);
      if (!isNa(v) && v >= pivotVal) return null;
    }
    return pivotVal;
  },
  pivotlow(src, leftBars, rightBars) {
    if (src.length < leftBars + rightBars + 1) return null;
    const pivotIdx = rightBars;
    const pivotVal = src.get(pivotIdx);
    if (isNa(pivotVal)) return null;
    for (let i = 0; i < leftBars + rightBars + 1; i++) {
      if (i === pivotIdx) continue;
      const v = src.get(i);
      if (!isNa(v) && v <= pivotVal) return null;
    }
    return pivotVal;
  },
  percentrank(src, length) {
    if (src.length < length + 1) return null;
    const current = src.get(0);
    if (isNa(current)) return null;
    let count = 0;
    for (let i = 1; i <= length; i++) {
      const v = src.get(i);
      if (!isNa(v) && v < current) count++;
    }
    return count / length * 100;
  },
  correlation(src1, src2, length) {
    if (src1.length < length || src2.length < length) return null;
    let sum1 = 0, sum2 = 0;
    for (let i = 0; i < length; i++) {
      const v1 = src1.get(i), v2 = src2.get(i);
      if (isNa(v1) || isNa(v2)) return null;
      sum1 += v1;
      sum2 += v2;
    }
    const mean1 = sum1 / length, mean2 = sum2 / length;
    let cov = 0, var1 = 0, var2 = 0;
    for (let i = 0; i < length; i++) {
      const d1 = src1.get(i) - mean1, d2 = src2.get(i) - mean2;
      cov += d1 * d2;
      var1 += d1 * d1;
      var2 += d2 * d2;
    }
    const denom = Math.sqrt(var1 * var2);
    return denom === 0 ? 0 : cov / denom;
  },
  linreg(src, length, offset = 0) {
    if (src.length < length + offset) return null;
    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;
    for (let i = 0; i < length; i++) {
      const v = src.get(i + offset);
      if (isNa(v)) return null;
      const x = length - 1 - i;
      sumX += x;
      sumY += v;
      sumXY += x * v;
      sumX2 += x * x;
    }
    const n = length;
    const slope = (n * sumXY - sumX * sumY) / (n * sumX2 - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;
    return intercept + slope * (n - 1);
  },
  swma(src) {
    if (src.length < 4) return null;
    const v0 = src.get(0), v1 = src.get(1), v2 = src.get(2), v3 = src.get(3);
    if (isNa(v0) || isNa(v1) || isNa(v2) || isNa(v3)) return null;
    return (v0 * 1 + v1 * 3 + v2 * 3 + v3 * 1) / 8;
  },
  hma(src, length) {
    const halfLen = Math.floor(length / 2);
    const sqrtLen = Math.floor(Math.sqrt(length));
    const wma1 = ta.wma(src, halfLen);
    const wma2 = ta.wma(src, length);
    if (isNa(wma1) || isNa(wma2)) return null;
    return 2 * wma1 - wma2;
  },
  supertrend(rt, factor, length) {
    const atrVal = ta.atr(rt, length);
    if (isNa(atrVal)) return [null, null];
    const hl2 = ((rt.high.get(0) ?? 0) + (rt.low.get(0) ?? 0)) / 2;
    const upperBand = hl2 + factor * atrVal;
    const lowerBand = hl2 - factor * atrVal;
    const stKey = "_ta_supertrend";
    const prev = rt.state[stKey];
    const close = rt.close.get(0) ?? 0;
    let dir, upper, lower;
    if (!prev) {
      dir = close > upperBand ? 1 : -1;
      upper = upperBand;
      lower = lowerBand;
    } else {
      upper = lowerBand > prev.upper ? lowerBand : close > prev.upper ? prev.upper : lowerBand;
      lower = upperBand < prev.lower ? upperBand : close < prev.lower ? prev.lower : upperBand;
      dir = close > prev.lower ? 1 : close < prev.upper ? -1 : prev.dir;
    }
    rt.state[stKey] = { dir, upper, lower };
    return [dir === 1 ? upper : lower, dir];
  }
};
var barstate = {
  islast: false,
  isfirst: false,
  isconfirmed: true,
  isrealtime: false,
  isnew: true,
  ishistory: true
};
var timeframe = {
  period: "",
  multiplier: 1,
  isintraday: true,
  isdaily: false,
  isweekly: false,
  ismonthly: false,
  isdwm: false
};
var _Strategy = class _Strategy {
  constructor(initialCapital = 1e4, live = false, pointValue = 1) {
    // Expose class constants as instance properties for generated code access
    __publicField(this, "long", _Strategy.long);
    __publicField(this, "short", _Strategy.short);
    __publicField(this, "percent_of_equity", _Strategy.percent_of_equity);
    __publicField(this, "fixed", _Strategy.fixed);
    __publicField(this, "cash", _Strategy.cash);
    __publicField(this, "commission", _Strategy.commission);
    __publicField(this, "_live");
    __publicField(this, "_initialCapital");
    __publicField(this, "_pointValue");
    __publicField(this, "_positions", /* @__PURE__ */ new Map());
    __publicField(this, "_pendingEntries", /* @__PURE__ */ new Map());
    __publicField(this, "_stops", /* @__PURE__ */ new Map());
    __publicField(this, "_globalStop", null);
    __publicField(this, "_barIdx", -1);
    __publicField(this, "_barTime", 0);
    __publicField(this, "_equity");
    __publicField(this, "closedTrades", []);
    __publicField(this, "equityCurve", []);
    this._initialCapital = initialCapital;
    this._live = live;
    this._pointValue = pointValue;
    this._equity = initialCapital;
    this.equityCurve.push(initialCapital);
  }
  get position_size() {
    return this.positionSize;
  }
  get positionSize() {
    if (!this._live) return 0;
    let total = 0;
    for (const pos of this._positions.values()) {
      total += pos.qty * pos.direction;
    }
    return total;
  }
  get equity() {
    return this._live ? this._equity : this._initialCapital;
  }
  entry(id, direction, ...rest) {
    if (!this._live) return;
    const qty = typeof rest[0] === "number" ? rest[0] : 1;
    const limit = typeof rest[1] === "number" ? rest[1] : null;
    this._pendingEntries.set(id, {
      id,
      direction,
      qty,
      limit
    });
  }
  exit(id, ...rest) {
    if (!this._live) return;
    const fromEntry = typeof rest[0] === "string" ? rest[0] : void 0;
    const stop = typeof rest[1] === "number" ? rest[1] : null;
    if (stop !== null && !isNa(stop)) {
      if (fromEntry) {
        this._stops.set(fromEntry, stop);
      } else {
        this._globalStop = stop;
      }
    }
  }
  // Called by engine BEFORE pine_main each bar
  processBar(barIdx, time, o, h, l, c) {
    this._barIdx = barIdx;
    this._barTime = time;
    const stillPending = /* @__PURE__ */ new Map();
    for (const [eid, pe] of this._pendingEntries) {
      if (pe.limit === null) {
        this._fillEntry(pe, o);
      } else {
        if (pe.direction === _Strategy.long && l <= pe.limit) {
          this._fillEntry(pe, pe.limit);
        } else if (pe.direction === _Strategy.short && h >= pe.limit) {
          this._fillEntry(pe, pe.limit);
        } else {
          stillPending.set(eid, pe);
        }
      }
    }
    this._pendingEntries = stillPending;
    const toClose = [];
    for (const [posId, pos] of this._positions) {
      const pv = this._pointValue;
      if (pos.direction === _Strategy.long) {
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
      if (stop === null) continue;
      if (pos.direction === _Strategy.long && l <= stop) {
        toClose.push([posId, stop]);
      } else if (pos.direction === _Strategy.short && h >= stop) {
        toClose.push([posId, stop]);
      }
    }
    for (const [posId, exitPrice] of toClose) {
      this._closePosition(posId, exitPrice, "SL hit");
    }
    this.equityCurve.push(this._equity);
  }
  _fillEntry(pe, fillPrice) {
    const existing = this._positions.get(pe.id);
    if (existing && existing.direction !== pe.direction) {
      this._closePosition(pe.id, fillPrice, "Reversed");
    }
    this._positions.set(pe.id, {
      direction: pe.direction,
      qty: pe.qty,
      entryPrice: fillPrice,
      entryBar: this._barIdx,
      entryTime: this._barTime,
      originalSl: this._stops.get(pe.id) ?? this._globalStop ?? 0,
      mae: 0,
      mfe: 0
    });
  }
  _closePosition(posId, exitPrice, reason) {
    const pos = this._positions.get(posId);
    if (!pos) return;
    this._positions.delete(posId);
    const pnl = (exitPrice - pos.entryPrice) * pos.direction * pos.qty * this._pointValue;
    this._equity += pnl;
    this.closedTrades.push({
      id: posId,
      direction: pos.direction,
      qty: pos.qty,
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
      mae: pos.mae,
      mfe: pos.mfe
    });
    this._stops.delete(posId);
  }
  closeRemaining(closePrice, time) {
    this._barTime = time;
    for (const posId of [...this._positions.keys()]) {
      this._closePosition(posId, closePrice, "End of data");
    }
  }
  // Snapshot for live agent state export
  getState() {
    return {
      pendingEntries: Object.fromEntries(this._pendingEntries),
      openPositions: Object.fromEntries(this._positions),
      stops: Object.fromEntries(this._stops),
      positionSize: this.positionSize
    };
  }
};
__publicField(_Strategy, "long", 1);
__publicField(_Strategy, "short", -1);
__publicField(_Strategy, "percent_of_equity", "percent_of_equity");
__publicField(_Strategy, "fixed", "fixed");
__publicField(_Strategy, "cash", "cash");
__publicField(_Strategy, "commission", {
  percent: "percent",
  cash_per_contract: "cash_per_contract",
  cash_per_order: "cash_per_order"
});
var Strategy = _Strategy;
var PineRuntime = class {
  constructor(settings, opts) {
    // OHLCV series
    __publicField(this, "open", new Series());
    __publicField(this, "high", new Series());
    __publicField(this, "low", new Series());
    __publicField(this, "close", new Series());
    __publicField(this, "volume", new Series());
    __publicField(this, "time", new Series());
    __publicField(this, "barIndex", 0);
    __publicField(this, "lastBarIndex", 0);
    __publicField(this, "_totalBars", 0);
    // Persistent state
    __publicField(this, "state", {});
    // Input values (populated from settings)
    __publicField(this, "_inputs", {});
    // Drawing storage
    __publicField(this, "boxes", []);
    __publicField(this, "lines", []);
    __publicField(this, "labels", []);
    __publicField(this, "_nextDrawingId", 1);
    // Plot outputs
    __publicField(this, "plots", {});
    __publicField(this, "plotMeta", {});
    __publicField(this, "plotShapes", {});
    // Strategy
    __publicField(this, "strategy");
    // Timeframe ref
    __publicField(this, "timeframe", timeframe);
    // Stubs for size/shape/location/xloc
    __publicField(this, "size", { tiny: "tiny", small: "small", normal: "normal", large: "large", huge: "huge" });
    __publicField(this, "shape", {
      triangleup: "triangleup",
      triangledown: "triangledown",
      circle: "circle",
      cross: "cross",
      diamond: "diamond",
      labelup: "labelup",
      labeldown: "labeldown",
      arrowup: "arrowup",
      arrowdown: "arrowdown",
      square: "square",
      flag: "flag",
      xcross: "xcross"
    });
    __publicField(this, "location", { belowbar: "belowbar", abovebar: "abovebar", absolute: "absolute", top: "top", bottom: "bottom" });
    __publicField(this, "xloc", { bar_index: "bar_index", bar_time: "bar_time" });
    // Stateful counters (reset per bar)
    __publicField(this, "_taChangeCounter", 0);
    __publicField(this, "_emaCounter", 0);
    __publicField(this, "_rmaCounter", 0);
    __publicField(this, "_atrCounter", 0);
    __publicField(this, "_macdCounter", 0);
    __publicField(this, "_obvCounter", 0);
    __publicField(this, "_cumCounter", 0);
    __publicField(this, "_supertrendCounter", 0);
    __publicField(this, "_barstsinceCounter", 0);
    // Settings
    __publicField(this, "settings", { indicator: "", inputs: [], styles: [] });
    if (settings) {
      this.settings = settings;
      for (const inp of settings.inputs) {
        const key = inp["key"] ?? inp["title"] ?? "";
        if (key) this._inputs[key] = inp["value"] ?? inp["defval"];
      }
    }
    this.strategy = new Strategy(
      opts?.initialCapital ?? 1e4,
      opts?.strategyMode ?? false,
      opts?.pointValue ?? 1
    );
  }
  // ─── Feed candles ───────────────────────────────────────────────────
  feedCandle(candle) {
    this.open.push(candle.open);
    this.high.push(candle.high);
    this.low.push(candle.low);
    this.close.push(candle.close);
    this.volume.push(candle.volume ?? 0);
    this.time.push(candle.time);
    this.barIndex = this.open.length - 1;
    this._taChangeCounter = 0;
    this._emaCounter = 0;
    this._rmaCounter = 0;
    this._atrCounter = 0;
    this._macdCounter = 0;
    this._obvCounter = 0;
    this._cumCounter = 0;
    this._supertrendCounter = 0;
    this._barstsinceCounter = 0;
  }
  // ─── Series access ─────────────────────────────────────────────────
  seriesGet(series, barsBack) {
    const idx = typeof barsBack === "number" ? barsBack : 0;
    if (series instanceof Series) return series.get(idx);
    if (idx === 0) return series;
    return void 0;
  }
  // ─── Input accessors (extra Pine kwargs ignored) ───────────────
  inputBool(defval, title, ..._rest) {
    const group = typeof _rest[0] === "string" ? _rest[0] : void 0;
    const key = this._inputKey(title, group);
    const v = this._inputs[key];
    return typeof v === "boolean" ? v : defval;
  }
  inputInt(defval, title, ..._rest) {
    const group = typeof _rest[0] === "string" ? _rest[0] : void 0;
    const key = this._inputKey(title, group);
    const v = this._inputs[key];
    return typeof v === "number" ? v : defval;
  }
  inputFloat(defval, title, ..._rest) {
    return this.inputInt(defval, title, ..._rest);
  }
  inputString(defval, title, ..._rest) {
    const group = typeof _rest[0] === "string" ? _rest[0] : void 0;
    const key = this._inputKey(title, group);
    const v = this._inputs[key];
    return typeof v === "string" ? v : defval;
  }
  inputColor(defval, title, ..._rest) {
    return this.inputString(defval, title, ..._rest);
  }
  inputSource(defval, title, ..._rest) {
    const src = this.inputString(defval, title, ..._rest);
    const map = {
      open: this.open,
      high: this.high,
      low: this.low,
      close: this.close,
      volume: this.volume
    };
    return map[src] ?? this.close;
  }
  inputSession(defval, title, ..._rest) {
    return this.inputString(defval, title, ..._rest);
  }
  setInput(key, value) {
    this._inputs[key] = value;
  }
  _inputKey(title, group) {
    if (group && title) return `${group}::${title}`;
    return title ?? "";
  }
  // ─── Stateful ta methods on rt ────────────────────────────────────
  taChange(value) {
    const key = `_ta_change_${this._taChangeCounter}`;
    this._taChangeCounter++;
    const prev = this.state[key];
    this.state[key] = value;
    if (isNa(prev) || isNa(value)) return null;
    if (typeof value === "number" && typeof prev === "number") return value - prev;
    return value === prev ? 0 : 1;
  }
  // ─── Private EMA / RMA helpers (explicit state key) ────────────
  _emaCalc(src, length, stateKey) {
    const current = src.get(0);
    if (isNa(current)) return null;
    const prevEma = this.state[stateKey];
    const k = 2 / (length + 1);
    let emaVal;
    if (prevEma === void 0 || isNa(prevEma)) {
      if (src.length >= length) {
        let sum = 0, count = 0;
        for (let i = 0; i < length; i++) {
          const v = src.get(i);
          if (!isNa(v)) {
            sum += v;
            count++;
          }
        }
        emaVal = count > 0 ? sum / count : current;
      } else {
        emaVal = current;
      }
    } else {
      emaVal = current * k + prevEma * (1 - k);
    }
    this.state[stateKey] = emaVal;
    return emaVal;
  }
  _rmaCalc(src, length, stateKey) {
    const current = src.get(0);
    if (isNa(current)) return null;
    const prevRma = this.state[stateKey];
    let rmaVal;
    if (prevRma === void 0 || isNa(prevRma)) {
      if (src.length >= length) {
        let sum = 0, count = 0;
        for (let i = 0; i < length; i++) {
          const v = src.get(i);
          if (!isNa(v)) {
            sum += v;
            count++;
          }
        }
        rmaVal = count > 0 ? sum / count : current;
      } else {
        return null;
      }
    } else {
      rmaVal = (prevRma * (length - 1) + current) / length;
    }
    this.state[stateKey] = rmaVal;
    return rmaVal;
  }
  // ─── Per-call-site stateful ta methods ────────────────────────────
  taEma(src, length) {
    const key = `_ta_ema_${this._emaCounter++}`;
    return this._emaCalc(src, length, key);
  }
  taRma(src, length) {
    const key = `_ta_rma_${this._rmaCounter++}`;
    return this._rmaCalc(src, length, key);
  }
  taAtr(length) {
    const base = `_ta_atr_${this._atrCounter++}`;
    const trKey = `${base}_series`;
    const valKey = `${base}_val`;
    const h = this.high.get(0), l = this.low.get(0), pc = this.close.get(1);
    let trVal;
    if (isNa(h) || isNa(l)) trVal = 0;
    else if (isNa(pc)) trVal = h - l;
    else trVal = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
    let trSeries = this.state[trKey];
    if (!trSeries) {
      trSeries = [];
      this.state[trKey] = trSeries;
    }
    trSeries.push(trVal);
    if (trSeries.length < length) return null;
    const prevAtr = this.state[valKey];
    let atrVal;
    if (prevAtr === void 0) {
      let sum = 0;
      for (let i = trSeries.length - length; i < trSeries.length; i++) sum += trSeries[i];
      atrVal = sum / length;
    } else {
      atrVal = (prevAtr * (length - 1) + trVal) / length;
    }
    this.state[valKey] = atrVal;
    return atrVal;
  }
  taTr(handleNa = false) {
    return ta.tr(this, handleNa);
  }
  taMfi(_src, length) {
    return ta.mfi(this, length);
  }
  taObv() {
    const key = `_ta_obv_${this._obvCounter++}`;
    const prev = this.state[key] ?? 0;
    const c = this.close.get(0), pc = this.close.get(1), v = this.volume.get(0);
    if (isNa(c) || isNa(v)) {
      this.state[key] = prev;
      return prev;
    }
    if (isNa(pc)) {
      this.state[key] = v;
      return v;
    }
    let newObv;
    if (c > pc) newObv = prev + v;
    else if (c < pc) newObv = prev - v;
    else newObv = prev;
    this.state[key] = newObv;
    return newObv;
  }
  taCum(src) {
    const key = `_ta_cum_${this._cumCounter++}`;
    const prev = this.state[key] ?? 0;
    const current = src.get(0);
    const val = isNa(current) ? prev : prev + current;
    this.state[key] = val;
    return val;
  }
  taMacd(src, fastLen, slowLen, signalLen) {
    const base = `_ta_macd_${this._macdCounter++}`;
    const fast = this._emaCalc(src, fastLen, `${base}_fast`);
    const slow = this._emaCalc(src, slowLen, `${base}_slow`);
    if (isNa(fast) || isNa(slow)) return [null, null, null];
    const macdLine = fast - slow;
    let macdSeries = this.state[`${base}_series`];
    if (!macdSeries) {
      macdSeries = new Series();
      this.state[`${base}_series`] = macdSeries;
    }
    macdSeries.push(macdLine);
    const signalKey = `${base}_signal`;
    const prevSignal = this.state[signalKey];
    const k = 2 / (signalLen + 1);
    let signalVal;
    if (prevSignal === void 0 || isNa(prevSignal)) {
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
    this.state[signalKey] = signalVal;
    return [macdLine, signalVal, macdLine - signalVal];
  }
  taSupertrend(factor, length) {
    const base = `_ta_supertrend_${this._supertrendCounter++}`;
    const h = this.high.get(0), l = this.low.get(0), pc = this.close.get(1);
    let trVal;
    if (isNa(h) || isNa(l)) trVal = 0;
    else if (isNa(pc)) trVal = h - l;
    else trVal = Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc));
    let trSeries = this.state[`${base}_tr`];
    if (!trSeries) {
      trSeries = [];
      this.state[`${base}_tr`] = trSeries;
    }
    trSeries.push(trVal);
    if (trSeries.length < length) return [null, null];
    const prevAtrVal = this.state[`${base}_atr`];
    let atrVal;
    if (prevAtrVal === void 0) {
      let sum = 0;
      for (let i = trSeries.length - length; i < trSeries.length; i++) sum += trSeries[i];
      atrVal = sum / length;
    } else {
      atrVal = (prevAtrVal * (length - 1) + trVal) / length;
    }
    this.state[`${base}_atr`] = atrVal;
    const hl2 = ((h ?? 0) + (l ?? 0)) / 2;
    const upperBand = hl2 + factor * atrVal;
    const lowerBand = hl2 - factor * atrVal;
    const prev = this.state[`${base}_state`];
    const close = this.close.get(0) ?? 0;
    const prevClose = this.close.get(1) ?? 0;
    let dir, finalUpper, finalLower;
    if (!prev) {
      dir = close > upperBand ? 1 : -1;
      finalUpper = upperBand;
      finalLower = lowerBand;
    } else {
      finalLower = prevClose > prev.lower ? Math.max(lowerBand, prev.lower) : lowerBand;
      finalUpper = prevClose < prev.upper ? Math.min(upperBand, prev.upper) : upperBand;
      dir = prev.dir === -1 && close > prev.upper ? 1 : prev.dir === 1 && close < prev.lower ? -1 : prev.dir;
    }
    this.state[`${base}_state`] = { dir, upper: finalUpper, lower: finalLower };
    return [dir === 1 ? finalLower : finalUpper, dir];
  }
  taBarssince(cond) {
    const key = `_ta_barssince_${this._barstsinceCounter++}`;
    if (cond) {
      this.state[key] = 0;
      return 0;
    }
    const prev = this.state[key];
    if (prev === void 0) return null;
    const val = prev + 1;
    this.state[key] = val;
    return val;
  }
  // ─── Plotting ─────────────────────────────────────────────────────
  plot(value, title, color2, linewidth, style) {
    const name = title ?? `plot_${Object.keys(this.plots).length}`;
    if (!this.plots[name]) {
      this.plots[name] = { name, values: [], color: color2, linewidth, style };
      this.plotMeta[name] = { color: color2, linewidth };
    }
    this.plots[name].values.push(value);
  }
  plotshape(series, title, style, location, color2, text, textcolor, size) {
    const name = title ?? `shape_${Object.keys(this.plotShapes).length}`;
    if (!this.plotShapes[name]) {
      this.plotShapes[name] = { name, entries: [] };
    }
    const val = typeof series === "boolean" ? series ? this.close.current ?? null : null : series;
    if (!isNa(val)) {
      this.plotShapes[name].entries.push({
        bar: this.barIndex,
        value: val,
        shape: style ?? "circle",
        color: color2 ?? null,
        text: text ?? ""
      });
    }
  }
  hline(price, title, color2, linestyle, linewidth) {
    this.plot(price, title ?? "hline", color2, linewidth, linestyle);
  }
  bgcolor(_color, _title, _offset) {
  }
  fill(_plot1, _plot2, _color, _title) {
  }
  plotchar(series, title, char, location, color2, text) {
    this.plotshape(series, title, "circle", location, color2, text ?? char);
  }
  plotarrow(value, title, colorup, colordown) {
    if (isNa(value)) return;
    const arrowColor = value > 0 ? colorup ?? color.green : colordown ?? color.red;
    this.plotshape(value !== 0, title, value > 0 ? "arrowup" : "arrowdown", "abovebar", arrowColor);
  }
  // ─── Drawing: Box ─────────────────────────────────────────────────
  boxNew(left, top, right, bottom, borderColor, bgColor, borderWidth, borderStyle, text, textColor, xloc) {
    const id = this._nextDrawingId++;
    this.boxes.push({
      id,
      left: _unwrap(left) ?? 0,
      top: _unwrap(top) ?? 0,
      right: _unwrap(right) ?? 0,
      bottom: _unwrap(bottom) ?? 0,
      borderColor: borderColor ?? color.gray,
      bgColor: bgColor ?? null,
      borderWidth: borderWidth ?? 1,
      borderStyle: borderStyle ?? "solid",
      text: text ?? "",
      textColor: textColor ?? null,
      xloc: xloc ?? "bar_index"
    });
    return id;
  }
  boxSetLeft(id, left) {
    const b = this.boxes.find((b2) => b2.id === id);
    if (b) b.left = left;
  }
  boxSetRight(id, right) {
    const b = this.boxes.find((b2) => b2.id === id);
    if (b) b.right = _unwrap(right) ?? 0;
  }
  boxSetTop(id, top) {
    const b = this.boxes.find((b2) => b2.id === id);
    if (b) b.top = top;
  }
  boxSetBottom(id, bottom) {
    const b = this.boxes.find((b2) => b2.id === id);
    if (b) b.bottom = bottom;
  }
  boxSetLeftTop(id, left, top) {
    const b = this.boxes.find((b2) => b2.id === id);
    if (b) {
      b.left = left;
      b.top = top;
    }
  }
  boxSetRightBottom(id, right, bottom) {
    const b = this.boxes.find((b2) => b2.id === id);
    if (b) {
      b.right = right;
      b.bottom = bottom;
    }
  }
  boxSetBgcolor(id, bgColor) {
    const b = this.boxes.find((b2) => b2.id === id);
    if (b) b.bgColor = bgColor;
  }
  boxSetBorderColor(id, borderColor) {
    const b = this.boxes.find((b2) => b2.id === id);
    if (b) b.borderColor = borderColor;
  }
  boxSetBorderWidth(id, width) {
    const b = this.boxes.find((b2) => b2.id === id);
    if (b) b.borderWidth = width;
  }
  boxSetBorderStyle(id, style) {
    const b = this.boxes.find((b2) => b2.id === id);
    if (b) b.borderStyle = style;
  }
  boxSetText(id, text) {
    const b = this.boxes.find((b2) => b2.id === id);
    if (b) b.text = text;
  }
  boxSetTextColor(id, textColor) {
    const b = this.boxes.find((b2) => b2.id === id);
    if (b) b.textColor = textColor;
  }
  boxGetLeft(id) {
    return this.boxes.find((b) => b.id === id)?.left ?? 0;
  }
  boxGetRight(id) {
    return this.boxes.find((b) => b.id === id)?.right ?? 0;
  }
  boxGetTop(id) {
    return this.boxes.find((b) => b.id === id)?.top ?? 0;
  }
  boxGetBottom(id) {
    return this.boxes.find((b) => b.id === id)?.bottom ?? 0;
  }
  boxDelete(id) {
    const idx = this.boxes.findIndex((b) => b.id === id);
    if (idx >= 0) this.boxes.splice(idx, 1);
  }
  // ─── Drawing: Line ────────────────────────────────────────────────
  lineNew(x1, y1, x2, y2, lineColor, style, width, extend, xloc) {
    const id = this._nextDrawingId++;
    this.lines.push({
      id,
      x1: _unwrap(x1) ?? 0,
      y1: _unwrap(y1) ?? 0,
      x2: _unwrap(x2) ?? 0,
      y2: _unwrap(y2) ?? 0,
      color: lineColor ?? color.gray,
      width: width ?? 1,
      style: style ?? "solid",
      extend: extend ?? "none",
      xloc: xloc ?? "bar_index"
    });
    return id;
  }
  lineSetX1(id, x) {
    const l = this.lines.find((l2) => l2.id === id);
    if (l) l.x1 = x;
  }
  lineSetY1(id, y) {
    const l = this.lines.find((l2) => l2.id === id);
    if (l) l.y1 = y;
  }
  lineSetX2(id, x) {
    const l = this.lines.find((l2) => l2.id === id);
    if (l) l.x2 = x;
  }
  lineSetY2(id, y) {
    const l = this.lines.find((l2) => l2.id === id);
    if (l) l.y2 = y;
  }
  lineSetXy1(id, x, y) {
    const l = this.lines.find((l2) => l2.id === id);
    if (l) {
      l.x1 = x;
      l.y1 = y;
    }
  }
  lineSetXy2(id, x, y) {
    const l = this.lines.find((l2) => l2.id === id);
    if (l) {
      l.x2 = _unwrap(x) ?? 0;
      l.y2 = _unwrap(y) ?? 0;
    }
  }
  lineSetColor(id, c) {
    const l = this.lines.find((l2) => l2.id === id);
    if (l) l.color = c;
  }
  lineSetStyle(id, style) {
    const l = this.lines.find((l2) => l2.id === id);
    if (l) l.style = style;
  }
  lineSetWidth(id, width) {
    const l = this.lines.find((l2) => l2.id === id);
    if (l) l.width = width;
  }
  lineSetExtend(id, extend) {
    const l = this.lines.find((l2) => l2.id === id);
    if (l) l.extend = extend;
  }
  lineGetX1(id) {
    return this.lines.find((l) => l.id === id)?.x1 ?? 0;
  }
  lineGetY1(id) {
    return this.lines.find((l) => l.id === id)?.y1 ?? 0;
  }
  lineGetX2(id) {
    return this.lines.find((l) => l.id === id)?.x2 ?? 0;
  }
  lineGetY2(id) {
    return this.lines.find((l) => l.id === id)?.y2 ?? 0;
  }
  lineDelete(id) {
    const idx = this.lines.findIndex((l) => l.id === id);
    if (idx >= 0) this.lines.splice(idx, 1);
  }
  // ─── Drawing: Label ───────────────────────────────────────────────
  labelNew(x, y, text, labelColor, textColor, style, size, xloc) {
    const id = this._nextDrawingId++;
    this.labels.push({
      id,
      x,
      y,
      text: text ?? "",
      color: labelColor ?? color.gray,
      textColor: textColor ?? null,
      style: style ?? "label_down",
      size: size ?? "normal",
      xloc: xloc ?? "bar_index"
    });
    return id;
  }
  labelSetX(id, x) {
    const lb = this.labels.find((l) => l.id === id);
    if (lb) lb.x = x;
  }
  labelSetY(id, y) {
    const lb = this.labels.find((l) => l.id === id);
    if (lb) lb.y = y;
  }
  labelSetXy(id, x, y) {
    const lb = this.labels.find((l) => l.id === id);
    if (lb) {
      lb.x = x;
      lb.y = y;
    }
  }
  labelSetText(id, text) {
    const lb = this.labels.find((l) => l.id === id);
    if (lb) lb.text = text;
  }
  labelSetColor(id, c) {
    const lb = this.labels.find((l) => l.id === id);
    if (lb) lb.color = c;
  }
  labelSetTextcolor(id, c) {
    const lb = this.labels.find((l) => l.id === id);
    if (lb) lb.textColor = c;
  }
  labelSetStyle(id, style) {
    const lb = this.labels.find((l) => l.id === id);
    if (lb) lb.style = style;
  }
  labelSetSize(id, size) {
    const lb = this.labels.find((l) => l.id === id);
    if (lb) lb.size = size;
  }
  labelGetX(id) {
    return this.labels.find((l) => l.id === id)?.x ?? 0;
  }
  labelGetY(id) {
    return this.labels.find((l) => l.id === id)?.y ?? 0;
  }
  labelGetText(id) {
    return this.labels.find((l) => l.id === id)?.text ?? "";
  }
  labelDelete(id) {
    const idx = this.labels.findIndex((l) => l.id === id);
    if (idx >= 0) this.labels.splice(idx, 1);
  }
  // ─── Time utilities ───────────────────────────────────────────────
  timeFunc(session, _resolution, _timezone) {
    return this.time.current ?? null;
  }
  // ─── Run full dataset ─────────────────────────────────────────────
  run(candles, mainFn) {
    this._totalBars = candles.length;
    this.lastBarIndex = candles.length - 1;
    for (let i = 0; i < candles.length; i++) {
      const c = candles[i];
      this.strategy.processBar(i, c.time, c.open, c.high, c.low, c.close);
      this.feedCandle(c);
      barstate.isfirst = i === 0;
      barstate.islast = i === candles.length - 1;
      barstate.ishistory = !barstate.islast;
      barstate.isnew = true;
      mainFn(this);
    }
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
      strategyState: { ...this.state }
    };
  }
};

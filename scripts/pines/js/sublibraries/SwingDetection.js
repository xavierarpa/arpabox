// Auto-generated from Pine Script v5 by pine2js.
// Do not edit — regenerate from the .pine source.

const {
  PineRuntime, Series,
  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum, _scalar,
  strTostring, str, format, ta, color, pineMath, array,
  barstate, timeframe, Strategy,
  line: lineStyle, label: labelStyle,
} = require('./pine-runtime');

function isSwingLow(rt, lb) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let result = false;
  if (_cmp(bar_index, _mul(lb, 2), '>=')) {
    let pivotLow = rt.seriesGet(low, lb);
    let isLowest = true;
    const _start = _toNum(0), _end = _toNum(_mul(lb, 2));
    for (let j = _start; _start <= _end ? j <= _end : j >= _end; j += _start <= _end ? 1 : -1) {
      if (_cmp(rt.seriesGet(low, j), pivotLow, '<')) {
        isLowest = false;
        break;
      }
    }
    result = isLowest;
  }
  return result;
}

function isSwingHigh(rt, lb) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let result = false;
  if (_cmp(bar_index, _mul(lb, 2), '>=')) {
    let pivotHigh = rt.seriesGet(high, lb);
    let isHighest = true;
    const _start = _toNum(0), _end = _toNum(_mul(lb, 2));
    for (let j = _start; _start <= _end ? j <= _end : j >= _end; j += _start <= _end ? 1 : -1) {
      if (_cmp(rt.seriesGet(high, j), pivotHigh, '>')) {
        isHighest = false;
        break;
      }
    }
    result = isHighest;
  }
  return result;
}

function pineMain(rt) {
  const open = rt.open;
  const high = rt.high;
  const low = rt.low;
  const close = rt.close;
  const volume = rt.volume;
  const time = rt.time;
  const barIndex = rt.barIndex;
  const bar_index = rt.barIndex;
  const lastBarIndex = rt.lastBarIndex;
  const last_bar_index = rt.lastBarIndex;



}

const PINE_SETTINGS = {"library":"SwingDetection","inputs":[],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS, isSwingLow, isSwingHigh };
module.exports.PINE_DECL_KIND = "library";

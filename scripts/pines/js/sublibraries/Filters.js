// Auto-generated from Pine Script v5 by pine2js.
// Do not edit — regenerate from the .pine source.

const {
  PineRuntime, Series,
  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum, _scalar,
  strTostring, str, format, ta, color, pineMath, array,
  barstate, timeframe, Strategy,
  line: lineStyle, label: labelStyle,
} = require('./pine-runtime');

function isMaBullish(rt, maValue, useMa) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  return ((!useMa) || _cmp(close, maValue, '>'));
}

function isMaBearish(rt, maValue, useMa) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  return ((!useMa) || _cmp(close, maValue, '<'));
}

function inSession(rt, sessionStr, tz, useSession) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  return ((!useSession) || _cmp(rt.timeFunc(rt.timeframe.period, sessionStr, tz), 0, '>'));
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

const PINE_SETTINGS = {"library":"Filters","inputs":[],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS, isMaBullish, isMaBearish, inSession };
module.exports.PINE_DECL_KIND = "library";

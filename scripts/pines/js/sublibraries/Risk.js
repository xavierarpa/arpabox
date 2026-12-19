// Auto-generated from Pine Script v5 by pine2js.
// Do not edit — regenerate from the .pine source.

const {
  PineRuntime, Series,
  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum, _scalar,
  strTostring, str, format, ta, color, pineMath, array,
  barstate, timeframe, Strategy,
  line: lineStyle, label: labelStyle,
} = require('./pine-runtime');

function calcPositionSize(rt, equity, riskPct, entryPrice, slPrice) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let riskAmount = _mul(equity, _div(riskPct, 100));
  let slDist = pineMath.abs(_sub(entryPrice, slPrice));
  return (_cmp(slDist, 0, '>') ? _div(riskAmount, slDist) : null);
}

function canTrade(rt, dailyCount, maxTrades) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  return _cmp(dailyCount, maxTrades, '<');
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

const PINE_SETTINGS = {"library":"Risk","inputs":[],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS, calcPositionSize, canTrade };
module.exports.PINE_DECL_KIND = "library";

// Auto-generated from Pine Script v5 by pine2js.
// Do not edit — regenerate from the .pine source.

const {
  PineRuntime, Series,
  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum, _scalar,
  strTostring, str, format, ta, color, pineMath, array,
  barstate, timeframe, Strategy,
  line: lineStyle, label: labelStyle,
} = require('./pine-runtime');

function detectBreakout(rt, bTop, bBottom, dir) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let DIR_UP = rt.state['DIR_UP'];
  let result = 0;
  if ((dir === DIR_UP)) {
    if (_cmp(high, bTop, '>')) {
      result = 1;
    }
     else if (_cmp(low, bBottom, '<')) {
      result = _neg(1);
    }
  }
   else {
    if (_cmp(low, bBottom, '<')) {
      result = 1;
    }
     else if (_cmp(high, bTop, '>')) {
      result = _neg(1);
    }
  }
  return result;
}

function findLevelBreak(rt, level, isSupport, lookback) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let breakK = _neg(1);
  if (_cmp(lookback, 1, '>')) {
    const _start = _toNum(_sub(lookback, 1)), _end = _toNum(0);
    for (let k = _start; _start <= _end ? k <= _end : k >= _end; k += _start <= _end ? 1 : -1) {
      let broken = (isSupport ? _cmp(rt.seriesGet(low, k), level, '<') : _cmp(rt.seriesGet(high, k), level, '>'));
      if (broken) {
        breakK = k;
        break;
      }
    }
  }
  return breakK;
}

function isContained(rt, tops, bots, newTop, newBot) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let hit = false;
  if (_cmp(array.size(tops), 0, '>')) {
    const _start = _toNum(0), _end = _toNum(_sub(array.size(tops), 1));
    for (let k = _start; _start <= _end ? k <= _end : k >= _end; k += _start <= _end ? 1 : -1) {
      if ((_cmp(array.get(tops, k), newTop, '>=') && _cmp(array.get(bots, k), newBot, '<='))) {
        hit = true;
        break;
      }
    }
  }
  return hit;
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

  if (rt.state['DIR_UP'] === undefined) {
    rt.state['DIR_UP'] = 1;
  }
  let DIR_UP = rt.state['DIR_UP'];
  if (rt.state['DIR_DOWN'] === undefined) {
    rt.state['DIR_DOWN'] = _neg(1);
  }
  let DIR_DOWN = rt.state['DIR_DOWN'];


  rt.state['DIR_UP'] = DIR_UP;
  rt.state['DIR_DOWN'] = DIR_DOWN;
}

const PINE_SETTINGS = {"library":"Breakout","inputs":[],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS, detectBreakout, findLevelBreak, isContained };
module.exports.PINE_DECL_KIND = "library";

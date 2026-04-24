// Auto-generated from Pine Script v5 by pine2js.
// Do not edit — regenerate from the .pine source.

const {
  PineRuntime, Series,
  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum, _scalar,
  strTostring, str, format, ta, color, pineMath, array,
  barstate, timeframe, Strategy,
  line: lineStyle, label: labelStyle,
} = require('./pine-runtime');

function calcConfirmLevel(rt, bTop, bBottom, dir, ratio) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let DIR_UP = rt.state['DIR_UP'];
  let h = _sub(bTop, bBottom);
  return ((dir === DIR_UP) ? _sub(bTop, _mul(h, ratio)) : _add(bBottom, _mul(h, ratio)));
}

function calcFibLevels(rt, bTop, bBottom, dir) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let DIR_UP = rt.state['DIR_UP'];
  let h = _sub(bTop, bBottom);
  let f50 = null;
  let f618 = null;
  let f764 = null;
  if ((dir === DIR_UP)) {
    f50 = _sub(bTop, _mul(h, 0.5));
    f618 = _sub(bTop, _mul(h, 0.618));
    f764 = _sub(bTop, _mul(h, 0.764));
  }
   else {
    f50 = _add(bBottom, _mul(h, 0.5));
    f618 = _add(bBottom, _mul(h, 0.618));
    f764 = _add(bBottom, _mul(h, 0.764));
  }
  return [f50, f618, f764];
}

function calcMidpoint(rt, bTop, bBottom) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  return _add(bBottom, _mul(_sub(bTop, bBottom), 0.5));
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

  if (rt.state['PHASE_NONE'] === undefined) {
    rt.state['PHASE_NONE'] = 0;
  }
  let PHASE_NONE = rt.state['PHASE_NONE'];
  if (rt.state['PHASE_BUILDING'] === undefined) {
    rt.state['PHASE_BUILDING'] = 1;
  }
  let PHASE_BUILDING = rt.state['PHASE_BUILDING'];
  if (rt.state['PHASE_CONFIRMED'] === undefined) {
    rt.state['PHASE_CONFIRMED'] = 2;
  }
  let PHASE_CONFIRMED = rt.state['PHASE_CONFIRMED'];
  if (rt.state['DIR_UP'] === undefined) {
    rt.state['DIR_UP'] = 1;
  }
  let DIR_UP = rt.state['DIR_UP'];
  if (rt.state['DIR_DOWN'] === undefined) {
    rt.state['DIR_DOWN'] = _neg(1);
  }
  let DIR_DOWN = rt.state['DIR_DOWN'];


  rt.state['PHASE_NONE'] = PHASE_NONE;
  rt.state['PHASE_BUILDING'] = PHASE_BUILDING;
  rt.state['PHASE_CONFIRMED'] = PHASE_CONFIRMED;
  rt.state['DIR_UP'] = DIR_UP;
  rt.state['DIR_DOWN'] = DIR_DOWN;
}

const PINE_SETTINGS = {"library":"BoxMath","inputs":[],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS, calcConfirmLevel, calcFibLevels, calcMidpoint };
module.exports.PINE_DECL_KIND = "library";

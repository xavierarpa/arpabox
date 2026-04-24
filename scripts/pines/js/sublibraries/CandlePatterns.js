// Auto-generated from Pine Script v5 by pine2js.
// Do not edit — regenerate from the .pine source.

const {
  PineRuntime, Series,
  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum, _scalar,
  strTostring, str, format, ta, color, pineMath, array,
  barstate, timeframe, Strategy,
  line: lineStyle, label: labelStyle,
} = require('./pine-runtime');

function isRejectionCandle(rt, dir) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let DIR_UP = rt.state['DIR_UP'];
  let body = pineMath.abs(_sub(close, open));
  let range_hl = _sub(high, low);
  if ((range_hl === 0)) {
    return false;
  }
   else {
    let bodyRatio = _div(body, range_hl);
    if ((dir === DIR_UP)) {
      let lowerWick = _sub(pineMath.min(open, close), low);
      return (_cmp(_div(lowerWick, range_hl), 0.5, '>') && _cmp(bodyRatio, 0.4, '<'));
    }
     else {
      let upperWick = _sub(high, pineMath.max(open, close));
      return (_cmp(_div(upperWick, range_hl), 0.5, '>') && _cmp(bodyRatio, 0.4, '<'));
    }
  }
}

function isBullishEngulfing(rt) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let curOpen = _scalar(open);
  let curClose = _scalar(close);
  let prevOpen = rt.seriesGet(open, 1);
  let prevClose = rt.seriesGet(close, 1);
  let prevBearish = _cmp(prevClose, prevOpen, '<');
  let curBullish = _cmp(curClose, curOpen, '>');
  let engulfs = (_cmp(curOpen, pineMath.min(prevOpen, prevClose), '<=') && _cmp(curClose, pineMath.max(prevOpen, prevClose), '>='));
  return ((prevBearish && curBullish) && engulfs);
}

function isBearishEngulfing(rt) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let curOpen = _scalar(open);
  let curClose = _scalar(close);
  let prevOpen = rt.seriesGet(open, 1);
  let prevClose = rt.seriesGet(close, 1);
  let prevBullish = _cmp(prevClose, prevOpen, '>');
  let curBearish = _cmp(curClose, curOpen, '<');
  let engulfs = (_cmp(curOpen, pineMath.max(prevOpen, prevClose), '>=') && _cmp(curClose, pineMath.min(prevOpen, prevClose), '<='));
  return ((prevBullish && curBearish) && engulfs);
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

const PINE_SETTINGS = {"library":"CandlePatterns","inputs":[],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS, isRejectionCandle, isBullishEngulfing, isBearishEngulfing };
module.exports.PINE_DECL_KIND = "library";

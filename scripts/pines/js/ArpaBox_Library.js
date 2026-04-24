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

function classifyHigh(rt, ph, ref) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  return (isNa(ref) ? 'High' : (_cmp(ph, ref, '>') ? 'HH' : 'LH'));
}

function classifyLow(rt, pl, ref) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  return (isNa(ref) ? 'Low' : (_cmp(pl, ref, '>') ? 'HL' : 'LL'));
}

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

const PINE_SETTINGS = {"library":"ArpaBox Library","inputs":[],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS, isSwingLow, isSwingHigh, calcConfirmLevel, calcFibLevels, calcMidpoint, isRejectionCandle, isBullishEngulfing, isBearishEngulfing, classifyHigh, classifyLow, isMaBullish, isMaBearish, inSession, calcPositionSize, canTrade, detectBreakout, findLevelBreak, isContained };
module.exports.PINE_DECL_KIND = "library";

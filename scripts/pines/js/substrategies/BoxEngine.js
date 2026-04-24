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

function updateFibLevels(rt, _top, _bottom, _dir) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let DIR_UP = rt.state['DIR_UP'];
  let _h = _sub(_top, _bottom);
  let _f50 = null;
  let _f618 = null;
  let _f764 = null;
  if ((_dir === DIR_UP)) {
    _f50 = _sub(_top, _mul(_h, 0.5));
    _f618 = _sub(_top, _mul(_h, 0.618));
    _f764 = _sub(_top, _mul(_h, 0.764));
  }
   else {
    _f50 = _add(_bottom, _mul(_h, 0.5));
    _f618 = _add(_bottom, _mul(_h, 0.618));
    _f764 = _add(_bottom, _mul(_h, 0.764));
  }
  return [_f50, _f618, _f764];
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
  if (rt.state['bx_phase'] === undefined) {
    rt.state['bx_phase'] = PHASE_NONE;
  }
  let bx_phase = rt.state['bx_phase'];
  if (rt.state['bx_dir'] === undefined) {
    rt.state['bx_dir'] = 0;
  }
  let bx_dir = rt.state['bx_dir'];
  if (rt.state['bx_top'] === undefined) {
    rt.state['bx_top'] = null;
  }
  let bx_top = rt.state['bx_top'];
  if (rt.state['bx_bottom'] === undefined) {
    rt.state['bx_bottom'] = null;
  }
  let bx_bottom = rt.state['bx_bottom'];
  if (rt.state['bx_anchor'] === undefined) {
    rt.state['bx_anchor'] = null;
  }
  let bx_anchor = rt.state['bx_anchor'];
  if (rt.state['bx_extreme'] === undefined) {
    rt.state['bx_extreme'] = null;
  }
  let bx_extreme = rt.state['bx_extreme'];
  if (rt.state['bx_extremeIdx'] === undefined) {
    rt.state['bx_extremeIdx'] = null;
  }
  let bx_extremeIdx = rt.state['bx_extremeIdx'];
  if (rt.state['bx_confirmLvl'] === undefined) {
    rt.state['bx_confirmLvl'] = null;
  }
  let bx_confirmLvl = rt.state['bx_confirmLvl'];
  if (rt.state['bx_retrace'] === undefined) {
    rt.state['bx_retrace'] = null;
  }
  let bx_retrace = rt.state['bx_retrace'];
  if (rt.state['bx_retraceIdx'] === undefined) {
    rt.state['bx_retraceIdx'] = null;
  }
  let bx_retraceIdx = rt.state['bx_retraceIdx'];
  if (rt.state['bx_startIdx'] === undefined) {
    rt.state['bx_startIdx'] = null;
  }
  let bx_startIdx = rt.state['bx_startIdx'];
  if (rt.state['bx_barsSince'] === undefined) {
    rt.state['bx_barsSince'] = 0;
  }
  let bx_barsSince = rt.state['bx_barsSince'];
  if (rt.state['bx_locked'] === undefined) {
    rt.state['bx_locked'] = false;
  }
  let bx_locked = rt.state['bx_locked'];
  if (rt.state['bxBreak'] === undefined) {
    rt.state['bxBreak'] = 0;
  }
  let bxBreak = rt.state['bxBreak'];

  let GRP_BOX = '▸ Box Engine';
  rt.state['GRP_BOX'] = GRP_BOX;
  let i_bxLookback = rt.inputInt(1, 'Swing Lookback', 1, 20, undefined, undefined, undefined, GRP_BOX);
  rt.state['i_bxLookback'] = i_bxLookback;
  let i_bxConfirmRatio = rt.inputFloat(0.5, 'Confirm Ratio', 0.1, 0.9, 0.05, undefined, undefined, GRP_BOX);
  rt.state['i_bxConfirmRatio'] = i_bxConfirmRatio;
  if (barstate.isconfirmed) {
    bxBreak = 0;
    if ((bx_phase === PHASE_NONE)) {
      let bxFoundLow = isSwingLow(rt, i_bxLookback);
      let bxFoundHigh = isSwingHigh(rt, i_bxLookback);
      if ((bxFoundLow && (!bxFoundHigh))) {
        let aP = rt.seriesGet(low, i_bxLookback);
        let aI = rt.seriesGet(time, i_bxLookback);
        bx_phase = PHASE_BUILDING;
        bx_dir = DIR_UP;
        bx_anchor = aP;
        bx_startIdx = aI;
        bx_barsSince = 0;
        bx_locked = false;
        bx_retrace = null;
        bx_retraceIdx = null;
        bx_bottom = aP;
        bx_top = aP;
        bx_extreme = aP;
        bx_extremeIdx = aI;
        bx_confirmLvl = calcConfirmLevel(rt, aP, aP, DIR_UP, i_bxConfirmRatio);
      }
       else if ((bxFoundHigh && (!bxFoundLow))) {
        let aP = rt.seriesGet(high, i_bxLookback);
        let aI = rt.seriesGet(time, i_bxLookback);
        bx_phase = PHASE_BUILDING;
        bx_dir = DIR_DOWN;
        bx_anchor = aP;
        bx_startIdx = aI;
        bx_barsSince = 0;
        bx_locked = false;
        bx_retrace = null;
        bx_retraceIdx = null;
        bx_top = aP;
        bx_bottom = aP;
        bx_extreme = aP;
        bx_extremeIdx = aI;
        bx_confirmLvl = calcConfirmLevel(rt, aP, aP, DIR_DOWN, i_bxConfirmRatio);
      }
    }
     else if ((bx_phase === PHASE_BUILDING)) {
      let bxNewExt = false;
      if ((bx_dir === DIR_UP)) {
        if (_cmp(high, bx_top, '>')) {
          bx_top = _scalar(high);
          bx_extreme = _scalar(high);
          bx_extremeIdx = _scalar(time);
          bxNewExt = true;
        }
      }
       else {
        if (_cmp(low, bx_bottom, '<')) {
          bx_bottom = _scalar(low);
          bx_extreme = _scalar(low);
          bx_extremeIdx = _scalar(time);
          bxNewExt = true;
        }
      }
      if (bxNewExt) {
        bx_barsSince = 0;
        bx_locked = false;
      }
       else {
        bx_barsSince += 1;
      }
      if (((!bx_locked) && _cmp(bx_barsSince, i_bxLookback, '>='))) {
        bx_locked = true;
      }
      if (bx_locked) {
        bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, bx_dir, i_bxConfirmRatio);
        let bxConf = false;
        if ((bx_dir === DIR_UP)) {
          bxConf = _cmp(low, bx_confirmLvl, '<=');
        }
         else {
          bxConf = _cmp(high, bx_confirmLvl, '>=');
        }
        if (bxConf) {
          bx_phase = PHASE_CONFIRMED;
          if ((bx_dir === DIR_UP)) {
            bx_retrace = _scalar(low);
            bx_retraceIdx = _scalar(time);
          }
           else {
            bx_retrace = _scalar(high);
            bx_retraceIdx = _scalar(time);
          }
        }
      }
    }
     else if ((bx_phase === PHASE_CONFIRMED)) {
      if ((bx_dir === DIR_UP)) {
        if ((isNa(bx_retrace) || _cmp(low, bx_retrace, '<'))) {
          bx_retrace = _scalar(low);
          bx_retraceIdx = _scalar(time);
        }
      }
       else {
        if ((isNa(bx_retrace) || _cmp(high, bx_retrace, '>'))) {
          bx_retrace = _scalar(high);
          bx_retraceIdx = _scalar(time);
        }
      }
      if ((bx_dir === DIR_UP)) {
        if (_cmp(close, bx_top, '>')) {
          bxBreak = 1;
        }
         else if (_cmp(close, bx_bottom, '<')) {
          bxBreak = _neg(1);
        }
      }
       else {
        if (_cmp(close, bx_bottom, '<')) {
          bxBreak = 1;
        }
         else if (_cmp(close, bx_top, '>')) {
          bxBreak = _neg(1);
        }
      }
      if ((bxBreak !== 0)) {
        if ((bxBreak === 1)) {
          if ((bx_dir === DIR_UP)) {
            let rP = nz(bx_retrace, bx_bottom);
            let rI = nz(bx_retraceIdx, time);
            bx_phase = PHASE_BUILDING;
            bx_dir = DIR_UP;
            bx_anchor = rP;
            bx_startIdx = rI;
            bx_barsSince = 0;
            bx_locked = false;
            bx_retrace = null;
            bx_retraceIdx = null;
            bx_bottom = rP;
            bx_top = _scalar(high);
            bx_extreme = _scalar(high);
            bx_extremeIdx = _scalar(time);
          }
           else {
            let rP = nz(bx_retrace, bx_top);
            let rI = nz(bx_retraceIdx, time);
            bx_phase = PHASE_BUILDING;
            bx_dir = DIR_DOWN;
            bx_anchor = rP;
            bx_startIdx = rI;
            bx_barsSince = 0;
            bx_locked = false;
            bx_retrace = null;
            bx_retraceIdx = null;
            bx_top = rP;
            bx_bottom = _scalar(low);
            bx_extreme = _scalar(low);
            bx_extremeIdx = _scalar(time);
          }
        }
         else {
          if ((bx_dir === DIR_UP)) {
            let eI = nz(bx_extremeIdx, time);
            bx_phase = PHASE_BUILDING;
            bx_dir = DIR_DOWN;
            bx_anchor = bx_top;
            bx_startIdx = eI;
            bx_barsSince = 0;
            bx_locked = false;
            bx_retrace = null;
            bx_retraceIdx = null;
            bx_top = bx_top;
            bx_bottom = _scalar(low);
            bx_extreme = _scalar(low);
            bx_extremeIdx = _scalar(time);
          }
           else {
            let eI = nz(bx_extremeIdx, time);
            bx_phase = PHASE_BUILDING;
            bx_dir = DIR_UP;
            bx_anchor = bx_bottom;
            bx_startIdx = eI;
            bx_barsSince = 0;
            bx_locked = false;
            bx_retrace = null;
            bx_retraceIdx = null;
            bx_bottom = bx_bottom;
            bx_top = _scalar(high);
            bx_extreme = _scalar(high);
            bx_extremeIdx = _scalar(time);
          }
        }
        bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, bx_dir, i_bxConfirmRatio);
      }
    }
  }

  rt.state['PHASE_NONE'] = PHASE_NONE;
  rt.state['PHASE_BUILDING'] = PHASE_BUILDING;
  rt.state['PHASE_CONFIRMED'] = PHASE_CONFIRMED;
  rt.state['DIR_UP'] = DIR_UP;
  rt.state['DIR_DOWN'] = DIR_DOWN;
  rt.state['bx_phase'] = bx_phase;
  rt.state['bx_dir'] = bx_dir;
  rt.state['bx_top'] = bx_top;
  rt.state['bx_bottom'] = bx_bottom;
  rt.state['bx_anchor'] = bx_anchor;
  rt.state['bx_extreme'] = bx_extreme;
  rt.state['bx_extremeIdx'] = bx_extremeIdx;
  rt.state['bx_confirmLvl'] = bx_confirmLvl;
  rt.state['bx_retrace'] = bx_retrace;
  rt.state['bx_retraceIdx'] = bx_retraceIdx;
  rt.state['bx_startIdx'] = bx_startIdx;
  rt.state['bx_barsSince'] = bx_barsSince;
  rt.state['bx_locked'] = bx_locked;
  rt.state['bxBreak'] = bxBreak;
}

const PINE_SETTINGS = {"strategy":"Box Engine","inputs":[{"key":"▸ Box Engine::Swing Lookback","title":"Swing Lookback","group":"▸ Box Engine","type":"int","defval":1,"value":1,"minval":"1","maxval":"20"},{"key":"▸ Box Engine::Confirm Ratio","title":"Confirm Ratio","group":"▸ Box Engine","type":"float","defval":0.5,"value":0.5,"minval":"0.10","maxval":"0.90","step":"0.05"}],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS };
module.exports.PINE_DECL_KIND = "strategy";

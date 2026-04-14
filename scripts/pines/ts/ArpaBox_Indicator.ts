// Auto-generated from Pine Script v5 by pine2ts.
// Do not edit — regenerate from the .pine source.

import {
  PineRuntime, Series, PineFloat, PineColor, PineSettings,
  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp,
  strTostring, ta, color, pineMath, array, barstate,
} from './pine-runtime';

function isSwingLow(rt: PineRuntime, lb: number | null): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  let result = false;
  if (_cmp(bar_index, _mul(lb, 2), '>=')) {
    let pivotLow = rt.seriesGet(low, lb);
    let isLowest = true;
    const _start = 0, _end = _mul(lb, 2);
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

function isSwingHigh(rt: PineRuntime, lb: number | null): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  let result = false;
  if (_cmp(bar_index, _mul(lb, 2), '>=')) {
    let pivotHigh = rt.seriesGet(high, lb);
    let isHighest = true;
    const _start = 0, _end = _mul(lb, 2);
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

function calcConfirmLevel(rt: PineRuntime, bTop: number | null, bBottom: number | null, dir: number | null, ratio: number | null): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  let DIR_UP = rt.state['DIR_UP'] as any;
  let h = _sub(bTop, bBottom);
  return ((dir === DIR_UP) ? _sub(bTop, _mul(h, ratio)) : _add(bBottom, _mul(h, ratio)));
}

function pv_f_addBox(rt: PineRuntime, _leftT: number | null, pv__top: number | null, pv__bot: number | null, _brd: string | null, _bg: string | null): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  let pb_bots = rt.state['pb_bots'] as any;
  let pb_boxes = rt.state['pb_boxes'] as any;
  let pb_tops = rt.state['pb_tops'] as any;
  let pv__bx = rt.boxNew(_leftT, pv__top, time, pv__bot, /*border_color*/ _brd, /*bgcolor*/ _bg, /*border_width*/ 1, /*border_style*/ rt.lineStyleSolid, /*xloc*/ rt.xloc.bar_time);
  array.push(pb_boxes, pv__bx);
  array.push(pb_tops, pv__top);
  return array.push(pb_bots, pv__bot);
}

function f_findBreak(rt: PineRuntime, _level: number | null, _isSupp: boolean): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  let pv_i_lookback = rt.state['pv_i_lookback'] as any;
  let _breakK = _neg(1);
  if (_cmp(pv_i_lookback, 1, '>')) {
    const _start = _sub(pv_i_lookback, 1), _end = 0;
    for (let k = _start; _start <= _end ? k <= _end : k >= _end; k += _start <= _end ? 1 : -1) {
      let _broken = (_isSupp ? _cmp(rt.seriesGet(low, k), _level, '<') : _cmp(rt.seriesGet(high, k), _level, '>'));
      if (_broken) {
        _breakK = k;
        break;
      }
    }
  }
  return _breakK;
}

function f_addAB(rt: PineRuntime, _level: number | null, _isSupp: boolean): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  let COL_AB_ACTIVE = rt.state['COL_AB_ACTIVE'] as any;
  let COL_AB_BROKEN = rt.state['COL_AB_BROKEN'] as any;
  let ab_levels = rt.state['ab_levels'] as any;
  let ab_lines = rt.state['ab_lines'] as any;
  let ab_supp = rt.state['ab_supp'] as any;
  let pv_i_lookback = rt.state['pv_i_lookback'] as any;
  let _ln = rt.lineNew(rt.seriesGet(time, pv_i_lookback), _level, time, _level, /*color*/ COL_AB_ACTIVE, /*style*/ rt.lineStyleSolid, /*width*/ 1, /*xloc*/ rt.xloc.bar_time);
  let _breakK = f_findBreak(rt, _level, _isSupp);
  if (_cmp(_breakK, 0, '>=')) {
    rt.lineSetX2(_ln, rt.seriesGet(time, _breakK));
    return rt.lineSetColor(_ln, COL_AB_BROKEN);
  }
   else {
    array.push(ab_lines, _ln);
    array.push(ab_levels, _level);
    return array.push(ab_supp, _isSupp);
  }
}

function pv_f_drawLink(rt: PineRuntime, _x1: number | null, _y1: number | null, _x2: number | null, _y2: number | null, pv__col: string | null): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  return rt.lineNew(_x1, _y1, _x2, _y2, /*color*/ pv__col, /*width*/ 2);
}

function f_clsHigh(rt: PineRuntime, _ph: number | null, _ref: number | null): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  return (isNa(_ref) ? 'High' : (_cmp(_ph, _ref, '>') ? 'HH' : 'LH'));
}

function f_clsLow(rt: PineRuntime, _pl: number | null, _ref: number | null): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  return (isNa(_ref) ? 'Low' : (_cmp(_pl, _ref, '>') ? 'HL' : 'LL'));
}

function f_colForCls(rt: PineRuntime, st__cls: string | null): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  let COL_HH = rt.state['COL_HH'] as any;
  let COL_HL = rt.state['COL_HL'] as any;
  let COL_INIT = rt.state['COL_INIT'] as any;
  let COL_LH = rt.state['COL_LH'] as any;
  let COL_LL = rt.state['COL_LL'] as any;
  const _sw = st__cls;
  if (_sw === 'HH') {
    return COL_HH;
  } else if (_sw === 'HL') {
    return COL_HL;
  } else if (_sw === 'LH') {
    return COL_LH;
  } else if (_sw === 'LL') {
    return COL_LL;
  } else {
    return COL_INIT;
  }
}

function f_idxCls(rt: PineRuntime, st__cls: string | null): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  const _sw = st__cls;
  if (_sw === 'HH') {
    return 0;
  } else if (_sw === 'HL') {
    return 1;
  } else if (_sw === 'LH') {
    return 2;
  } else if (_sw === 'LL') {
    return 3;
  } else {
    return 0;
  }
}

function f_incCls(rt: PineRuntime, st__cls: string | null): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  let ids = rt.state['ids'] as any;
  let _i = f_idxCls(rt, st__cls);
  let _v = _add(array.get(ids, _i), 1);
  array.set(ids, _i, _v);
  return _v;
}

function f_decCls(rt: PineRuntime, st__cls: string | null): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  let ids = rt.state['ids'] as any;
  let _i = f_idxCls(rt, st__cls);
  return array.set(ids, _i, _sub(array.get(ids, _i), 1));
}

function st_f_drawLink(rt: PineRuntime, _fromT: number | null, _fromV: number | null, _toT: number | null, _toV: number | null, st__cls: string | null): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  let i_showLK = rt.state['i_showLK'] as any;
  let _ln = null;
  if ((i_showLK && (!isNa(_fromT)))) {
    _ln = rt.lineNew(_fromT, _fromV, _toT, _toV, /*color*/ f_colForCls(rt, st__cls), /*width*/ 2, /*xloc*/ rt.xloc.bar_time);
  }
  return _ln;
}

function f_labelH(rt: PineRuntime, _bi: number | null, _price: number | null, st__cls: string | null, st__id: number | null): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  let i_showLabels = rt.state['i_showLabels'] as any;
  let _lbl = null;
  if (i_showLabels) {
    let _txt = (_cmp(st__id, 0, '>') ? _add(_add(st__cls, '\\n'), strTostring(st__id)) : st__cls);
    _lbl = rt.labelNew(_bi, _price, _txt, /*color*/ color.new(f_colForCls(rt, st__cls), 60), /*textcolor*/ color.white, /*size*/ rt.size.small, /*style*/ rt.labelStyleLabelDown);
  }
  return _lbl;
}

function f_labelL(rt: PineRuntime, _bi: number | null, _price: number | null, st__cls: string | null, st__id: number | null): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  let i_showLabels = rt.state['i_showLabels'] as any;
  let _lbl = null;
  if (i_showLabels) {
    let _txt = (_cmp(st__id, 0, '>') ? _add(_add(st__cls, '\\n'), strTostring(st__id)) : st__cls);
    _lbl = rt.labelNew(_bi, _price, _txt, /*color*/ color.new(f_colForCls(rt, st__cls), 60), /*textcolor*/ color.white, /*size*/ rt.size.small, /*style*/ rt.labelStyleLabelUp);
  }
  return _lbl;
}

function st_f_addBox(rt: PineRuntime, _leftT: number | null, st__top: number | null, st__bot: number | null, _brd: string | null, _bg: string | null): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  let sb_bots = rt.state['sb_bots'] as any;
  let sb_boxes = rt.state['sb_boxes'] as any;
  let sb_tops = rt.state['sb_tops'] as any;
  let st__bx = rt.boxNew(_leftT, st__top, time, st__bot, /*border_color*/ _brd, /*bgcolor*/ _bg, /*border_width*/ 1, /*border_style*/ rt.lineStyleSolid, /*xloc*/ rt.xloc.bar_time);
  let _k = _sub(array.size(sb_boxes), 1);
  while (_cmp(_k, 0, '>=')) {
    if ((_cmp(array.get(sb_tops, _k), st__top, '<=') && _cmp(array.get(sb_bots, _k), st__bot, '>='))) {
      rt.boxDelete(array.get(sb_boxes, _k));
      array.remove(sb_boxes, _k);
      array.remove(sb_tops, _k);
      array.remove(sb_bots, _k);
    }
    _k -= 1;
  }
  array.push(sb_boxes, st__bx);
  array.push(sb_tops, st__top);
  return array.push(sb_bots, st__bot);
}

function f_isContained(rt: PineRuntime, st__top: number | null, st__bot: number | null): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex;
  let sb_bots = rt.state['sb_bots'] as any;
  let sb_tops = rt.state['sb_tops'] as any;
  let _hit = false;
  if (_cmp(array.size(sb_tops), 0, '>')) {
    const _start = 0, _end = _sub(array.size(sb_tops), 1);
    for (let _k = _start; _start <= _end ? _k <= _end : _k >= _end; _k += _start <= _end ? 1 : -1) {
      if ((_cmp(array.get(sb_tops, _k), st__top, '>=') && _cmp(array.get(sb_bots, _k), st__bot, '<='))) {
        _hit = true;
        break;
      }
    }
  }
  return _hit;
}

export function pineMain(rt: PineRuntime): void {
  const open = rt.open;
  const high = rt.high;
  const low = rt.low;
  const close = rt.close;
  const volume = rt.volume;
  const time = rt.time;
  const barIndex = rt.barIndex;
  const lastBarIndex = rt.lastBarIndex;

  if (rt.state['BX_CONFIRM_LINE_STYLE'] === undefined) {
    rt.state['BX_CONFIRM_LINE_STYLE'] = rt.lineStyleSolid;
  }
  let BX_CONFIRM_LINE_STYLE = rt.state['BX_CONFIRM_LINE_STYLE'] as any;
  if (rt.state['PHASE_NONE'] === undefined) {
    rt.state['PHASE_NONE'] = 0;
  }
  let PHASE_NONE = rt.state['PHASE_NONE'] as any;
  if (rt.state['PHASE_BUILDING'] === undefined) {
    rt.state['PHASE_BUILDING'] = 1;
  }
  let PHASE_BUILDING = rt.state['PHASE_BUILDING'] as any;
  if (rt.state['PHASE_CONFIRMED'] === undefined) {
    rt.state['PHASE_CONFIRMED'] = 2;
  }
  let PHASE_CONFIRMED = rt.state['PHASE_CONFIRMED'] as any;
  if (rt.state['DIR_UP'] === undefined) {
    rt.state['DIR_UP'] = 1;
  }
  let DIR_UP = rt.state['DIR_UP'] as any;
  if (rt.state['DIR_DOWN'] === undefined) {
    rt.state['DIR_DOWN'] = _neg(1);
  }
  let DIR_DOWN = rt.state['DIR_DOWN'] as any;
  if (rt.state['bx_phase'] === undefined) {
    rt.state['bx_phase'] = PHASE_NONE;
  }
  let bx_phase = rt.state['bx_phase'] as any;
  if (rt.state['bx_dir'] === undefined) {
    rt.state['bx_dir'] = 0;
  }
  let bx_dir = rt.state['bx_dir'] as any;
  if (rt.state['bx_top'] === undefined) {
    rt.state['bx_top'] = null;
  }
  let bx_top = rt.state['bx_top'] as any;
  if (rt.state['bx_bottom'] === undefined) {
    rt.state['bx_bottom'] = null;
  }
  let bx_bottom = rt.state['bx_bottom'] as any;
  if (rt.state['bx_anchor'] === undefined) {
    rt.state['bx_anchor'] = null;
  }
  let bx_anchor = rt.state['bx_anchor'] as any;
  if (rt.state['bx_extreme'] === undefined) {
    rt.state['bx_extreme'] = null;
  }
  let bx_extreme = rt.state['bx_extreme'] as any;
  if (rt.state['bx_extremeIdx'] === undefined) {
    rt.state['bx_extremeIdx'] = null;
  }
  let bx_extremeIdx = rt.state['bx_extremeIdx'] as any;
  if (rt.state['bx_confirmLvl'] === undefined) {
    rt.state['bx_confirmLvl'] = null;
  }
  let bx_confirmLvl = rt.state['bx_confirmLvl'] as any;
  if (rt.state['bx_retrace'] === undefined) {
    rt.state['bx_retrace'] = null;
  }
  let bx_retrace = rt.state['bx_retrace'] as any;
  if (rt.state['bx_retraceIdx'] === undefined) {
    rt.state['bx_retraceIdx'] = null;
  }
  let bx_retraceIdx = rt.state['bx_retraceIdx'] as any;
  if (rt.state['bx_startIdx'] === undefined) {
    rt.state['bx_startIdx'] = null;
  }
  let bx_startIdx = rt.state['bx_startIdx'] as any;
  if (rt.state['bx_barsSince'] === undefined) {
    rt.state['bx_barsSince'] = 0;
  }
  let bx_barsSince = rt.state['bx_barsSince'] as any;
  if (rt.state['bx_locked'] === undefined) {
    rt.state['bx_locked'] = false;
  }
  let bx_locked = rt.state['bx_locked'] as any;
  if (rt.state['bx_boxDraw'] === undefined) {
    rt.state['bx_boxDraw'] = null;
  }
  let bx_boxDraw = rt.state['bx_boxDraw'] as any;
  if (rt.state['bx_midLine'] === undefined) {
    rt.state['bx_midLine'] = null;
  }
  let bx_midLine = rt.state['bx_midLine'] as any;
  if (rt.state['bx_confirmVL'] === undefined) {
    rt.state['bx_confirmVL'] = null;
  }
  let bx_confirmVL = rt.state['bx_confirmVL'] as any;
  if (rt.state['bx_entryRetraced'] === undefined) {
    rt.state['bx_entryRetraced'] = false;
  }
  let bx_entryRetraced = rt.state['bx_entryRetraced'] as any;
  if (rt.state['ab_lines'] === undefined) {
    rt.state['ab_lines'] = array.new_line();
  }
  let ab_lines = rt.state['ab_lines'] as any;
  if (rt.state['ab_levels'] === undefined) {
    rt.state['ab_levels'] = array.new_float();
  }
  let ab_levels = rt.state['ab_levels'] as any;
  if (rt.state['ab_supp'] === undefined) {
    rt.state['ab_supp'] = array.new_bool();
  }
  let ab_supp = rt.state['ab_supp'] as any;
  if (rt.state['id_h'] === undefined) {
    rt.state['id_h'] = 0;
  }
  let id_h = rt.state['id_h'] as any;
  if (rt.state['id_l'] === undefined) {
    rt.state['id_l'] = 0;
  }
  let id_l = rt.state['id_l'] as any;
  if (rt.state['lastH'] === undefined) {
    rt.state['lastH'] = null;
  }
  let lastH = rt.state['lastH'] as any;
  if (rt.state['lastHB'] === undefined) {
    rt.state['lastHB'] = null;
  }
  let lastHB = rt.state['lastHB'] as any;
  if (rt.state['lastHT'] === undefined) {
    rt.state['lastHT'] = null;
  }
  let lastHT = rt.state['lastHT'] as any;
  if (rt.state['lastL'] === undefined) {
    rt.state['lastL'] = null;
  }
  let lastL = rt.state['lastL'] as any;
  if (rt.state['lastLB'] === undefined) {
    rt.state['lastLB'] = null;
  }
  let lastLB = rt.state['lastLB'] as any;
  if (rt.state['lastLT'] === undefined) {
    rt.state['lastLT'] = null;
  }
  let lastLT = rt.state['lastLT'] as any;
  if (rt.state['anchorH'] === undefined) {
    rt.state['anchorH'] = null;
  }
  let anchorH = rt.state['anchorH'] as any;
  if (rt.state['anchorHB'] === undefined) {
    rt.state['anchorHB'] = null;
  }
  let anchorHB = rt.state['anchorHB'] as any;
  if (rt.state['anchorHT'] === undefined) {
    rt.state['anchorHT'] = null;
  }
  let anchorHT = rt.state['anchorHT'] as any;
  if (rt.state['anchorL'] === undefined) {
    rt.state['anchorL'] = null;
  }
  let anchorL = rt.state['anchorL'] as any;
  if (rt.state['anchorLB'] === undefined) {
    rt.state['anchorLB'] = null;
  }
  let anchorLB = rt.state['anchorLB'] as any;
  if (rt.state['anchorLT'] === undefined) {
    rt.state['anchorLT'] = null;
  }
  let anchorLT = rt.state['anchorLT'] as any;
  if (rt.state['deepestL'] === undefined) {
    rt.state['deepestL'] = null;
  }
  let deepestL = rt.state['deepestL'] as any;
  if (rt.state['highestH'] === undefined) {
    rt.state['highestH'] = null;
  }
  let highestH = rt.state['highestH'] as any;
  if (rt.state['pb_boxes'] === undefined) {
    rt.state['pb_boxes'] = array.new_box();
  }
  let pb_boxes = rt.state['pb_boxes'] as any;
  if (rt.state['pb_tops'] === undefined) {
    rt.state['pb_tops'] = array.new_float();
  }
  let pb_tops = rt.state['pb_tops'] as any;
  if (rt.state['pb_bots'] === undefined) {
    rt.state['pb_bots'] = array.new_float();
  }
  let pb_bots = rt.state['pb_bots'] as any;
  if (rt.state['st_dir'] === undefined) {
    rt.state['st_dir'] = 0;
  }
  let st_dir = rt.state['st_dir'] as any;
  if (rt.state['st_swH'] === undefined) {
    rt.state['st_swH'] = null;
  }
  let st_swH = rt.state['st_swH'] as any;
  if (rt.state['st_swHt'] === undefined) {
    rt.state['st_swHt'] = null;
  }
  let st_swHt = rt.state['st_swHt'] as any;
  if (rt.state['st_swHbi'] === undefined) {
    rt.state['st_swHbi'] = null;
  }
  let st_swHbi = rt.state['st_swHbi'] as any;
  if (rt.state['st_swL'] === undefined) {
    rt.state['st_swL'] = null;
  }
  let st_swL = rt.state['st_swL'] as any;
  if (rt.state['st_swLt'] === undefined) {
    rt.state['st_swLt'] = null;
  }
  let st_swLt = rt.state['st_swLt'] as any;
  if (rt.state['st_swLbi'] === undefined) {
    rt.state['st_swLbi'] = null;
  }
  let st_swLbi = rt.state['st_swLbi'] as any;
  if (rt.state['st_swHprev'] === undefined) {
    rt.state['st_swHprev'] = null;
  }
  let st_swHprev = rt.state['st_swHprev'] as any;
  if (rt.state['st_swLprev'] === undefined) {
    rt.state['st_swLprev'] = null;
  }
  let st_swLprev = rt.state['st_swLprev'] as any;
  if (rt.state['st_pLbl'] === undefined) {
    rt.state['st_pLbl'] = null;
  }
  let st_pLbl = rt.state['st_pLbl'] as any;
  if (rt.state['st_pLK'] === undefined) {
    rt.state['st_pLK'] = null;
  }
  let st_pLK = rt.state['st_pLK'] as any;
  if (rt.state['st_pCls'] === undefined) {
    rt.state['st_pCls'] = null;
  }
  let st_pCls = rt.state['st_pCls'] as any;
  if (rt.state['ids'] === undefined) {
    rt.state['ids'] = array.from(0, 0, 0, 0);
  }
  let ids = rt.state['ids'] as any;
  if (rt.state['st_clsH'] === undefined) {
    rt.state['st_clsH'] = null;
  }
  let st_clsH = rt.state['st_clsH'] as any;
  if (rt.state['st_clsL'] === undefined) {
    rt.state['st_clsL'] = null;
  }
  let st_clsL = rt.state['st_clsL'] as any;
  if (rt.state['st_deepL'] === undefined) {
    rt.state['st_deepL'] = null;
  }
  let st_deepL = rt.state['st_deepL'] as any;
  if (rt.state['st_deepLt'] === undefined) {
    rt.state['st_deepLt'] = null;
  }
  let st_deepLt = rt.state['st_deepLt'] as any;
  if (rt.state['st_deepH'] === undefined) {
    rt.state['st_deepH'] = null;
  }
  let st_deepH = rt.state['st_deepH'] as any;
  if (rt.state['st_deepHt'] === undefined) {
    rt.state['st_deepHt'] = null;
  }
  let st_deepHt = rt.state['st_deepHt'] as any;
  if (rt.state['sb_boxes'] === undefined) {
    rt.state['sb_boxes'] = array.new_box();
  }
  let sb_boxes = rt.state['sb_boxes'] as any;
  if (rt.state['sb_tops'] === undefined) {
    rt.state['sb_tops'] = array.new_float();
  }
  let sb_tops = rt.state['sb_tops'] as any;
  if (rt.state['sb_bots'] === undefined) {
    rt.state['sb_bots'] = array.new_float();
  }
  let sb_bots = rt.state['sb_bots'] as any;
  if (rt.state['st_pBoxTop'] === undefined) {
    rt.state['st_pBoxTop'] = null;
  }
  let st_pBoxTop = rt.state['st_pBoxTop'] as any;
  if (rt.state['st_pBoxBot'] === undefined) {
    rt.state['st_pBoxBot'] = null;
  }
  let st_pBoxBot = rt.state['st_pBoxBot'] as any;
  if (rt.state['st_pBox'] === undefined) {
    rt.state['st_pBox'] = null;
  }
  let st_pBox = rt.state['st_pBox'] as any;

  let BX_GRP_BOX = '▸ Box Engine';
  rt.state['BX_GRP_BOX'] = BX_GRP_BOX;
  let i_bxEnabled = rt.inputBool(true, 'Enable', /*group*/ BX_GRP_BOX, /*tooltip*/ _add(_add(_add(_add(_add(_add(_add('Consolidation box engine.\\n\\n', 'Lifecycle:\\n'), '1. BUILDING (purple): A swing was detected and the box is forming. '), 'The extreme can still expand with new candles.\\n\\n'), '2. CONFIRMED (blue): Price retraced enough (Confirm Ratio). '), 'Valid consolidation zone, awaiting breakout.\\n\\n'), '3. BROKEN (gray): A wick exceeded the box edge. '), 'It freezes and a new box starts from the retrace or the extreme.'));
  rt.state['i_bxEnabled'] = i_bxEnabled;
  let i_bxBarLimit = rt.inputInt(100, 'Bar Limit', /*group*/ BX_GRP_BOX, /*minval*/ 0, /*maxval*/ 100000, /*tooltip*/ _add(_add('Only process the last N bars. Earlier bars are ignored entirely. ', '0 = no limit (process all bars). '), 'Values > 0 = less clutter and faster computation.'));
  rt.state['i_bxBarLimit'] = i_bxBarLimit;
  let i_bxLookback = rt.inputInt(1, 'Swing Lookback', /*group*/ BX_GRP_BOX, /*minval*/ 1, /*maxval*/ 100, /*tooltip*/ 'Candles on each side for swing high/low detection. 1 = most sensitive');
  rt.state['i_bxLookback'] = i_bxLookback;
  let i_bxConfirmRatio = rt.inputFloat(0.5, 'Confirm Ratio', /*group*/ BX_GRP_BOX, /*minval*/ 0, /*maxval*/ 1, /*step*/ 0.05, /*tooltip*/ 'Proportion of the range that price must retrace to confirm (0.50 = 50%)');
  rt.state['i_bxConfirmRatio'] = i_bxConfirmRatio;
  let BX_BUILD_COLOR = rt.inputColor(color.new('#000000', 50), 'Building', /*group*/ BX_GRP_BOX, /*tooltip*/ 'Box under construction: a swing anchor was detected and the extreme can still expand with each new candle');
  rt.state['BX_BUILD_COLOR'] = BX_BUILD_COLOR;
  let BX_CONFIRM_COLOR = rt.inputColor(color.new('#ffffff', 50), 'Confirmed', /*group*/ BX_GRP_BOX, /*tooltip*/ 'Confirmed box: price retraced at least the Confirm Ratio of the range. Valid consolidation zone, awaiting breakout');
  rt.state['BX_CONFIRM_COLOR'] = BX_CONFIRM_COLOR;
  let BX_BROKEN_COLOR = rt.inputColor(color.new('#ffffff', 90), 'Broken', /*group*/ BX_GRP_BOX, /*tooltip*/ 'Broken box: a wick exceeded the top (break up) or pierced the bottom (break down). The box freezes');
  rt.state['BX_BROKEN_COLOR'] = BX_BROKEN_COLOR;
  let BX_CONFIRM_LINE_COLOR = rt.inputColor(color.new('#ffffff', 0), 'Confirm Lines', /*group*/ BX_GRP_BOX, /*tooltip*/ 'Color for both the confirm ratio line and the vertical confirmation line');
  rt.state['BX_CONFIRM_LINE_COLOR'] = BX_CONFIRM_LINE_COLOR;
  let i_bxShowEntries = rt.inputBool(true, 'Show Entry Signals', /*group*/ BX_GRP_BOX, /*tooltip*/ _add(_add(_add('Square icons at potential entries after confirmation.\\n', 'Appears when price retraces to the confirm level and then '), 'breaks back in the trend direction (high > prev high for DIR_UP, '), 'low < prev low for DIR_DOWN).'));
  rt.state['i_bxShowEntries'] = i_bxShowEntries;
  let BX_ENTRY_COLOR = rt.inputColor(color.new(color.lime, 0), 'Entry Signal', /*group*/ BX_GRP_BOX, /*tooltip*/ 'Color for entry signal icons');
  rt.state['BX_ENTRY_COLOR'] = BX_ENTRY_COLOR;
  let MV_GRP_BOX = '▸ Moving Average';
  rt.state['MV_GRP_BOX'] = MV_GRP_BOX;
  let maEnabled = rt.inputBool(true, 'Enable MA', /*group*/ MV_GRP_BOX, /*tooltip*/ 'Toggle the Moving Average overlay on/off');
  rt.state['maEnabled'] = maEnabled;
  let maLength = rt.inputInt(500, 'MA Length', /*minval*/ 1, /*group*/ MV_GRP_BOX, /*tooltip*/ 'Number of bars used to calculate the SMA. Default 500 for macro trend filtering');
  rt.state['maLength'] = maLength;
  let ma = (maEnabled ? ta.sma(close, maLength) : null);
  rt.state['ma'] = ma;
  rt.plot(ma, 'MA', /*color*/ color.new('#ffffff', 0), /*linewidth*/ 4);
  let PV_GRP = '▸ Pivot Engine';
  rt.state['PV_GRP'] = PV_GRP;
  let pv_i_lookback = rt.inputInt(1, 'Swing Lookback', /*group*/ PV_GRP, /*minval*/ 1, /*tooltip*/ 'Bars on each side to confirm pivot');
  rt.state['pv_i_lookback'] = pv_i_lookback;
  let i_showRaw = rt.inputBool(false, 'Show Raw Pivots', /*group*/ PV_GRP, /*tooltip*/ '▲▼ triangles at each detected swing');
  rt.state['i_showRaw'] = i_showRaw;
  let COL_RAW = rt.inputColor(color.new(color.yellow, 20), 'Raw Pivots', /*group*/ PV_GRP);
  rt.state['COL_RAW'] = COL_RAW;
  let i_showIDs = rt.inputBool(false, 'Show Pivot IDs', /*group*/ PV_GRP, /*tooltip*/ 'Sequential labels H1,H2… / L1,L2…');
  rt.state['i_showIDs'] = i_showIDs;
  let i_showAB = rt.inputBool(false, 'Show AB Lines', /*group*/ PV_GRP, /*tooltip*/ 'Horizontal lines from each pivot until price breaks them');
  rt.state['i_showAB'] = i_showAB;
  let COL_AB_ACTIVE = rt.inputColor(color.new(color.yellow, 50), 'Active', /*group*/ PV_GRP);
  rt.state['COL_AB_ACTIVE'] = COL_AB_ACTIVE;
  let COL_AB_BROKEN = rt.inputColor(color.new('#ffffff', 80), 'Broken', /*group*/ PV_GRP);
  rt.state['COL_AB_BROKEN'] = COL_AB_BROKEN;
  let i_showLinks = rt.inputBool(false, 'Show Links', /*group*/ PV_GRP, /*tooltip*/ 'Diagonal lines between opposite pivots');
  rt.state['i_showLinks'] = i_showLinks;
  let COL_LINK = rt.inputColor(color.new('#ffa600', 20), 'Normal (orange)', /*group*/ PV_GRP);
  rt.state['COL_LINK'] = COL_LINK;
  let COL_LINK_INV_H = rt.inputColor(color.new(color.green, 20), 'Inverted H<L (green)', /*group*/ PV_GRP);
  rt.state['COL_LINK_INV_H'] = COL_LINK_INV_H;
  let COL_LINK_INV_L = rt.inputColor(color.new(color.red, 20), 'Inverted L>H (red)', /*group*/ PV_GRP);
  rt.state['COL_LINK_INV_L'] = COL_LINK_INV_L;
  let COL_LINK_WHITE = rt.inputColor(color.new(color.blue, 20), 'Anchor (blue)', /*group*/ PV_GRP);
  rt.state['COL_LINK_WHITE'] = COL_LINK_WHITE;
  let COL_LINK_GRAY = rt.inputColor(color.new(color.gray, 20), 'No record (gray)', /*group*/ PV_GRP);
  rt.state['COL_LINK_GRAY'] = COL_LINK_GRAY;
  let pv_i_showBoxes = rt.inputBool(false, 'Show Boxes', /*group*/ PV_GRP, /*tooltip*/ 'Boxes between H↔L pivots');
  rt.state['pv_i_showBoxes'] = pv_i_showBoxes;
  let COL_PB_BRD = rt.inputColor(color.new(color.yellow, 30), 'Normal Border', /*group*/ PV_GRP);
  rt.state['COL_PB_BRD'] = COL_PB_BRD;
  let COL_PB_BG = rt.inputColor(color.new(color.yellow, 90), 'Normal Fill', /*group*/ PV_GRP);
  rt.state['COL_PB_BG'] = COL_PB_BG;
  let COL_PB_BLUE_BRD = rt.inputColor(color.new(color.blue, 30), 'Anchor Border', /*group*/ PV_GRP);
  rt.state['COL_PB_BLUE_BRD'] = COL_PB_BLUE_BRD;
  let COL_PB_BLUE_BG = rt.inputColor(color.new(color.blue, 90), 'Anchor Fill', /*group*/ PV_GRP);
  rt.state['COL_PB_BLUE_BG'] = COL_PB_BLUE_BG;
  let ST_GRP = '▸ Structure Engine';
  rt.state['ST_GRP'] = ST_GRP;
  let st_i_lookback = rt.inputInt(1, 'Swing Lookback', /*group*/ ST_GRP, /*minval*/ 1, /*maxval*/ 50, /*tooltip*/ 'Bars on each side to confirm pivot');
  rt.state['st_i_lookback'] = st_i_lookback;
  let i_showLK = rt.inputBool(false, 'Show Links', /*group*/ ST_GRP);
  rt.state['i_showLK'] = i_showLK;
  let COL_HH = rt.inputColor(color.new(color.green, 20), 'HH — Bullish breakout', /*group*/ ST_GRP);
  rt.state['COL_HH'] = COL_HH;
  let COL_HL = rt.inputColor(color.new(color.teal, 20), 'HL — Bullish retrace', /*group*/ ST_GRP);
  rt.state['COL_HL'] = COL_HL;
  let COL_LH = rt.inputColor(color.new(color.orange, 20), 'LH — Bearish retrace', /*group*/ ST_GRP);
  rt.state['COL_LH'] = COL_LH;
  let COL_LL = rt.inputColor(color.new(color.red, 20), 'LL — Bearish breakout', /*group*/ ST_GRP);
  rt.state['COL_LL'] = COL_LL;
  let COL_INIT = rt.inputColor(color.new(color.gray, 40), 'Initial (no ref)', /*group*/ ST_GRP);
  rt.state['COL_INIT'] = COL_INIT;
  let i_showLabels = rt.inputBool(false, 'Show Labels', /*group*/ ST_GRP);
  rt.state['i_showLabels'] = i_showLabels;
  let st_i_showBoxes = rt.inputBool(false, 'Show Boxes', /*group*/ ST_GRP);
  rt.state['st_i_showBoxes'] = st_i_showBoxes;
  let i_bxRetrace = rt.inputString('Latest', 'Box retrace mode', /*group*/ ST_GRP, /*options*/ ['Latest', 'Deepest'], /*tooltip*/ '\'Latest\' uses the last LL/HH. \'Deepest\' uses the most extreme LL/HH of the leg.');
  rt.state['i_bxRetrace'] = i_bxRetrace;
  let COL_BULL_BRD = rt.inputColor(color.new(color.green, 30), 'Bull (LL→HH) Border', /*group*/ ST_GRP);
  rt.state['COL_BULL_BRD'] = COL_BULL_BRD;
  let COL_BULL_BG = rt.inputColor(color.new(color.green, 88), 'Bull (LL→HH) Fill', /*group*/ ST_GRP);
  rt.state['COL_BULL_BG'] = COL_BULL_BG;
  let COL_BEAR_BRD = rt.inputColor(color.new(color.red, 30), 'Bear (HH→LL) Border', /*group*/ ST_GRP);
  rt.state['COL_BEAR_BRD'] = COL_BEAR_BRD;
  let COL_BEAR_BG = rt.inputColor(color.new(color.red, 88), 'Bear (HH→LL) Fill', /*group*/ ST_GRP);
  rt.state['COL_BEAR_BG'] = COL_BEAR_BG;
  let bx_inRange = ((i_bxBarLimit === 0) || _cmp(bar_index, _sub(last_bar_index, i_bxBarLimit), '>='));
  rt.state['bx_inRange'] = bx_inRange;
  let bx_entrySignalUp = false;
  rt.state['bx_entrySignalUp'] = bx_entrySignalUp;
  let bx_entrySignalDn = false;
  rt.state['bx_entrySignalDn'] = bx_entrySignalDn;
  if (barstate.isconfirmed) {
    if ((i_bxEnabled && bx_inRange)) {
      if ((bx_phase === PHASE_NONE)) {
        let bxFoundLow = isSwingLow(rt, i_bxLookback);
        let bxFoundHigh = isSwingHigh(rt, i_bxLookback);
        if ((bxFoundLow && (!bxFoundHigh))) {
          let bx_aP = rt.seriesGet(low, i_bxLookback);
          let bx_aI = rt.seriesGet(time, i_bxLookback);
          bx_phase = PHASE_BUILDING;
          bx_dir = DIR_UP;
          bx_anchor = bx_aP;
          bx_startIdx = bx_aI;
          bx_retrace = null;
          bx_retraceIdx = null;
          bx_bottom = bx_aP;
          bx_top = bx_aP;
          bx_extreme = bx_aP;
          bx_extremeIdx = bx_aI;
          let bx_bxLastExp = i_bxLookback;
          const _start = i_bxLookback, _end = 0;
          for (let j = _start; _start <= _end ? j <= _end : j >= _end; j += _start <= _end ? 1 : -1) {
            if (_cmp(rt.seriesGet(high, j), bx_top, '>')) {
              bx_top = rt.seriesGet(high, j);
              bx_bxLastExp = j;
            }
            if (_cmp(rt.seriesGet(close, j), bx_extreme, '>')) {
              bx_extreme = rt.seriesGet(close, j);
              bx_extremeIdx = rt.seriesGet(time, j);
            }
          }
          bx_barsSince = bx_bxLastExp;
          bx_locked = _cmp(bx_bxLastExp, i_bxLookback, '>=');
          bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, DIR_UP, i_bxConfirmRatio);
        }
         else if ((bxFoundHigh && (!bxFoundLow))) {
          let bx_aP = rt.seriesGet(high, i_bxLookback);
          let bx_aI = rt.seriesGet(time, i_bxLookback);
          bx_phase = PHASE_BUILDING;
          bx_dir = DIR_DOWN;
          bx_anchor = bx_aP;
          bx_startIdx = bx_aI;
          bx_retrace = null;
          bx_retraceIdx = null;
          bx_top = bx_aP;
          bx_bottom = bx_aP;
          bx_extreme = bx_aP;
          bx_extremeIdx = bx_aI;
          let bx_bxLastExp = i_bxLookback;
          const _start = i_bxLookback, _end = 0;
          for (let j = _start; _start <= _end ? j <= _end : j >= _end; j += _start <= _end ? 1 : -1) {
            if (_cmp(rt.seriesGet(low, j), bx_bottom, '<')) {
              bx_bottom = rt.seriesGet(low, j);
              bx_bxLastExp = j;
            }
            if (_cmp(rt.seriesGet(close, j), bx_extreme, '<')) {
              bx_extreme = rt.seriesGet(close, j);
              bx_extremeIdx = rt.seriesGet(time, j);
            }
          }
          bx_barsSince = bx_bxLastExp;
          bx_locked = _cmp(bx_bxLastExp, i_bxLookback, '>=');
          bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, DIR_DOWN, i_bxConfirmRatio);
        }
      }
       else if ((bx_phase === PHASE_BUILDING)) {
        let bxBorderExp = false;
        if ((bx_dir === DIR_UP)) {
          if (_cmp(high, bx_top, '>')) {
            bx_top = high;
            bxBorderExp = true;
          }
        }
         else {
          if (_cmp(low, bx_bottom, '<')) {
            bx_bottom = low;
            bxBorderExp = true;
          }
        }
        let bxNewExt = false;
        if ((bx_dir === DIR_UP)) {
          if (_cmp(close, bx_extreme, '>')) {
            bx_extreme = close;
            bx_extremeIdx = time;
            bxNewExt = true;
          }
        }
         else {
          if (_cmp(close, bx_extreme, '<')) {
            bx_extreme = close;
            bx_extremeIdx = time;
            bxNewExt = true;
          }
        }
        if (bxBorderExp) {
          bx_barsSince = 0;
          bx_locked = false;
        }
         else {
          bx_barsSince += 1;
        }
        if (((!bx_locked) && _cmp(bx_barsSince, i_bxLookback, '>='))) {
          bx_locked = true;
        }
        let bxBuildBreak = false;
        if (((bx_dir === DIR_UP) && _cmp(low, bx_bottom, '<'))) {
          bxBuildBreak = true;
        }
         else if (((bx_dir === DIR_DOWN) && _cmp(high, bx_top, '>'))) {
          bxBuildBreak = true;
        }
        if (bxBuildBreak) {
          if ((!isNa(bx_boxDraw))) {
            rt.boxSetRight(bx_boxDraw, time);
            rt.boxSetBgcolor(bx_boxDraw, BX_BROKEN_COLOR);
            rt.boxSetBorderColor(bx_boxDraw, color.new(BX_BROKEN_COLOR, 20));
          }
          if ((!isNa(bx_midLine))) {
            rt.lineSetX2(bx_midLine, time);
          }
          if ((!isNa(bx_confirmVL))) {
            rt.lineSetY1(bx_confirmVL, bx_bottom);
            rt.lineSetY2(bx_confirmVL, bx_top);
          }
          bx_boxDraw = null;
          bx_midLine = null;
          bx_confirmVL = null;
          if ((bx_dir === DIR_UP)) {
            let bx_eI = nz(bx_extremeIdx, time);
            bx_phase = PHASE_BUILDING;
            bx_dir = DIR_DOWN;
            bx_anchor = bx_top;
            bx_startIdx = bx_eI;
            bx_barsSince = 0;
            bx_locked = false;
            bx_retrace = null;
            bx_retraceIdx = null;
            bx_entryRetraced = false;
            bx_top = bx_top;
            bx_bottom = low;
            bx_extreme = close;
            bx_extremeIdx = time;
          }
           else {
            let bx_eI = nz(bx_extremeIdx, time);
            bx_phase = PHASE_BUILDING;
            bx_dir = DIR_UP;
            bx_anchor = bx_bottom;
            bx_startIdx = bx_eI;
            bx_barsSince = 0;
            bx_locked = false;
            bx_retrace = null;
            bx_retraceIdx = null;
            bx_entryRetraced = false;
            bx_bottom = bx_bottom;
            bx_top = high;
            bx_extreme = close;
            bx_extremeIdx = time;
          }
          bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, bx_dir, i_bxConfirmRatio);
        }
         else {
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
              bx_confirmVL = rt.lineNew(time, bx_bottom, time, bx_top, /*color*/ BX_CONFIRM_LINE_COLOR, /*style*/ BX_CONFIRM_LINE_STYLE, /*width*/ 1, /*xloc*/ rt.xloc.bar_time);
              bx_entryRetraced = true;
              if ((bx_dir === DIR_UP)) {
                bx_retrace = low;
                bx_retraceIdx = time;
              }
               else {
                bx_retrace = high;
                bx_retraceIdx = time;
              }
            }
          }
        }
        if ((bx_phase !== PHASE_NONE)) {
          let bxCol = ((bx_phase === PHASE_BUILDING) ? BX_BUILD_COLOR : BX_CONFIRM_COLOR);
          let bxBrd = color.new(bxCol, 20);
          if ((!isNa(bx_boxDraw))) {
            rt.boxSetRight(bx_boxDraw, time);
            rt.boxSetTop(bx_boxDraw, bx_top);
            rt.boxSetBottom(bx_boxDraw, bx_bottom);
            rt.boxSetBgcolor(bx_boxDraw, bxCol);
            rt.boxSetBorderColor(bx_boxDraw, bxBrd);
          }
           else {
            bx_boxDraw = rt.boxNew(bx_startIdx, bx_top, time, bx_bottom, /*border_color*/ bxBrd, /*bgcolor*/ bxCol, /*border_width*/ 1, /*xloc*/ rt.xloc.bar_time);
          }
          if ((!isNa(bx_midLine))) {
            rt.lineSetXy1(bx_midLine, bx_startIdx, bx_confirmLvl);
            rt.lineSetXy2(bx_midLine, time, bx_confirmLvl);
          }
           else {
            bx_midLine = rt.lineNew(bx_startIdx, bx_confirmLvl, time, bx_confirmLvl, /*color*/ BX_CONFIRM_LINE_COLOR, /*style*/ BX_CONFIRM_LINE_STYLE, /*width*/ 1, /*xloc*/ rt.xloc.bar_time);
          }
        }
      }
       else if ((bx_phase === PHASE_CONFIRMED)) {
        if ((bx_dir === DIR_UP)) {
          if ((isNa(bx_retrace) || _cmp(low, bx_retrace, '<'))) {
            bx_retrace = low;
            bx_retraceIdx = time;
          }
        }
         else {
          if ((isNa(bx_retrace) || _cmp(high, bx_retrace, '>'))) {
            bx_retrace = high;
            bx_retraceIdx = time;
          }
        }
        if (i_bxShowEntries) {
          if ((bx_dir === DIR_UP)) {
            if (_cmp(low, bx_confirmLvl, '<=')) {
              bx_entryRetraced = true;
            }
            if ((bx_entryRetraced && _cmp(high, rt.seriesGet(high, 1), '>'))) {
              bx_entrySignalUp = true;
              bx_entryRetraced = false;
            }
          }
           else {
            if (_cmp(high, bx_confirmLvl, '>=')) {
              bx_entryRetraced = true;
            }
            if ((bx_entryRetraced && _cmp(low, rt.seriesGet(low, 1), '<'))) {
              bx_entrySignalDn = true;
              bx_entryRetraced = false;
            }
          }
        }
        let bxBreak = 0;
        if ((bx_dir === DIR_UP)) {
          if (_cmp(high, bx_top, '>')) {
            bxBreak = 1;
          }
           else if (_cmp(low, bx_bottom, '<')) {
            bxBreak = _neg(1);
          }
        }
         else {
          if (_cmp(low, bx_bottom, '<')) {
            bxBreak = 1;
          }
           else if (_cmp(high, bx_top, '>')) {
            bxBreak = _neg(1);
          }
        }
        if ((bxBreak !== 0)) {
          if ((!isNa(bx_boxDraw))) {
            rt.boxSetRight(bx_boxDraw, time);
            rt.boxSetBgcolor(bx_boxDraw, BX_BROKEN_COLOR);
            rt.boxSetBorderColor(bx_boxDraw, color.new(BX_BROKEN_COLOR, 20));
          }
          if ((!isNa(bx_midLine))) {
            rt.lineSetX2(bx_midLine, time);
          }
          if ((!isNa(bx_confirmVL))) {
            rt.lineSetY1(bx_confirmVL, bx_bottom);
            rt.lineSetY2(bx_confirmVL, bx_top);
          }
          bx_boxDraw = null;
          bx_midLine = null;
          bx_confirmVL = null;
          if ((bxBreak === 1)) {
            if ((bx_dir === DIR_UP)) {
              let bx_rP = nz(bx_retrace, bx_bottom);
              let bx_rI = nz(bx_retraceIdx, time);
              bx_phase = PHASE_BUILDING;
              bx_dir = DIR_UP;
              bx_anchor = bx_rP;
              bx_startIdx = bx_rI;
              bx_barsSince = 0;
              bx_locked = false;
              bx_retrace = null;
              bx_retraceIdx = null;
              bx_entryRetraced = false;
              bx_bottom = bx_rP;
              bx_top = high;
              bx_extreme = close;
              bx_extremeIdx = time;
            }
             else {
              let bx_rP = nz(bx_retrace, bx_top);
              let bx_rI = nz(bx_retraceIdx, time);
              bx_phase = PHASE_BUILDING;
              bx_dir = DIR_DOWN;
              bx_anchor = bx_rP;
              bx_startIdx = bx_rI;
              bx_barsSince = 0;
              bx_locked = false;
              bx_retrace = null;
              bx_retraceIdx = null;
              bx_entryRetraced = false;
              bx_top = bx_rP;
              bx_bottom = low;
              bx_extreme = close;
              bx_extremeIdx = time;
            }
          }
           else {
            if ((bx_dir === DIR_UP)) {
              let bx_eI = nz(bx_extremeIdx, time);
              bx_phase = PHASE_BUILDING;
              bx_dir = DIR_DOWN;
              bx_anchor = bx_top;
              bx_startIdx = bx_eI;
              bx_barsSince = 0;
              bx_locked = false;
              bx_retrace = null;
              bx_retraceIdx = null;
              bx_entryRetraced = false;
              bx_top = bx_top;
              bx_bottom = low;
              bx_extreme = close;
              bx_extremeIdx = time;
            }
             else {
              let bx_eI = nz(bx_extremeIdx, time);
              bx_phase = PHASE_BUILDING;
              bx_dir = DIR_UP;
              bx_anchor = bx_bottom;
              bx_startIdx = bx_eI;
              bx_barsSince = 0;
              bx_locked = false;
              bx_retrace = null;
              bx_retraceIdx = null;
              bx_entryRetraced = false;
              bx_bottom = bx_bottom;
              bx_top = high;
              bx_extreme = close;
              bx_extremeIdx = time;
            }
          }
          bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, bx_dir, i_bxConfirmRatio);
        }
        let bxCol2 = ((bx_phase === PHASE_BUILDING) ? BX_BUILD_COLOR : BX_CONFIRM_COLOR);
        let bxBrd2 = color.new(bxCol2, 20);
        if ((!isNa(bx_boxDraw))) {
          rt.boxSetRight(bx_boxDraw, time);
          rt.boxSetTop(bx_boxDraw, bx_top);
          rt.boxSetBottom(bx_boxDraw, bx_bottom);
          rt.boxSetBgcolor(bx_boxDraw, bxCol2);
          rt.boxSetBorderColor(bx_boxDraw, bxBrd2);
        }
         else {
          bx_boxDraw = rt.boxNew(bx_startIdx, bx_top, time, bx_bottom, /*border_color*/ bxBrd2, /*bgcolor*/ bxCol2, /*border_width*/ 1, /*xloc*/ rt.xloc.bar_time);
        }
        if ((!isNa(bx_midLine))) {
          rt.lineSetXy1(bx_midLine, bx_startIdx, bx_confirmLvl);
          rt.lineSetXy2(bx_midLine, time, bx_confirmLvl);
        }
         else {
          bx_midLine = rt.lineNew(bx_startIdx, bx_confirmLvl, time, bx_confirmLvl, /*color*/ BX_CONFIRM_LINE_COLOR, /*style*/ BX_CONFIRM_LINE_STYLE, /*width*/ 1, /*xloc*/ rt.xloc.bar_time);
        }
        if ((!isNa(bx_confirmVL))) {
          rt.lineSetY1(bx_confirmVL, bx_bottom);
          rt.lineSetY2(bx_confirmVL, bx_top);
        }
      }
    }
  }
  let pv_ph = ta.pivothigh(high, pv_i_lookback, pv_i_lookback);
  rt.state['pv_ph'] = pv_ph;
  let pv_pl = ta.pivotlow(low, pv_i_lookback, pv_i_lookback);
  rt.state['pv_pl'] = pv_pl;
  let pv__pivBI = rt.seriesGet(bar_index, pv_i_lookback);
  rt.state['pv__pivBI'] = pv__pivBI;
  let pv__pivT = rt.seriesGet(time, pv_i_lookback);
  rt.state['pv__pivT'] = pv__pivT;
  if ((barstate.isconfirmed && (!isNa(pv_ph)))) {
    if ((!isNa(lastL))) {
      let pv__inverted = _cmp(pv_ph, lastL, '<');
      let pv__beatsRecord = (isNa(highestH) || _cmp(pv_ph, highestH, '>'));
      if (i_showLinks) {
        let pv__col = (pv__inverted ? COL_LINK_INV_H : (pv__beatsRecord ? COL_LINK : COL_LINK_GRAY));
        pv_f_drawLink(rt, lastLB, lastL, pv__pivBI, pv_ph, pv__col);
      }
      if (((pv_i_showBoxes && (!pv__inverted)) && pv__beatsRecord)) {
        pv_f_addBox(rt, pineMath.min(lastLT, pv__pivT), pv_ph, lastL, COL_PB_BRD, COL_PB_BG);
      }
    }
    if ((isNa(highestH) || _cmp(pv_ph, highestH, '>'))) {
      highestH = pv_ph;
    }
    if ((isNa(lastL) || _cmp(pv_ph, lastL, '>'))) {
      deepestL = null;
    }
    if (((!isNa(anchorL)) && (anchorLB !== lastLB))) {
      if (i_showLinks) {
        pv_f_drawLink(rt, anchorLB, anchorL, pv__pivBI, pv_ph, COL_LINK_WHITE);
      }
      if ((pv_i_showBoxes && _cmp(pv_ph, anchorL, '>'))) {
        pv_f_addBox(rt, pineMath.min(anchorLT, pv__pivT), pv_ph, anchorL, COL_PB_BLUE_BRD, COL_PB_BLUE_BG);
      }
    }
    lastH = pv_ph;
    lastHB = pv__pivBI;
    lastHT = pv__pivT;
    if ((isNa(lastL) || _cmp(pv_ph, lastL, '>'))) {
      anchorH = pv_ph;
      anchorHB = pv__pivBI;
      anchorHT = pv__pivT;
      anchorL = lastL;
      anchorLB = lastLB;
      anchorLT = lastLT;
    }
  }
  if ((barstate.isconfirmed && (!isNa(pv_pl)))) {
    if ((!isNa(lastH))) {
      let pv__inverted = _cmp(pv_pl, lastH, '>');
      let pv__beatsRecord = (isNa(deepestL) || _cmp(pv_pl, deepestL, '<'));
      if (i_showLinks) {
        let pv__col = (pv__inverted ? COL_LINK_INV_L : (pv__beatsRecord ? COL_LINK : COL_LINK_GRAY));
        pv_f_drawLink(rt, lastHB, lastH, pv__pivBI, pv_pl, pv__col);
      }
      if (((pv_i_showBoxes && (!pv__inverted)) && pv__beatsRecord)) {
        pv_f_addBox(rt, pineMath.min(lastHT, pv__pivT), lastH, pv_pl, COL_PB_BRD, COL_PB_BG);
      }
    }
    if ((isNa(deepestL) || _cmp(pv_pl, deepestL, '<'))) {
      deepestL = pv_pl;
    }
    if ((isNa(lastH) || _cmp(lastH, pv_pl, '>'))) {
      highestH = null;
    }
    if (((!isNa(anchorH)) && (anchorHB !== lastHB))) {
      if (i_showLinks) {
        pv_f_drawLink(rt, anchorHB, anchorH, pv__pivBI, pv_pl, COL_LINK_WHITE);
      }
      if ((pv_i_showBoxes && _cmp(anchorH, pv_pl, '>'))) {
        pv_f_addBox(rt, pineMath.min(anchorHT, pv__pivT), anchorH, pv_pl, COL_PB_BLUE_BRD, COL_PB_BLUE_BG);
      }
    }
    lastL = pv_pl;
    lastLB = pv__pivBI;
    lastLT = pv__pivT;
    if ((isNa(lastH) || _cmp(lastH, pv_pl, '>'))) {
      anchorL = pv_pl;
      anchorLB = pv__pivBI;
      anchorLT = pv__pivT;
      anchorH = lastH;
      anchorHB = lastHB;
      anchorHT = lastHT;
    }
  }
  if (i_showIDs) {
    let _atr = ta.atr(14);
    let _off = _mul(nz(_atr), 0.1);
    if ((barstate.isconfirmed && (!isNa(pv_ph)))) {
      id_h += 1;
      rt.labelNew(rt.seriesGet(bar_index, pv_i_lookback), _add(pv_ph, _off), _add('H', strTostring(id_h)), /*style*/ rt.labelStyleLabelDown, /*textcolor*/ COL_RAW, /*color*/ color.new(color.black, 100), /*size*/ rt.size.normal);
    }
    if ((barstate.isconfirmed && (!isNa(pv_pl)))) {
      id_l += 1;
      rt.labelNew(rt.seriesGet(bar_index, pv_i_lookback), _sub(pv_pl, _off), _add('L', strTostring(id_l)), /*style*/ rt.labelStyleLabelUp, /*textcolor*/ COL_RAW, /*color*/ color.new(color.black, 100), /*size*/ rt.size.normal);
    }
  }
  if ((barstate.isconfirmed && i_showAB)) {
    if ((!isNa(pv_ph))) {
      f_addAB(rt, pv_ph, false);
    }
    if ((!isNa(pv_pl))) {
      f_addAB(rt, pv_pl, true);
    }
  }
  if ((barstate.isconfirmed && i_showAB)) {
    let _i = _sub(array.size(ab_lines), 1);
    while (_cmp(_i, 0, '>=')) {
      let _ln = array.get(ab_lines, _i);
      let _lv = array.get(ab_levels, _i);
      let _sp = array.get(ab_supp, _i);
      rt.lineSetX2(_ln, time);
      let _broken = (_sp ? _cmp(low, _lv, '<') : _cmp(high, _lv, '>'));
      if (_broken) {
        rt.lineSetColor(_ln, COL_AB_BROKEN);
        array.remove(ab_lines, _i);
        array.remove(ab_levels, _i);
        array.remove(ab_supp, _i);
      }
      _i -= 1;
    }
  }
  if (barstate.isconfirmed) {
    let pv__j = _sub(array.size(pb_boxes), 1);
    while (_cmp(pv__j, 0, '>=')) {
      let pv__bx = array.get(pb_boxes, pv__j);
      let pv__top = array.get(pb_tops, pv__j);
      let pv__bot = array.get(pb_bots, pv__j);
      rt.boxSetRight(pv__bx, time);
      if ((_cmp(high, pv__top, '>') || _cmp(low, pv__bot, '<'))) {
        array.remove(pb_boxes, pv__j);
        array.remove(pb_tops, pv__j);
        array.remove(pb_bots, pv__j);
      }
      pv__j -= 1;
    }
  }
  rt.plotshape((i_showRaw && (!isNa(pv_ph))), /*title*/ 'PH', /*location*/ rt.location.abovebar, /*style*/ rt.shape.triangledown, /*color*/ COL_RAW, /*size*/ rt.size.tiny, /*offset*/ _neg(pv_i_lookback));
  rt.plotshape((i_showRaw && (!isNa(pv_pl))), /*title*/ 'PL', /*location*/ rt.location.belowbar, /*style*/ rt.shape.triangleup, /*color*/ COL_RAW, /*size*/ rt.size.tiny, /*offset*/ _neg(pv_i_lookback));
  let st_ph = ta.pivothigh(high, st_i_lookback, st_i_lookback);
  rt.state['st_ph'] = st_ph;
  let st_pl = ta.pivotlow(low, st_i_lookback, st_i_lookback);
  rt.state['st_pl'] = st_pl;
  let st__pivBI = rt.seriesGet(bar_index, st_i_lookback);
  rt.state['st__pivBI'] = st__pivBI;
  let st__pivT = rt.seriesGet(time, st_i_lookback);
  rt.state['st__pivT'] = st__pivT;
  if ((barstate.isconfirmed && (!isNa(st_ph)))) {
    if ((st_dir === 0)) {
      st_swH = st_ph;
      st_swHt = st__pivT;
      st_swHbi = st__pivBI;
      st_dir = 1;
      rt.labelDelete(st_pLbl);
      rt.lineDelete(st_pLK);
      st_pLbl = f_labelH(rt, st__pivBI, st_ph, 'High', 0);
      st_pCls = null;
      st_clsH = null;
      st_pLK = null;
      st_pBoxTop = null;
      st_pBoxBot = null;
      st_pBox = null;
    }
     else if ((st_dir === _neg(1))) {
      let st__cls = f_clsHigh(rt, st_ph, st_swH);
      let st__id = f_incCls(rt, st__cls);
      st_pLbl = f_labelH(rt, st__pivBI, st_ph, st__cls, st__id);
      st_pLK = st_f_drawLink(rt, st_swLt, st_swL, st__pivT, st_ph, st__cls);
      st_pCls = st__cls;
      st_clsH = st__cls;
      st_pBoxTop = null;
      st_pBoxBot = null;
      st_pBox = null;
      if ((isNa(st_deepH) || _cmp(st_ph, st_deepH, '>'))) {
        st_deepH = st_ph;
        st_deepHt = st__pivT;
      }
      if ((((st__cls === 'HH') && ((st_clsL === 'LL') || (st_clsL === 'HL'))) && st_i_showBoxes)) {
        let st__boxBot = (((i_bxRetrace === 'Deepest') && (!isNa(st_deepL))) ? st_deepL : st_swL);
        let st__boxBotT = (((i_bxRetrace === 'Deepest') && (!isNa(st_deepLt))) ? st_deepLt : st_swLt);
        if ((!f_isContained(rt, st_ph, st__boxBot))) {
          st_f_addBox(rt, pineMath.min(st__boxBotT, st__pivT), st_ph, st__boxBot, COL_BULL_BRD, COL_BULL_BG);
          st_pBoxTop = st_ph;
          st_pBoxBot = st__boxBot;
          st_pBox = array.last(sb_boxes);
          st_deepL = null;
          st_deepLt = null;
        }
      }
      st_swHprev = st_swH;
      st_swH = st_ph;
      st_swHt = st__pivT;
      st_swHbi = st__pivBI;
      st_dir = 1;
    }
     else {
      if (_cmp(st_ph, st_swH, '>=')) {
        if ((!isNa(st_pCls))) {
          f_decCls(rt, st_pCls);
        }
        let st__cls = f_clsHigh(rt, st_ph, st_swHprev);
        let st__id = f_incCls(rt, st__cls);
        if (((st_pCls === 'HH') && (!isNa(st_pBoxTop)))) {
          if ((!isNa(st_pBox))) {
            rt.boxDelete(st_pBox);
          }
          if (_cmp(array.size(sb_tops), 0, '>')) {
            const _start = 0, _end = _sub(array.size(sb_tops), 1);
            for (let _k = _start; _start <= _end ? _k <= _end : _k >= _end; _k += _start <= _end ? 1 : -1) {
              if (((array.get(sb_tops, _k) === st_pBoxTop) && (array.get(sb_bots, _k) === st_pBoxBot))) {
                array.remove(sb_boxes, _k);
                array.remove(sb_tops, _k);
                array.remove(sb_bots, _k);
                break;
              }
            }
          }
        }
        st_pBoxTop = null;
        st_pBoxBot = null;
        st_pBox = null;
        rt.labelDelete(st_pLbl);
        rt.lineDelete(st_pLK);
        st_pLbl = f_labelH(rt, st__pivBI, st_ph, st__cls, st__id);
        st_pLK = st_f_drawLink(rt, st_swLt, st_swL, st__pivT, st_ph, st__cls);
        st_pCls = st__cls;
        st_clsH = st__cls;
        if ((isNa(st_deepH) || _cmp(st_ph, st_deepH, '>'))) {
          st_deepH = st_ph;
          st_deepHt = st__pivT;
        }
        if ((((st__cls === 'HH') && ((st_clsL === 'LL') || (st_clsL === 'HL'))) && st_i_showBoxes)) {
          let st__boxBot = (((i_bxRetrace === 'Deepest') && (!isNa(st_deepL))) ? st_deepL : st_swL);
          let st__boxBotT = (((i_bxRetrace === 'Deepest') && (!isNa(st_deepLt))) ? st_deepLt : st_swLt);
          if ((!f_isContained(rt, st_ph, st__boxBot))) {
            st_f_addBox(rt, pineMath.min(st__boxBotT, st__pivT), st_ph, st__boxBot, COL_BULL_BRD, COL_BULL_BG);
            st_pBoxTop = st_ph;
            st_pBoxBot = st__boxBot;
            st_pBox = array.last(sb_boxes);
            st_deepL = null;
            st_deepLt = null;
          }
        }
        st_swH = st_ph;
        st_swHt = st__pivT;
        st_swHbi = st__pivBI;
      }
    }
  }
  if ((barstate.isconfirmed && (!isNa(st_pl)))) {
    if ((st_dir === 0)) {
      st_swL = st_pl;
      st_swLt = st__pivT;
      st_swLbi = st__pivBI;
      st_dir = _neg(1);
      rt.labelDelete(st_pLbl);
      rt.lineDelete(st_pLK);
      st_pLbl = f_labelL(rt, st__pivBI, st_pl, 'Low', 0);
      st_pCls = null;
      st_clsL = null;
      st_pLK = null;
      st_pBoxTop = null;
      st_pBoxBot = null;
      st_pBox = null;
    }
     else if ((st_dir === 1)) {
      let st__cls = f_clsLow(rt, st_pl, st_swL);
      let st__id = f_incCls(rt, st__cls);
      st_pLbl = f_labelL(rt, st__pivBI, st_pl, st__cls, st__id);
      st_pLK = st_f_drawLink(rt, st_swHt, st_swH, st__pivT, st_pl, st__cls);
      st_pCls = st__cls;
      st_clsL = st__cls;
      st_pBoxTop = null;
      st_pBoxBot = null;
      st_pBox = null;
      if ((isNa(st_deepL) || _cmp(st_pl, st_deepL, '<'))) {
        st_deepL = st_pl;
        st_deepLt = st__pivT;
      }
      if ((((st__cls === 'LL') && ((st_clsH === 'HH') || (st_clsH === 'LH'))) && st_i_showBoxes)) {
        let st__boxTop = (((i_bxRetrace === 'Deepest') && (!isNa(st_deepH))) ? st_deepH : st_swH);
        let st__boxTopT = (((i_bxRetrace === 'Deepest') && (!isNa(st_deepHt))) ? st_deepHt : st_swHt);
        if ((!f_isContained(rt, st__boxTop, st_pl))) {
          st_f_addBox(rt, pineMath.min(st__boxTopT, st__pivT), st__boxTop, st_pl, COL_BEAR_BRD, COL_BEAR_BG);
          st_pBoxTop = st__boxTop;
          st_pBoxBot = st_pl;
          st_pBox = array.last(sb_boxes);
          st_deepH = null;
          st_deepHt = null;
        }
      }
      st_swLprev = st_swL;
      st_swL = st_pl;
      st_swLt = st__pivT;
      st_swLbi = st__pivBI;
      st_dir = _neg(1);
    }
     else {
      if (_cmp(st_pl, st_swL, '<=')) {
        if ((!isNa(st_pCls))) {
          f_decCls(rt, st_pCls);
        }
        let st__cls = f_clsLow(rt, st_pl, st_swLprev);
        let st__id = f_incCls(rt, st__cls);
        if (((st_pCls === 'LL') && (!isNa(st_pBoxTop)))) {
          if ((!isNa(st_pBox))) {
            rt.boxDelete(st_pBox);
          }
          if (_cmp(array.size(sb_tops), 0, '>')) {
            const _start = 0, _end = _sub(array.size(sb_tops), 1);
            for (let _k = _start; _start <= _end ? _k <= _end : _k >= _end; _k += _start <= _end ? 1 : -1) {
              if (((array.get(sb_tops, _k) === st_pBoxTop) && (array.get(sb_bots, _k) === st_pBoxBot))) {
                array.remove(sb_boxes, _k);
                array.remove(sb_tops, _k);
                array.remove(sb_bots, _k);
                break;
              }
            }
          }
        }
        st_pBoxTop = null;
        st_pBoxBot = null;
        st_pBox = null;
        rt.labelDelete(st_pLbl);
        rt.lineDelete(st_pLK);
        st_pLbl = f_labelL(rt, st__pivBI, st_pl, st__cls, st__id);
        st_pLK = st_f_drawLink(rt, st_swHt, st_swH, st__pivT, st_pl, st__cls);
        st_pCls = st__cls;
        st_clsL = st__cls;
        if ((isNa(st_deepL) || _cmp(st_pl, st_deepL, '<'))) {
          st_deepL = st_pl;
          st_deepLt = st__pivT;
        }
        if ((((st__cls === 'LL') && ((st_clsH === 'HH') || (st_clsH === 'LH'))) && st_i_showBoxes)) {
          let st__boxTop = (((i_bxRetrace === 'Deepest') && (!isNa(st_deepH))) ? st_deepH : st_swH);
          let st__boxTopT = (((i_bxRetrace === 'Deepest') && (!isNa(st_deepHt))) ? st_deepHt : st_swHt);
          if ((!f_isContained(rt, st__boxTop, st_pl))) {
            st_f_addBox(rt, pineMath.min(st__boxTopT, st__pivT), st__boxTop, st_pl, COL_BEAR_BRD, COL_BEAR_BG);
            st_pBoxTop = st__boxTop;
            st_pBoxBot = st_pl;
            st_pBox = array.last(sb_boxes);
            st_deepH = null;
            st_deepHt = null;
          }
        }
        st_swL = st_pl;
        st_swLt = st__pivT;
        st_swLbi = st__pivBI;
      }
    }
  }
  if (barstate.isconfirmed) {
    let st__j = _sub(array.size(sb_boxes), 1);
    while (_cmp(st__j, 0, '>=')) {
      let st__bx = array.get(sb_boxes, st__j);
      let st__top = array.get(sb_tops, st__j);
      let st__bot = array.get(sb_bots, st__j);
      rt.boxSetRight(st__bx, time);
      if ((_cmp(high, st__top, '>') || _cmp(low, st__bot, '<'))) {
        array.remove(sb_boxes, st__j);
        array.remove(sb_tops, st__j);
        array.remove(sb_bots, st__j);
      }
      st__j -= 1;
    }
  }
  if ((((i_bxEnabled && bx_inRange) && (bx_phase !== PHASE_NONE)) && (!isNa(bx_boxDraw)))) {
    let bxLiveTop = (((bx_phase === PHASE_BUILDING) && (bx_dir === DIR_UP)) ? pineMath.max(bx_top, high) : bx_top);
    let bxLiveBottom = (((bx_phase === PHASE_BUILDING) && (bx_dir === DIR_DOWN)) ? pineMath.min(bx_bottom, low) : bx_bottom);
    rt.boxSetRight(bx_boxDraw, time);
    rt.boxSetTop(bx_boxDraw, bxLiveTop);
    rt.boxSetBottom(bx_boxDraw, bxLiveBottom);
    if ((!isNa(bx_confirmVL))) {
      rt.lineSetY1(bx_confirmVL, bxLiveBottom);
      rt.lineSetY2(bx_confirmVL, bxLiveTop);
    }
    if ((!isNa(bx_midLine))) {
      let bxLiveConfirm = ((bx_dir === DIR_UP) ? _sub(bxLiveTop, _mul(_sub(bxLiveTop, bxLiveBottom), i_bxConfirmRatio)) : _add(bxLiveBottom, _mul(_sub(bxLiveTop, bxLiveBottom), i_bxConfirmRatio)));
      rt.lineSetXy1(bx_midLine, bx_startIdx, bxLiveConfirm);
      rt.lineSetXy2(bx_midLine, time, bxLiveConfirm);
    }
  }
  rt.plotshape((i_bxEnabled && bx_entrySignalUp), /*title*/ 'Entry ▲', /*location*/ rt.location.belowbar, /*style*/ rt.shape.square, /*color*/ BX_ENTRY_COLOR, /*size*/ rt.size.tiny);
  rt.plotshape((i_bxEnabled && bx_entrySignalDn), /*title*/ 'Entry ▼', /*location*/ rt.location.abovebar, /*style*/ rt.shape.square, /*color*/ BX_ENTRY_COLOR, /*size*/ rt.size.tiny);

  rt.state['BX_CONFIRM_LINE_STYLE'] = BX_CONFIRM_LINE_STYLE;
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
  rt.state['bx_boxDraw'] = bx_boxDraw;
  rt.state['bx_midLine'] = bx_midLine;
  rt.state['bx_confirmVL'] = bx_confirmVL;
  rt.state['bx_entryRetraced'] = bx_entryRetraced;
  rt.state['ab_lines'] = ab_lines;
  rt.state['ab_levels'] = ab_levels;
  rt.state['ab_supp'] = ab_supp;
  rt.state['id_h'] = id_h;
  rt.state['id_l'] = id_l;
  rt.state['lastH'] = lastH;
  rt.state['lastHB'] = lastHB;
  rt.state['lastHT'] = lastHT;
  rt.state['lastL'] = lastL;
  rt.state['lastLB'] = lastLB;
  rt.state['lastLT'] = lastLT;
  rt.state['anchorH'] = anchorH;
  rt.state['anchorHB'] = anchorHB;
  rt.state['anchorHT'] = anchorHT;
  rt.state['anchorL'] = anchorL;
  rt.state['anchorLB'] = anchorLB;
  rt.state['anchorLT'] = anchorLT;
  rt.state['deepestL'] = deepestL;
  rt.state['highestH'] = highestH;
  rt.state['pb_boxes'] = pb_boxes;
  rt.state['pb_tops'] = pb_tops;
  rt.state['pb_bots'] = pb_bots;
  rt.state['st_dir'] = st_dir;
  rt.state['st_swH'] = st_swH;
  rt.state['st_swHt'] = st_swHt;
  rt.state['st_swHbi'] = st_swHbi;
  rt.state['st_swL'] = st_swL;
  rt.state['st_swLt'] = st_swLt;
  rt.state['st_swLbi'] = st_swLbi;
  rt.state['st_swHprev'] = st_swHprev;
  rt.state['st_swLprev'] = st_swLprev;
  rt.state['st_pLbl'] = st_pLbl;
  rt.state['st_pLK'] = st_pLK;
  rt.state['st_pCls'] = st_pCls;
  rt.state['ids'] = ids;
  rt.state['st_clsH'] = st_clsH;
  rt.state['st_clsL'] = st_clsL;
  rt.state['st_deepL'] = st_deepL;
  rt.state['st_deepLt'] = st_deepLt;
  rt.state['st_deepH'] = st_deepH;
  rt.state['st_deepHt'] = st_deepHt;
  rt.state['sb_boxes'] = sb_boxes;
  rt.state['sb_tops'] = sb_tops;
  rt.state['sb_bots'] = sb_bots;
  rt.state['st_pBoxTop'] = st_pBoxTop;
  rt.state['st_pBoxBot'] = st_pBoxBot;
  rt.state['st_pBox'] = st_pBox;
}

export const PINE_SETTINGS: PineSettings = {"indicator": "ArpaBox Indicator", "inputs": [{"key": "▸ Box Engine::Enable", "var": "i_bxEnabled", "group": "▸ Box Engine", "title": "Enable", "type": "bool", "value": true, "default": true, "tooltip": ""}, {"key": "▸ Box Engine::Bar Limit", "var": "i_bxBarLimit", "group": "▸ Box Engine", "title": "Bar Limit", "type": "int", "value": 100, "default": 100, "min": 0, "max": 100000, "tooltip": ""}, {"key": "▸ Box Engine::Swing Lookback", "var": "i_bxLookback", "group": "▸ Box Engine", "title": "Swing Lookback", "type": "int", "value": 1, "default": 1, "min": 1, "max": 100, "tooltip": "Candles on each side for swing high/low detection. 1 = most sensitive"}, {"key": "▸ Box Engine::Confirm Ratio", "var": "i_bxConfirmRatio", "group": "▸ Box Engine", "title": "Confirm Ratio", "type": "float", "value": 0.5, "default": 0.5, "min": 0, "max": 1, "step": 0.05, "tooltip": "Proportion of the range that price must retrace to confirm (0.50 = 50%)"}, {"key": "▸ Box Engine::Building", "var": "BX_BUILD_COLOR", "group": "▸ Box Engine", "title": "Building", "type": "color", "value": "#0000007F", "default": "#0000007F", "tooltip": "Box under construction: a swing anchor was detected and the extreme can still expand with each new candle"}, {"key": "▸ Box Engine::Confirmed", "var": "BX_CONFIRM_COLOR", "group": "▸ Box Engine", "title": "Confirmed", "type": "color", "value": "#FFFFFF7F", "default": "#FFFFFF7F", "tooltip": "Confirmed box: price retraced at least the Confirm Ratio of the range. Valid consolidation zone, awaiting breakout"}, {"key": "▸ Box Engine::Broken", "var": "BX_BROKEN_COLOR", "group": "▸ Box Engine", "title": "Broken", "type": "color", "value": "#FFFFFF19", "default": "#FFFFFF19", "tooltip": "Broken box: a wick exceeded the top (break up) or pierced the bottom (break down). The box freezes"}, {"key": "▸ Box Engine::Confirm Lines", "var": "BX_CONFIRM_LINE_COLOR", "group": "▸ Box Engine", "title": "Confirm Lines", "type": "color", "value": "#FFFFFFFF", "default": "#FFFFFFFF", "tooltip": "Color for both the confirm ratio line and the vertical confirmation line"}, {"key": "▸ Box Engine::Show Entry Signals", "var": "i_bxShowEntries", "group": "▸ Box Engine", "title": "Show Entry Signals", "type": "bool", "value": true, "default": true, "tooltip": ""}, {"key": "▸ Box Engine::Entry Signal", "var": "BX_ENTRY_COLOR", "group": "▸ Box Engine", "title": "Entry Signal", "type": "color", "value": "#00FF00FF", "default": "#00FF00FF", "tooltip": "Color for entry signal icons"}, {"key": "▸ Moving Average::Enable MA", "var": "maEnabled", "group": "▸ Moving Average", "title": "Enable MA", "type": "bool", "value": true, "default": true, "tooltip": "Toggle the Moving Average overlay on/off"}, {"key": "▸ Moving Average::MA Length", "var": "maLength", "group": "▸ Moving Average", "title": "MA Length", "type": "int", "value": 500, "default": 500, "min": 1, "tooltip": "Number of bars used to calculate the SMA. Default 500 for macro trend filtering"}, {"key": "▸ Pivot Engine::Swing Lookback", "var": "pv_i_lookback", "group": "▸ Pivot Engine", "title": "Swing Lookback", "type": "int", "value": 1, "default": 1, "min": 1, "tooltip": "Bars on each side to confirm pivot"}, {"key": "▸ Pivot Engine::Show Raw Pivots", "var": "i_showRaw", "group": "▸ Pivot Engine", "title": "Show Raw Pivots", "type": "bool", "value": false, "default": false, "tooltip": "▲▼ triangles at each detected swing"}, {"key": "▸ Pivot Engine::Raw Pivots", "var": "COL_RAW", "group": "▸ Pivot Engine", "title": "Raw Pivots", "type": "color", "value": "#FFFF00CC", "default": "#FFFF00CC"}, {"key": "▸ Pivot Engine::Show Pivot IDs", "var": "i_showIDs", "group": "▸ Pivot Engine", "title": "Show Pivot IDs", "type": "bool", "value": false, "default": false, "tooltip": "Sequential labels H1,H2… / L1,L2…"}, {"key": "▸ Pivot Engine::Show AB Lines", "var": "i_showAB", "group": "▸ Pivot Engine", "title": "Show AB Lines", "type": "bool", "value": false, "default": false, "tooltip": "Horizontal lines from each pivot until price breaks them"}, {"key": "▸ Pivot Engine::Active", "var": "COL_AB_ACTIVE", "group": "▸ Pivot Engine", "title": "Active", "type": "color", "value": "#FFFF007F", "default": "#FFFF007F"}, {"key": "▸ Pivot Engine::Broken", "var": "COL_AB_BROKEN", "group": "▸ Pivot Engine", "title": "Broken", "type": "color", "value": "#FFFFFF33", "default": "#FFFFFF33"}, {"key": "▸ Pivot Engine::Show Links", "var": "i_showLinks", "group": "▸ Pivot Engine", "title": "Show Links", "type": "bool", "value": false, "default": false, "tooltip": "Diagonal lines between opposite pivots"}, {"key": "▸ Pivot Engine::Normal (orange)", "var": "COL_LINK", "group": "▸ Pivot Engine", "title": "Normal (orange)", "type": "color", "value": "#FFA600CC", "default": "#FFA600CC"}, {"key": "▸ Pivot Engine::Inverted H<L (green)", "var": "COL_LINK_INV_H", "group": "▸ Pivot Engine", "title": "Inverted H<L (green)", "type": "color", "value": "#00FF00CC", "default": "#00FF00CC"}, {"key": "▸ Pivot Engine::Inverted L>H (red)", "var": "COL_LINK_INV_L", "group": "▸ Pivot Engine", "title": "Inverted L>H (red)", "type": "color", "value": "#FF0000CC", "default": "#FF0000CC"}, {"key": "▸ Pivot Engine::Anchor (blue)", "var": "COL_LINK_WHITE", "group": "▸ Pivot Engine", "title": "Anchor (blue)", "type": "color", "value": "#0000FFCC", "default": "#0000FFCC"}, {"key": "▸ Pivot Engine::No record (gray)", "var": "COL_LINK_GRAY", "group": "▸ Pivot Engine", "title": "No record (gray)", "type": "color", "value": "#808080CC", "default": "#808080CC"}, {"key": "▸ Pivot Engine::Show Boxes", "var": "pv_i_showBoxes", "group": "▸ Pivot Engine", "title": "Show Boxes", "type": "bool", "value": false, "default": false, "tooltip": "Boxes between H↔L pivots"}, {"key": "▸ Pivot Engine::Normal Border", "var": "COL_PB_BRD", "group": "▸ Pivot Engine", "title": "Normal Border", "type": "color", "value": "#FFFF00B2", "default": "#FFFF00B2"}, {"key": "▸ Pivot Engine::Normal Fill", "var": "COL_PB_BG", "group": "▸ Pivot Engine", "title": "Normal Fill", "type": "color", "value": "#FFFF0019", "default": "#FFFF0019"}, {"key": "▸ Pivot Engine::Anchor Border", "var": "COL_PB_BLUE_BRD", "group": "▸ Pivot Engine", "title": "Anchor Border", "type": "color", "value": "#0000FFB2", "default": "#0000FFB2"}, {"key": "▸ Pivot Engine::Anchor Fill", "var": "COL_PB_BLUE_BG", "group": "▸ Pivot Engine", "title": "Anchor Fill", "type": "color", "value": "#0000FF19", "default": "#0000FF19"}, {"key": "▸ Structure Engine::Swing Lookback", "var": "st_i_lookback", "group": "▸ Structure Engine", "title": "Swing Lookback", "type": "int", "value": 1, "default": 1, "min": 1, "max": 50, "tooltip": "Bars on each side to confirm pivot"}, {"key": "▸ Structure Engine::Show Links", "var": "i_showLK", "group": "▸ Structure Engine", "title": "Show Links", "type": "bool", "value": false, "default": false}, {"key": "▸ Structure Engine::HH — Bullish breakout", "var": "COL_HH", "group": "▸ Structure Engine", "title": "HH — Bullish breakout", "type": "color", "value": "#00FF00CC", "default": "#00FF00CC"}, {"key": "▸ Structure Engine::HL — Bullish retrace", "var": "COL_HL", "group": "▸ Structure Engine", "title": "HL — Bullish retrace", "type": "color", "value": "#008080CC", "default": "#008080CC"}, {"key": "▸ Structure Engine::LH — Bearish retrace", "var": "COL_LH", "group": "▸ Structure Engine", "title": "LH — Bearish retrace", "type": "color", "value": "#FFA500CC", "default": "#FFA500CC"}, {"key": "▸ Structure Engine::LL — Bearish breakout", "var": "COL_LL", "group": "▸ Structure Engine", "title": "LL — Bearish breakout", "type": "color", "value": "#FF0000CC", "default": "#FF0000CC"}, {"key": "▸ Structure Engine::Initial (no ref)", "var": "COL_INIT", "group": "▸ Structure Engine", "title": "Initial (no ref)", "type": "color", "value": "#80808099", "default": "#80808099"}, {"key": "▸ Structure Engine::Show Labels", "var": "i_showLabels", "group": "▸ Structure Engine", "title": "Show Labels", "type": "bool", "value": false, "default": false}, {"key": "▸ Structure Engine::Show Boxes", "var": "st_i_showBoxes", "group": "▸ Structure Engine", "title": "Show Boxes", "type": "bool", "value": false, "default": false}, {"key": "▸ Structure Engine::Box retrace mode", "var": "i_bxRetrace", "group": "▸ Structure Engine", "title": "Box retrace mode", "type": "string", "value": "Latest", "default": "Latest", "options": ["Latest", "Deepest"], "tooltip": "'Latest' uses the last LL/HH. 'Deepest' uses the most extreme LL/HH of the leg."}, {"key": "▸ Structure Engine::Bull (LL→HH) Border", "var": "COL_BULL_BRD", "group": "▸ Structure Engine", "title": "Bull (LL→HH) Border", "type": "color", "value": "#00FF00B2", "default": "#00FF00B2"}, {"key": "▸ Structure Engine::Bull (LL→HH) Fill", "var": "COL_BULL_BG", "group": "▸ Structure Engine", "title": "Bull (LL→HH) Fill", "type": "color", "value": "#00FF001E", "default": "#00FF001E"}, {"key": "▸ Structure Engine::Bear (HH→LL) Border", "var": "COL_BEAR_BRD", "group": "▸ Structure Engine", "title": "Bear (HH→LL) Border", "type": "color", "value": "#FF0000B2", "default": "#FF0000B2"}, {"key": "▸ Structure Engine::Bear (HH→LL) Fill", "var": "COL_BEAR_BG", "group": "▸ Structure Engine", "title": "Bear (HH→LL) Fill", "type": "color", "value": "#FF00001E", "default": "#FF00001E"}], "styles": [{"key": "BX_CONFIRM_LINE_STYLE", "name": "Box Confirm Line Style", "type": "string", "value": "solid", "default": "solid"}]};

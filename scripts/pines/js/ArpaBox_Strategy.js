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

function calcQty(rt, entryPrice, slPrice) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let i_riskPct = rt.state['i_riskPct'];
  let riskAmount = _mul(rt.strategy.equity, _div(i_riskPct, 100));
  let slDist = pineMath.abs(_sub(entryPrice, slPrice));
  return (_cmp(slDist, 0, '>') ? _div(riskAmount, slDist) : null);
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
  if (rt.state['trade_entry'] === undefined) {
    rt.state['trade_entry'] = null;
  }
  let trade_entry = rt.state['trade_entry'];
  if (rt.state['trade_sl'] === undefined) {
    rt.state['trade_sl'] = null;
  }
  let trade_sl = rt.state['trade_sl'];
  if (rt.state['dailyTrades'] === undefined) {
    rt.state['dailyTrades'] = 0;
  }
  let dailyTrades = rt.state['dailyTrades'];
  if (rt.state['sig_pendingA'] === undefined) {
    rt.state['sig_pendingA'] = false;
  }
  let sig_pendingA = rt.state['sig_pendingA'];
  if (rt.state['sig_pendingB'] === undefined) {
    rt.state['sig_pendingB'] = false;
  }
  let sig_pendingB = rt.state['sig_pendingB'];
  if (rt.state['sig_entry'] === undefined) {
    rt.state['sig_entry'] = null;
  }
  let sig_entry = rt.state['sig_entry'];
  if (rt.state['sig_sl'] === undefined) {
    rt.state['sig_sl'] = null;
  }
  let sig_sl = rt.state['sig_sl'];
  if (rt.state['sig_dir'] === undefined) {
    rt.state['sig_dir'] = 0;
  }
  let sig_dir = rt.state['sig_dir'];
  if (rt.state['sig_entry618'] === undefined) {
    rt.state['sig_entry618'] = null;
  }
  let sig_entry618 = rt.state['sig_entry618'];
  if (rt.state['sig_entry764'] === undefined) {
    rt.state['sig_entry764'] = null;
  }
  let sig_entry764 = rt.state['sig_entry764'];
  if (rt.state['bx_fib50'] === undefined) {
    rt.state['bx_fib50'] = null;
  }
  let bx_fib50 = rt.state['bx_fib50'];
  if (rt.state['bx_fib618'] === undefined) {
    rt.state['bx_fib618'] = null;
  }
  let bx_fib618 = rt.state['bx_fib618'];
  if (rt.state['bx_fib764'] === undefined) {
    rt.state['bx_fib764'] = null;
  }
  let bx_fib764 = rt.state['bx_fib764'];
  if (rt.state['bx_boxDraw'] === undefined) {
    rt.state['bx_boxDraw'] = null;
  }
  let bx_boxDraw = rt.state['bx_boxDraw'];
  if (rt.state['bx_midLine'] === undefined) {
    rt.state['bx_midLine'] = null;
  }
  let bx_midLine = rt.state['bx_midLine'];
  if (rt.state['bx_fibLine50'] === undefined) {
    rt.state['bx_fibLine50'] = null;
  }
  let bx_fibLine50 = rt.state['bx_fibLine50'];
  if (rt.state['bx_fibLine618'] === undefined) {
    rt.state['bx_fibLine618'] = null;
  }
  let bx_fibLine618 = rt.state['bx_fibLine618'];
  if (rt.state['bx_fibLine764'] === undefined) {
    rt.state['bx_fibLine764'] = null;
  }
  let bx_fibLine764 = rt.state['bx_fibLine764'];

  let GRP_BOX = '▸ Box Engine';
  rt.state['GRP_BOX'] = GRP_BOX;
  let i_bxLookback = rt.inputInt(20, 'Swing Lookback', 1, 20, undefined, undefined, undefined, GRP_BOX);
  rt.state['i_bxLookback'] = i_bxLookback;
  let i_bxConfirmRatio = rt.inputFloat(0.5, 'Confirm Ratio', 0.1, 0.9, 0.05, undefined, undefined, GRP_BOX);
  rt.state['i_bxConfirmRatio'] = i_bxConfirmRatio;
  let XC_GRP_RISK = '▸ Risk Management';
  rt.state['XC_GRP_RISK'] = XC_GRP_RISK;
  let i_riskPct = rt.inputFloat(1, 'Risk % per trade', 0.1, 5, 0.1, undefined, undefined, XC_GRP_RISK);
  rt.state['i_riskPct'] = i_riskPct;
  let GRP_FIL = '▸ Filters';
  rt.state['GRP_FIL'] = GRP_FIL;
  let i_useMaFilter = rt.inputBool(false, 'MA500 Filter', undefined, undefined, GRP_FIL);
  rt.state['i_useMaFilter'] = i_useMaFilter;
  let i_maLength = rt.inputInt(500, 'MA Length', 50, undefined, undefined, undefined, undefined, GRP_FIL);
  rt.state['i_maLength'] = i_maLength;
  let i_useSession = rt.inputBool(false, 'Session Filter', 'Only trade during London (09-10 UTC) and NY (15:30-16:30 UTC)', undefined, GRP_FIL);
  rt.state['i_useSession'] = i_useSession;
  let i_sessionLon = rt.inputSession('0900-1000', 'London Session', undefined, undefined, undefined, GRP_FIL);
  rt.state['i_sessionLon'] = i_sessionLon;
  let i_sessionNY = rt.inputSession('1530-1630', 'New York Session', undefined, undefined, undefined, GRP_FIL);
  rt.state['i_sessionNY'] = i_sessionNY;
  let FL_GRP_RISK = '▸ Risk Management';
  rt.state['FL_GRP_RISK'] = FL_GRP_RISK;
  let i_maxTrades = rt.inputInt(10, 'Max trades/day', 1, 10, undefined, undefined, undefined, FL_GRP_RISK);
  rt.state['i_maxTrades'] = i_maxTrades;
  let RS_GRP_RISK = '▸ Risk Management';
  rt.state['RS_GRP_RISK'] = RS_GRP_RISK;
  let i_useBE = rt.inputBool(true, 'Move SL to Breakeven', 'Move SL to entry when P&L > 0', undefined, RS_GRP_RISK);
  rt.state['i_useBE'] = i_useBE;
  let i_useTrail = rt.inputBool(true, 'Box Trailing', 'Trail SL to extreme of new confirmed box', undefined, RS_GRP_RISK);
  rt.state['i_useTrail'] = i_useTrail;
  if ((rt.strategy.position_size !== 0)) {
    if ((i_useBE && (!isNa(trade_entry)))) {
      if (((_cmp(rt.strategy.position_size, 0, '>') && _cmp(close, trade_entry, '>')) && _cmp(trade_sl, trade_entry, '<'))) {
        trade_sl = trade_entry;
        rt.strategy.exit('SL_BE', undefined, undefined, undefined, undefined, undefined, undefined, trade_entry);
      }
       else if (((_cmp(rt.strategy.position_size, 0, '<') && _cmp(close, trade_entry, '<')) && _cmp(trade_sl, trade_entry, '>'))) {
        trade_sl = trade_entry;
        rt.strategy.exit('SL_BE', undefined, undefined, undefined, undefined, undefined, undefined, trade_entry);
      }
    }
    if ((i_useTrail && (bx_phase === PHASE_CONFIRMED))) {
      if ((_cmp(rt.strategy.position_size, 0, '>') && _cmp(bx_bottom, trade_sl, '>'))) {
        trade_sl = bx_bottom;
        rt.strategy.exit('SL_Trail', undefined, undefined, undefined, undefined, undefined, undefined, bx_bottom);
      }
       else if ((_cmp(rt.strategy.position_size, 0, '<') && _cmp(bx_top, trade_sl, '<'))) {
        trade_sl = bx_top;
        rt.strategy.exit('SL_Trail', undefined, undefined, undefined, undefined, undefined, undefined, bx_top);
      }
    }
  }
  if ((rt.strategy.position_size === 0)) {
    trade_entry = null;
    trade_sl = null;
  }
  let GRP_SIG = '▸ Signals';
  rt.state['GRP_SIG'] = GRP_SIG;
  let i_sigA = rt.inputBool(true, 'Signal A — 50% Retracement', 'Entry when price retraces to 50% of confirmed box with rejection', undefined, GRP_SIG);
  rt.state['i_sigA'] = i_sigA;
  let i_sigB = rt.inputBool(false, 'Signal B — Breakout + MA500', 'Entry on box extreme breakout + MA500 cross', undefined, GRP_SIG);
  rt.state['i_sigB'] = i_sigB;
  let i_fragmented = rt.inputBool(false, 'Fragmented Entries (Fib)', 'Splits entry into 3 orders: 0.5, 0.618, 0.764', undefined, GRP_SIG);
  rt.state['i_fragmented'] = i_fragmented;
  let GRP_VIS = '▸ Visual';
  rt.state['GRP_VIS'] = GRP_VIS;
  let i_showBoxes = rt.inputBool(false, 'Show Boxes', undefined, undefined, GRP_VIS);
  rt.state['i_showBoxes'] = i_showBoxes;
  let i_showMA = rt.inputBool(false, 'Show MA500', undefined, undefined, GRP_VIS);
  rt.state['i_showMA'] = i_showMA;
  let i_showFib = rt.inputBool(false, 'Show Fib Levels', undefined, undefined, GRP_VIS);
  rt.state['i_showFib'] = i_showFib;
  if (barstate.isconfirmed) {
    bxBreak = 0;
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
        bx_barsSince = 0;
        bx_locked = false;
        bx_retrace = null;
        bx_retraceIdx = null;
        bx_bottom = bx_aP;
        bx_top = bx_aP;
        bx_extreme = bx_aP;
        bx_extremeIdx = bx_aI;
        bx_confirmLvl = calcConfirmLevel(rt, bx_aP, bx_aP, DIR_UP, i_bxConfirmRatio);
      }
       else if ((bxFoundHigh && (!bxFoundLow))) {
        let bx_aP = rt.seriesGet(high, i_bxLookback);
        let bx_aI = rt.seriesGet(time, i_bxLookback);
        bx_phase = PHASE_BUILDING;
        bx_dir = DIR_DOWN;
        bx_anchor = bx_aP;
        bx_startIdx = bx_aI;
        bx_barsSince = 0;
        bx_locked = false;
        bx_retrace = null;
        bx_retraceIdx = null;
        bx_top = bx_aP;
        bx_bottom = bx_aP;
        bx_extreme = bx_aP;
        bx_extremeIdx = bx_aI;
        bx_confirmLvl = calcConfirmLevel(rt, bx_aP, bx_aP, DIR_DOWN, i_bxConfirmRatio);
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
            bx_bottom = bx_rP;
            bx_top = _scalar(high);
            bx_extreme = _scalar(high);
            bx_extremeIdx = _scalar(time);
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
            bx_top = bx_rP;
            bx_bottom = _scalar(low);
            bx_extreme = _scalar(low);
            bx_extremeIdx = _scalar(time);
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
            bx_top = bx_top;
            bx_bottom = _scalar(low);
            bx_extreme = _scalar(low);
            bx_extremeIdx = _scalar(time);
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
  if ((sig_pendingA && barstate.isconfirmed)) {
    let xc_qty = calcQty(rt, sig_entry, sig_sl);
    if (((!isNa(xc_qty)) && _cmp(xc_qty, 0, '>'))) {
      if ((sig_dir === DIR_UP)) {
        if (i_fragmented) {
          let xc_qty3 = _div(xc_qty, 3);
          rt.strategy.entry('SigA_50', rt.strategy.long, undefined, sig_entry, /*xc_qty*/ xc_qty3);
          rt.strategy.entry('SigA_618', rt.strategy.long, undefined, sig_entry618, /*xc_qty*/ xc_qty3);
          rt.strategy.entry('SigA_764', rt.strategy.long, undefined, sig_entry764, /*xc_qty*/ xc_qty3);
        }
         else {
          rt.strategy.entry('SigA', rt.strategy.long, /*xc_qty*/ xc_qty);
        }
        trade_entry = sig_entry;
        trade_sl = sig_sl;
        rt.strategy.exit('SL_A', (i_fragmented ? 'SigA_50' : 'SigA'), undefined, undefined, undefined, undefined, undefined, sig_sl);
        if (i_fragmented) {
          rt.strategy.exit('SL_A618', 'SigA_618', undefined, undefined, undefined, undefined, undefined, sig_sl);
          rt.strategy.exit('SL_A764', 'SigA_764', undefined, undefined, undefined, undefined, undefined, sig_sl);
        }
      }
       else {
        if (i_fragmented) {
          let xc_qty3 = _div(xc_qty, 3);
          rt.strategy.entry('SigA_50', rt.strategy.short, undefined, sig_entry, /*xc_qty*/ xc_qty3);
          rt.strategy.entry('SigA_618', rt.strategy.short, undefined, sig_entry618, /*xc_qty*/ xc_qty3);
          rt.strategy.entry('SigA_764', rt.strategy.short, undefined, sig_entry764, /*xc_qty*/ xc_qty3);
        }
         else {
          rt.strategy.entry('SigA', rt.strategy.short, /*xc_qty*/ xc_qty);
        }
        trade_entry = sig_entry;
        trade_sl = sig_sl;
        rt.strategy.exit('SL_A', (i_fragmented ? 'SigA_50' : 'SigA'), undefined, undefined, undefined, undefined, undefined, sig_sl);
        if (i_fragmented) {
          rt.strategy.exit('SL_A618', 'SigA_618', undefined, undefined, undefined, undefined, undefined, sig_sl);
          rt.strategy.exit('SL_A764', 'SigA_764', undefined, undefined, undefined, undefined, undefined, sig_sl);
        }
      }
      dailyTrades += 1;
      sig_pendingA = false;
    }
  }
  if ((sig_pendingB && barstate.isconfirmed)) {
    let xc_qty = calcQty(rt, sig_entry, sig_sl);
    if (((!isNa(xc_qty)) && _cmp(xc_qty, 0, '>'))) {
      if ((sig_dir === DIR_UP)) {
        rt.strategy.entry('SigB', rt.strategy.long, /*xc_qty*/ xc_qty);
        trade_entry = sig_entry;
        trade_sl = sig_sl;
        rt.strategy.exit('SL_B', 'SigB', undefined, undefined, undefined, undefined, undefined, sig_sl);
      }
       else {
        rt.strategy.entry('SigB', rt.strategy.short, /*xc_qty*/ xc_qty);
        trade_entry = sig_entry;
        trade_sl = sig_sl;
        rt.strategy.exit('SL_B', 'SigB', undefined, undefined, undefined, undefined, undefined, sig_sl);
      }
      dailyTrades += 1;
      sig_pendingB = false;
    }
  }
  let ma500 = ta.sma(close, i_maLength);
  rt.state['ma500'] = ma500;
  let maBullish = ((!i_useMaFilter) || _cmp(close, ma500, '>'));
  rt.state['maBullish'] = maBullish;
  let maBearish = ((!i_useMaFilter) || _cmp(close, ma500, '<'));
  rt.state['maBearish'] = maBearish;
  let inLondon = rt.timeFunc(rt.timeframe.period, i_sessionLon, 'UTC');
  rt.state['inLondon'] = inLondon;
  let inNY = rt.timeFunc(rt.timeframe.period, i_sessionNY, 'UTC');
  rt.state['inNY'] = inNY;
  let inSession = ((!i_useSession) || (_cmp(inLondon, 0, '>') || _cmp(inNY, 0, '>')));
  rt.state['inSession'] = inSession;
  let isNewDay = (rt.taChange(rt.timeFunc('D')) !== 0);
  rt.state['isNewDay'] = isNewDay;
  if (isNewDay) {
    dailyTrades = 0;
  }
  let canTrade = _cmp(dailyTrades, i_maxTrades, '<');
  rt.state['canTrade'] = canTrade;
  if ((barstate.isconfirmed && (bx_phase === PHASE_CONFIRMED))) {
    if ((((i_sigA && (rt.strategy.position_size === 0)) && canTrade) && inSession)) {
      const [f50, f618, f764] = updateFibLevels(rt, bx_top, bx_bottom, bx_dir);
      bx_fib50 = f50;
      bx_fib618 = f618;
      bx_fib764 = f764;
      if (((bx_dir === DIR_UP) && maBullish)) {
        let sg_touchedZone = (_cmp(low, f50, '<=') && _cmp(close, f50, '>'));
        let sg_rejected = (isRejectionCandle(rt, DIR_UP) || (_cmp(close, open, '>') && _cmp(close, f50, '>')));
        if ((sg_touchedZone && sg_rejected)) {
          sig_pendingA = true;
          sig_dir = DIR_UP;
          if (i_fragmented) {
            sig_entry = f50;
            sig_entry618 = f618;
            sig_entry764 = f764;
          }
           else {
            sig_entry = f50;
          }
          sig_sl = bx_bottom;
        }
      }
       else if (((bx_dir === DIR_DOWN) && maBearish)) {
        let sg_touchedZone = (_cmp(high, f50, '>=') && _cmp(close, f50, '<'));
        let sg_rejected = (isRejectionCandle(rt, DIR_DOWN) || (_cmp(close, open, '<') && _cmp(close, f50, '<')));
        if ((sg_touchedZone && sg_rejected)) {
          sig_pendingA = true;
          sig_dir = DIR_DOWN;
          if (i_fragmented) {
            sig_entry = f50;
            sig_entry618 = f618;
            sig_entry764 = f764;
          }
           else {
            sig_entry = f50;
          }
          sig_sl = bx_top;
        }
      }
    }
    if (((((i_sigB && (bxBreak === 1)) && (rt.strategy.position_size === 0)) && canTrade) && inSession)) {
      if (((bx_dir === DIR_UP) && maBullish)) {
        sig_pendingB = true;
        sig_dir = DIR_UP;
        sig_entry = _scalar(close);
        sig_sl = bx_bottom;
      }
       else if (((bx_dir === DIR_DOWN) && maBearish)) {
        sig_pendingB = true;
        sig_dir = DIR_DOWN;
        sig_entry = _scalar(close);
        sig_sl = bx_top;
      }
    }
  }
  if ((barstate.isconfirmed && (bxBreak !== 0))) {
    sig_pendingA = false;
  }
  if (((barstate.isconfirmed && sig_pendingA) && (!isNa(bx_fib764)))) {
    if (((sig_dir === DIR_UP) && _cmp(close, bx_fib764, '<'))) {
      sig_pendingA = false;
    }
     else if (((sig_dir === DIR_DOWN) && _cmp(close, bx_fib764, '>'))) {
      sig_pendingA = false;
    }
  }
  if ((bxBreak !== 0)) {
    if ((!isNa(bx_boxDraw))) {
      rt.boxSetBgcolor(bx_boxDraw, color.new(color.gray, 80));
      rt.boxSetBorderColor(bx_boxDraw, color.new(color.gray, 40));
    }
    bx_boxDraw = null;
    bx_midLine = null;
    rt.lineDelete(bx_fibLine50);
    rt.lineDelete(bx_fibLine618);
    rt.lineDelete(bx_fibLine764);
    bx_fibLine50 = null;
    bx_fibLine618 = null;
    bx_fibLine764 = null;
  }
  if ((i_showBoxes && (bx_phase !== PHASE_NONE))) {
    let bxCol = ((bx_phase === PHASE_BUILDING) ? color.new(color.purple, 75) : color.new(color.blue, 70));
    let bxBrd = ((bx_phase === PHASE_BUILDING) ? color.new(color.purple, 30) : color.new(color.blue, 20));
    if ((!isNa(bx_boxDraw))) {
      rt.boxSetRight(bx_boxDraw, time);
      rt.boxSetTop(bx_boxDraw, bx_top);
      rt.boxSetBottom(bx_boxDraw, bx_bottom);
      rt.boxSetBgcolor(bx_boxDraw, bxCol);
      rt.boxSetBorderColor(bx_boxDraw, bxBrd);
    }
     else {
      bx_boxDraw = rt.boxNew(bx_startIdx, bx_top, time, bx_bottom, bxBrd, bxCol, 1, undefined, undefined, undefined, rt.xloc.bar_time);
    }
    let bxMid = _add(bx_bottom, _mul(_sub(bx_top, bx_bottom), 0.5));
    if ((!isNa(bx_midLine))) {
      rt.lineSetXy1(bx_midLine, bx_startIdx, bxMid);
      rt.lineSetXy2(bx_midLine, time, bxMid);
    }
     else {
      bx_midLine = rt.lineNew(bx_startIdx, bxMid, time, bxMid, color.new(color.yellow, 30), 1, lineStyle.style_dashed, undefined, rt.xloc.bar_time);
    }
  }
  if ((i_showFib && (bx_phase === PHASE_CONFIRMED))) {
    const [f50, f618, f764] = updateFibLevels(rt, bx_top, bx_bottom, bx_dir);
    let fibCol = color.new(color.orange, 40);
    if ((!isNa(bx_fibLine50))) {
      rt.lineSetXy1(bx_fibLine50, bx_startIdx, f50);
      rt.lineSetXy2(bx_fibLine50, time, f50);
      rt.lineSetXy1(bx_fibLine618, bx_startIdx, f618);
      rt.lineSetXy2(bx_fibLine618, time, f618);
      rt.lineSetXy1(bx_fibLine764, bx_startIdx, f764);
      rt.lineSetXy2(bx_fibLine764, time, f764);
    }
     else {
      bx_fibLine50 = rt.lineNew(bx_startIdx, f50, time, f50, fibCol, 1, lineStyle.style_dotted, undefined, rt.xloc.bar_time);
      bx_fibLine618 = rt.lineNew(bx_startIdx, f618, time, f618, fibCol, 1, lineStyle.style_dotted, undefined, rt.xloc.bar_time);
      bx_fibLine764 = rt.lineNew(bx_startIdx, f764, time, f764, fibCol, 1, lineStyle.style_dotted, undefined, rt.xloc.bar_time);
    }
  }
  if (((bx_phase !== PHASE_NONE) && (!isNa(bx_boxDraw)))) {
    let bxLiveTop = ((bx_dir === DIR_UP) ? pineMath.max(bx_top, high) : bx_top);
    let bxLiveBottom = ((bx_dir === DIR_DOWN) ? pineMath.min(bx_bottom, low) : bx_bottom);
    rt.boxSetRight(bx_boxDraw, time);
    rt.boxSetTop(bx_boxDraw, bxLiveTop);
    rt.boxSetBottom(bx_boxDraw, bxLiveBottom);
    if ((!isNa(bx_midLine))) {
      let bxLiveMid = _add(bxLiveBottom, _mul(_sub(bxLiveTop, bxLiveBottom), 0.5));
      rt.lineSetXy1(bx_midLine, bx_startIdx, bxLiveMid);
      rt.lineSetXy2(bx_midLine, time, bxLiveMid);
    }
  }
  rt.plot((i_showMA ? ma500 : null), 'MA500', color.new('#ffffff', 0), 4);
  rt.plotshape((sig_pendingA && (sig_dir === DIR_UP)), 'Sig A Long', rt.shape.labelup, rt.location.belowbar, color.new(color.teal, 20), undefined, 'A', color.white, undefined, rt.size.small);
  rt.plotshape((sig_pendingA && (sig_dir === DIR_DOWN)), 'Sig A Short', rt.shape.labeldown, rt.location.abovebar, color.new(color.red, 20), undefined, 'A', color.white, undefined, rt.size.small);
  rt.plotshape((sig_pendingB && (sig_dir === DIR_UP)), 'Sig B Long', rt.shape.labelup, rt.location.belowbar, color.new(color.teal, 40), undefined, 'B', color.white, undefined, rt.size.small);
  rt.plotshape((sig_pendingB && (sig_dir === DIR_DOWN)), 'Sig B Short', rt.shape.labeldown, rt.location.abovebar, color.new(color.red, 40), undefined, 'B', color.white, undefined, rt.size.small);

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
  rt.state['trade_entry'] = trade_entry;
  rt.state['trade_sl'] = trade_sl;
  rt.state['dailyTrades'] = dailyTrades;
  rt.state['sig_pendingA'] = sig_pendingA;
  rt.state['sig_pendingB'] = sig_pendingB;
  rt.state['sig_entry'] = sig_entry;
  rt.state['sig_sl'] = sig_sl;
  rt.state['sig_dir'] = sig_dir;
  rt.state['sig_entry618'] = sig_entry618;
  rt.state['sig_entry764'] = sig_entry764;
  rt.state['bx_fib50'] = bx_fib50;
  rt.state['bx_fib618'] = bx_fib618;
  rt.state['bx_fib764'] = bx_fib764;
  rt.state['bx_boxDraw'] = bx_boxDraw;
  rt.state['bx_midLine'] = bx_midLine;
  rt.state['bx_fibLine50'] = bx_fibLine50;
  rt.state['bx_fibLine618'] = bx_fibLine618;
  rt.state['bx_fibLine764'] = bx_fibLine764;
}

const PINE_SETTINGS = {"strategy":"ArpaBox Strategy","inputs":[{"key":"▸ Box Engine::Swing Lookback","title":"Swing Lookback","group":"▸ Box Engine","type":"int","defval":20,"value":20,"minval":"1","maxval":"20"},{"key":"▸ Box Engine::Confirm Ratio","title":"Confirm Ratio","group":"▸ Box Engine","type":"float","defval":0.5,"value":0.5,"minval":"0.10","maxval":"0.90","step":"0.05"},{"key":"▸ Risk Management::Risk % per trade","title":"Risk % per trade","group":"▸ Risk Management","type":"float","defval":1,"value":1,"minval":"0.1","maxval":"5.0","step":"0.1"},{"key":"▸ Filters::MA500 Filter","title":"MA500 Filter","group":"▸ Filters","type":"bool","defval":false,"value":false},{"key":"▸ Filters::MA Length","title":"MA Length","group":"▸ Filters","type":"int","defval":500,"value":500,"minval":"50"},{"key":"▸ Filters::Session Filter","title":"Session Filter","group":"▸ Filters","type":"bool","defval":false,"value":false,"tooltip":"Only trade during London (09-10 UTC) and NY (15:30-16:30 UTC)"},{"key":"▸ Risk Management::Max trades/day","title":"Max trades/day","group":"▸ Risk Management","type":"int","defval":10,"value":10,"minval":"1","maxval":"10"},{"key":"▸ Risk Management::Move SL to Breakeven","title":"Move SL to Breakeven","group":"▸ Risk Management","type":"bool","defval":true,"value":true,"tooltip":"Move SL to entry when P&L > 0"},{"key":"▸ Risk Management::Box Trailing","title":"Box Trailing","group":"▸ Risk Management","type":"bool","defval":true,"value":true,"tooltip":"Trail SL to extreme of new confirmed box"},{"key":"▸ Signals::Signal A — 50% Retracement","title":"Signal A — 50% Retracement","group":"▸ Signals","type":"bool","defval":true,"value":true,"tooltip":"Entry when price retraces to 50% of confirmed box with rejection"},{"key":"▸ Signals::Signal B — Breakout + MA500","title":"Signal B — Breakout + MA500","group":"▸ Signals","type":"bool","defval":false,"value":false,"tooltip":"Entry on box extreme breakout + MA500 cross"},{"key":"▸ Signals::Fragmented Entries (Fib)","title":"Fragmented Entries (Fib)","group":"▸ Signals","type":"bool","defval":false,"value":false},{"key":"▸ Visual::Show Boxes","title":"Show Boxes","group":"▸ Visual","type":"bool","defval":false,"value":false},{"key":"▸ Visual::Show MA500","title":"Show MA500","group":"▸ Visual","type":"bool","defval":false,"value":false},{"key":"▸ Visual::Show Fib Levels","title":"Show Fib Levels","group":"▸ Visual","type":"bool","defval":false,"value":false}],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS };
module.exports.PINE_DECL_KIND = "strategy";

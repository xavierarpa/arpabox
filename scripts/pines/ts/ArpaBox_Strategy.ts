// Auto-generated from Pine Script v5 by pine2ts.
// Do not edit — regenerate from the .pine source.

import {
  PineRuntime, Series, PineFloat, PineColor, PineSettings,
  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum,
  strTostring, str, format, ta, color, pineMath, array,
  barstate, timeframe, Strategy,
  line as lineStyle, label as labelStyle,
} from './pine-runtime';

function isSwingLow(rt: PineRuntime, lb: PineFloat): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let result: any = false;
  if (_cmp(bar_index, _mul(lb, 2), '>=')) {
    let pivotLow: any = rt.seriesGet(low, lb);
    let isLowest: any = true;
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

function isSwingHigh(rt: PineRuntime, lb: PineFloat): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let result: any = false;
  if (_cmp(bar_index, _mul(lb, 2), '>=')) {
    let pivotHigh: any = rt.seriesGet(high, lb);
    let isHighest: any = true;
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

function calcConfirmLevel(rt: PineRuntime, bTop: PineFloat, bBottom: PineFloat, dir: PineFloat, ratio: PineFloat): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let DIR_UP = rt.state['DIR_UP'] as any;
  let h: any = _sub(bTop, bBottom);
  return ((dir === DIR_UP) ? _sub(bTop, _mul(h, ratio)) : _add(bBottom, _mul(h, ratio)));
}

function isRejectionCandle(rt: PineRuntime, dir: PineFloat): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let DIR_UP = rt.state['DIR_UP'] as any;
  let body: any = pineMath.abs(_sub(close, open));
  let range_hl: any = _sub(high, low);
  if ((range_hl === 0)) {
    return false;
  }
   else {
    let bodyRatio: any = _div(body, range_hl);
    if ((dir === DIR_UP)) {
      let lowerWick: any = _sub(pineMath.min(open, close), low);
      return (_cmp(_div(lowerWick, range_hl), 0.5, '>') && _cmp(bodyRatio, 0.4, '<'));
    }
     else {
      let upperWick: any = _sub(high, pineMath.max(open, close));
      return (_cmp(_div(upperWick, range_hl), 0.5, '>') && _cmp(bodyRatio, 0.4, '<'));
    }
  }
}

function updateFibLevels(rt: PineRuntime): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let DIR_UP = rt.state['DIR_UP'] as any;
  let bx_bottom = rt.state['bx_bottom'] as any;
  let bx_dir = rt.state['bx_dir'] as any;
  let bx_top = rt.state['bx_top'] as any;
  let _h: any = _sub(bx_top, bx_bottom);
  let _f50: any = null;
  let _f618: any = null;
  let _f764: any = null;
  if ((bx_dir === DIR_UP)) {
    _f50 = _sub(bx_top, _mul(_h, 0.5));
    _f618 = _sub(bx_top, _mul(_h, 0.618));
    _f764 = _sub(bx_top, _mul(_h, 0.764));
  }
   else {
    _f50 = _add(bx_bottom, _mul(_h, 0.5));
    _f618 = _add(bx_bottom, _mul(_h, 0.618));
    _f764 = _add(bx_bottom, _mul(_h, 0.764));
  }
  return [_f50, _f618, _f764];
}

function calcQty(rt: PineRuntime, entryPrice: PineFloat, slPrice: PineFloat): any {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let i_riskPct = rt.state['i_riskPct'] as any;
  let riskAmount: any = _mul(rt.strategy.equity, _div(i_riskPct, 100.0));
  let slDist: any = pineMath.abs(_sub(entryPrice, slPrice));
  return (_cmp(slDist, 0, '>') ? _div(riskAmount, slDist) : null);
}

export function pineMain(rt: PineRuntime): void {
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
  if (rt.state['dailyTrades'] === undefined) {
    rt.state['dailyTrades'] = 0;
  }
  let dailyTrades = rt.state['dailyTrades'] as any;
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
  if (rt.state['bx_fib50'] === undefined) {
    rt.state['bx_fib50'] = null;
  }
  let bx_fib50 = rt.state['bx_fib50'] as any;
  if (rt.state['bx_fib618'] === undefined) {
    rt.state['bx_fib618'] = null;
  }
  let bx_fib618 = rt.state['bx_fib618'] as any;
  if (rt.state['bx_fib764'] === undefined) {
    rt.state['bx_fib764'] = null;
  }
  let bx_fib764 = rt.state['bx_fib764'] as any;
  if (rt.state['bx_fibLine50'] === undefined) {
    rt.state['bx_fibLine50'] = null;
  }
  let bx_fibLine50 = rt.state['bx_fibLine50'] as any;
  if (rt.state['bx_fibLine618'] === undefined) {
    rt.state['bx_fibLine618'] = null;
  }
  let bx_fibLine618 = rt.state['bx_fibLine618'] as any;
  if (rt.state['bx_fibLine764'] === undefined) {
    rt.state['bx_fibLine764'] = null;
  }
  let bx_fibLine764 = rt.state['bx_fibLine764'] as any;
  if (rt.state['sig_pendingA'] === undefined) {
    rt.state['sig_pendingA'] = false;
  }
  let sig_pendingA = rt.state['sig_pendingA'] as any;
  if (rt.state['sig_pendingB'] === undefined) {
    rt.state['sig_pendingB'] = false;
  }
  let sig_pendingB = rt.state['sig_pendingB'] as any;
  if (rt.state['sig_entry'] === undefined) {
    rt.state['sig_entry'] = null;
  }
  let sig_entry = rt.state['sig_entry'] as any;
  if (rt.state['sig_sl'] === undefined) {
    rt.state['sig_sl'] = null;
  }
  let sig_sl = rt.state['sig_sl'] as any;
  if (rt.state['sig_dir'] === undefined) {
    rt.state['sig_dir'] = 0;
  }
  let sig_dir = rt.state['sig_dir'] as any;
  if (rt.state['sig_entry618'] === undefined) {
    rt.state['sig_entry618'] = null;
  }
  let sig_entry618 = rt.state['sig_entry618'] as any;
  if (rt.state['sig_entry764'] === undefined) {
    rt.state['sig_entry764'] = null;
  }
  let sig_entry764 = rt.state['sig_entry764'] as any;
  if (rt.state['trade_entry'] === undefined) {
    rt.state['trade_entry'] = null;
  }
  let trade_entry = rt.state['trade_entry'] as any;
  if (rt.state['trade_sl'] === undefined) {
    rt.state['trade_sl'] = null;
  }
  let trade_sl = rt.state['trade_sl'] as any;

  let GRP_BOX: any = '▸ Box Engine';
  rt.state['GRP_BOX'] = GRP_BOX;
  let i_bxLookback: any = rt.inputInt(1, 'Swing Lookback', /*group*/ GRP_BOX, /*minval*/ 1, /*maxval*/ 20);
  rt.state['i_bxLookback'] = i_bxLookback;
  let i_bxConfirmRatio: any = rt.inputFloat(0.5, 'Confirm Ratio', /*group*/ GRP_BOX, /*minval*/ 0.1, /*maxval*/ 0.9, /*step*/ 0.05);
  rt.state['i_bxConfirmRatio'] = i_bxConfirmRatio;
  let GRP_SIG: any = '▸ Signals';
  rt.state['GRP_SIG'] = GRP_SIG;
  let i_sigA: any = rt.inputBool(true, 'Signal A — 50% Retracement', /*group*/ GRP_SIG, /*tooltip*/ 'Entry when price retraces to 50% of confirmed box with rejection');
  rt.state['i_sigA'] = i_sigA;
  let i_sigB: any = rt.inputBool(true, 'Signal B — Breakout + MA500', /*group*/ GRP_SIG, /*tooltip*/ 'Entry on box extreme breakout + MA500 cross');
  rt.state['i_sigB'] = i_sigB;
  let i_fragmented: any = rt.inputBool(false, 'Fragmented Entries (Fib)', /*group*/ GRP_SIG, /*tooltip*/ 'Splits entry into 3 orders: 0.5, 0.618, 0.764');
  rt.state['i_fragmented'] = i_fragmented;
  let GRP_FIL: any = '▸ Filters';
  rt.state['GRP_FIL'] = GRP_FIL;
  let i_useMaFilter: any = rt.inputBool(true, 'MA500 Filter', /*group*/ GRP_FIL);
  rt.state['i_useMaFilter'] = i_useMaFilter;
  let i_maLength: any = rt.inputInt(500, 'MA Length', /*group*/ GRP_FIL, /*minval*/ 50);
  rt.state['i_maLength'] = i_maLength;
  let i_useSession: any = rt.inputBool(false, 'Session Filter', /*group*/ GRP_FIL, /*tooltip*/ 'Only trade during London (09-10 UTC) and NY (15:30-16:30 UTC)');
  rt.state['i_useSession'] = i_useSession;
  let i_sessionLon: any = rt.inputSession('0900-1000', 'London Session', /*group*/ GRP_FIL);
  rt.state['i_sessionLon'] = i_sessionLon;
  let i_sessionNY: any = rt.inputSession('1530-1630', 'New York Session', /*group*/ GRP_FIL);
  rt.state['i_sessionNY'] = i_sessionNY;
  let GRP_RISK: any = '▸ Risk Management';
  rt.state['GRP_RISK'] = GRP_RISK;
  let i_riskPct: any = rt.inputFloat(1.0, 'Risk % per trade', /*group*/ GRP_RISK, /*minval*/ 0.1, /*maxval*/ 5.0, /*step*/ 0.1);
  rt.state['i_riskPct'] = i_riskPct;
  let i_useBE: any = rt.inputBool(true, 'Move SL to Breakeven', /*group*/ GRP_RISK, /*tooltip*/ 'Move SL to entry when P&L > 0');
  rt.state['i_useBE'] = i_useBE;
  let i_useTrail: any = rt.inputBool(true, 'Box Trailing', /*group*/ GRP_RISK, /*tooltip*/ 'Trail SL to extreme of new confirmed box');
  rt.state['i_useTrail'] = i_useTrail;
  let i_maxTrades: any = rt.inputInt(3, 'Max trades/day', /*group*/ GRP_RISK, /*minval*/ 1, /*maxval*/ 10);
  rt.state['i_maxTrades'] = i_maxTrades;
  let GRP_VIS: any = '▸ Visual';
  rt.state['GRP_VIS'] = GRP_VIS;
  let i_showBoxes: any = rt.inputBool(true, 'Show Boxes', /*group*/ GRP_VIS);
  rt.state['i_showBoxes'] = i_showBoxes;
  let i_showMA: any = rt.inputBool(true, 'Show MA500', /*group*/ GRP_VIS);
  rt.state['i_showMA'] = i_showMA;
  let i_showFib: any = rt.inputBool(true, 'Show Fib Levels', /*group*/ GRP_VIS);
  rt.state['i_showFib'] = i_showFib;
  let ma500: any = ta.sma(close, i_maLength);
  rt.state['ma500'] = ma500;
  let maFilter: any = ((!i_useMaFilter) || (_cmp(close, ma500, '>') ? 1 : (_cmp(close, ma500, '<') ? _neg(1) : 0)));
  rt.state['maFilter'] = maFilter;
  let maBullish: any = ((!i_useMaFilter) || _cmp(close, ma500, '>'));
  rt.state['maBullish'] = maBullish;
  let maBearish: any = ((!i_useMaFilter) || _cmp(close, ma500, '<'));
  rt.state['maBearish'] = maBearish;
  let inLondon: any = rt.timeFunc(rt.timeframe.period, i_sessionLon, 'UTC');
  rt.state['inLondon'] = inLondon;
  let inNY: any = rt.timeFunc(rt.timeframe.period, i_sessionNY, 'UTC');
  rt.state['inNY'] = inNY;
  let inSession: any = ((!i_useSession) || (_cmp(inLondon, 0, '>') || _cmp(inNY, 0, '>')));
  rt.state['inSession'] = inSession;
  let isNewDay: any = (rt.taChange(rt.timeFunc('D')) !== 0);
  rt.state['isNewDay'] = isNewDay;
  if (isNewDay) {
    dailyTrades = 0;
  }
  let canTrade: any = _cmp(dailyTrades, i_maxTrades, '<');
  rt.state['canTrade'] = canTrade;
  if (barstate.isconfirmed) {
    if ((bx_phase === PHASE_NONE)) {
      let bxFoundLow: any = isSwingLow(rt, i_bxLookback);
      let bxFoundHigh: any = isSwingHigh(rt, i_bxLookback);
      if ((bxFoundLow && (!bxFoundHigh))) {
        let aP: any = rt.seriesGet(low, i_bxLookback);
        let aI: any = rt.seriesGet(time, i_bxLookback);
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
        let aP: any = rt.seriesGet(high, i_bxLookback);
        let aI: any = rt.seriesGet(time, i_bxLookback);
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
      let bxNewExt: any = false;
      if ((bx_dir === DIR_UP)) {
        if (_cmp(high, bx_top, '>')) {
          bx_top = high;
          bx_extreme = high;
          bx_extremeIdx = time;
          bxNewExt = true;
        }
      }
       else {
        if (_cmp(low, bx_bottom, '<')) {
          bx_bottom = low;
          bx_extreme = low;
          bx_extremeIdx = time;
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
        let bxConf: any = false;
        if ((bx_dir === DIR_UP)) {
          bxConf = _cmp(low, bx_confirmLvl, '<=');
        }
         else {
          bxConf = _cmp(high, bx_confirmLvl, '>=');
        }
        if (bxConf) {
          bx_phase = PHASE_CONFIRMED;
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
      if ((((i_sigA && (rt.strategy.position_size === 0)) && canTrade) && inSession)) {
        const [f50, f618, f764] = updateFibLevels(rt);
        bx_fib50 = f50;
        bx_fib618 = f618;
        bx_fib764 = f764;
        if (((bx_dir === DIR_UP) && maBullish)) {
          let touchedZone: any = (_cmp(low, f50, '<=') && _cmp(close, f50, '>'));
          let rejected: any = (isRejectionCandle(rt, DIR_UP) || (_cmp(close, open, '>') && _cmp(close, f50, '>')));
          if ((touchedZone && rejected)) {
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
          let touchedZone: any = (_cmp(high, f50, '>=') && _cmp(close, f50, '<'));
          let rejected: any = (isRejectionCandle(rt, DIR_DOWN) || (_cmp(close, open, '<') && _cmp(close, f50, '<')));
          if ((touchedZone && rejected)) {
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
      let bxBreak: any = 0;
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
      if (((((i_sigB && (bxBreak === 1)) && (rt.strategy.position_size === 0)) && canTrade) && inSession)) {
        if (((bx_dir === DIR_UP) && maBullish)) {
          sig_pendingB = true;
          sig_dir = DIR_UP;
          sig_entry = close;
          sig_sl = bx_bottom;
        }
         else if (((bx_dir === DIR_DOWN) && maBearish)) {
          sig_pendingB = true;
          sig_dir = DIR_DOWN;
          sig_entry = close;
          sig_sl = bx_top;
        }
      }
      if ((bxBreak !== 0)) {
        sig_pendingA = false;
        if ((bxBreak === 1)) {
          if ((bx_dir === DIR_UP)) {
            let rP: any = nz(bx_retrace, bx_bottom);
            let rI: any = nz(bx_retraceIdx, time);
            bx_phase = PHASE_BUILDING;
            bx_dir = DIR_UP;
            bx_anchor = rP;
            bx_startIdx = rI;
            bx_barsSince = 0;
            bx_locked = false;
            bx_retrace = null;
            bx_retraceIdx = null;
            bx_bottom = rP;
            bx_top = high;
            bx_extreme = high;
            bx_extremeIdx = time;
          }
           else {
            let rP: any = nz(bx_retrace, bx_top);
            let rI: any = nz(bx_retraceIdx, time);
            bx_phase = PHASE_BUILDING;
            bx_dir = DIR_DOWN;
            bx_anchor = rP;
            bx_startIdx = rI;
            bx_barsSince = 0;
            bx_locked = false;
            bx_retrace = null;
            bx_retraceIdx = null;
            bx_top = rP;
            bx_bottom = low;
            bx_extreme = low;
            bx_extremeIdx = time;
          }
        }
         else {
          if ((bx_dir === DIR_UP)) {
            let eI: any = nz(bx_extremeIdx, time);
            bx_phase = PHASE_BUILDING;
            bx_dir = DIR_DOWN;
            bx_anchor = bx_top;
            bx_startIdx = eI;
            bx_barsSince = 0;
            bx_locked = false;
            bx_retrace = null;
            bx_retraceIdx = null;
            bx_top = bx_top;
            bx_bottom = low;
            bx_extreme = low;
            bx_extremeIdx = time;
          }
           else {
            let eI: any = nz(bx_extremeIdx, time);
            bx_phase = PHASE_BUILDING;
            bx_dir = DIR_UP;
            bx_anchor = bx_bottom;
            bx_startIdx = eI;
            bx_barsSince = 0;
            bx_locked = false;
            bx_retrace = null;
            bx_retraceIdx = null;
            bx_bottom = bx_bottom;
            bx_top = high;
            bx_extreme = high;
            bx_extremeIdx = time;
          }
        }
        bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, bx_dir, i_bxConfirmRatio);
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
    }
    if ((sig_pendingA && (!isNa(bx_fib764)))) {
      if (((sig_dir === DIR_UP) && _cmp(close, bx_fib764, '<'))) {
        sig_pendingA = false;
      }
       else if (((sig_dir === DIR_DOWN) && _cmp(close, bx_fib764, '>'))) {
        sig_pendingA = false;
      }
    }
  }
  if ((sig_pendingA && barstate.isconfirmed)) {
    let qty: any = calcQty(rt, sig_entry, sig_sl);
    if (((!isNa(qty)) && _cmp(qty, 0, '>'))) {
      if ((sig_dir === DIR_UP)) {
        if (i_fragmented) {
          let qty3: any = _div(qty, 3);
          rt.strategy.entry('SigA_50', rt.strategy.long, /*qty*/ qty3, /*limit*/ sig_entry);
          rt.strategy.entry('SigA_618', rt.strategy.long, /*qty*/ qty3, /*limit*/ sig_entry618);
          rt.strategy.entry('SigA_764', rt.strategy.long, /*qty*/ qty3, /*limit*/ sig_entry764);
        }
         else {
          rt.strategy.entry('SigA', rt.strategy.long, /*qty*/ qty);
        }
        trade_entry = sig_entry;
        trade_sl = sig_sl;
        rt.strategy.exit('SL_A', /*from_entry*/ (i_fragmented ? 'SigA_50' : 'SigA'), /*stop*/ sig_sl);
        if (i_fragmented) {
          rt.strategy.exit('SL_A618', /*from_entry*/ 'SigA_618', /*stop*/ sig_sl);
          rt.strategy.exit('SL_A764', /*from_entry*/ 'SigA_764', /*stop*/ sig_sl);
        }
      }
       else {
        if (i_fragmented) {
          let qty3: any = _div(qty, 3);
          rt.strategy.entry('SigA_50', rt.strategy.short, /*qty*/ qty3, /*limit*/ sig_entry);
          rt.strategy.entry('SigA_618', rt.strategy.short, /*qty*/ qty3, /*limit*/ sig_entry618);
          rt.strategy.entry('SigA_764', rt.strategy.short, /*qty*/ qty3, /*limit*/ sig_entry764);
        }
         else {
          rt.strategy.entry('SigA', rt.strategy.short, /*qty*/ qty);
        }
        trade_entry = sig_entry;
        trade_sl = sig_sl;
        rt.strategy.exit('SL_A', /*from_entry*/ (i_fragmented ? 'SigA_50' : 'SigA'), /*stop*/ sig_sl);
        if (i_fragmented) {
          rt.strategy.exit('SL_A618', /*from_entry*/ 'SigA_618', /*stop*/ sig_sl);
          rt.strategy.exit('SL_A764', /*from_entry*/ 'SigA_764', /*stop*/ sig_sl);
        }
      }
      dailyTrades += 1;
      sig_pendingA = false;
    }
  }
  if ((sig_pendingB && barstate.isconfirmed)) {
    let qty: any = calcQty(rt, sig_entry, sig_sl);
    if (((!isNa(qty)) && _cmp(qty, 0, '>'))) {
      if ((sig_dir === DIR_UP)) {
        rt.strategy.entry('SigB', rt.strategy.long, /*qty*/ qty);
        trade_entry = sig_entry;
        trade_sl = sig_sl;
        rt.strategy.exit('SL_B', /*from_entry*/ 'SigB', /*stop*/ sig_sl);
      }
       else {
        rt.strategy.entry('SigB', rt.strategy.short, /*qty*/ qty);
        trade_entry = sig_entry;
        trade_sl = sig_sl;
        rt.strategy.exit('SL_B', /*from_entry*/ 'SigB', /*stop*/ sig_sl);
      }
      dailyTrades += 1;
      sig_pendingB = false;
    }
  }
  if ((rt.strategy.position_size !== 0)) {
    if ((i_useBE && (!isNa(trade_entry)))) {
      if (((_cmp(rt.strategy.position_size, 0, '>') && _cmp(close, trade_entry, '>')) && _cmp(trade_sl, trade_entry, '<'))) {
        trade_sl = trade_entry;
        rt.strategy.exit('SL_BE', /*stop*/ trade_entry);
      }
       else if (((_cmp(rt.strategy.position_size, 0, '<') && _cmp(close, trade_entry, '<')) && _cmp(trade_sl, trade_entry, '>'))) {
        trade_sl = trade_entry;
        rt.strategy.exit('SL_BE', /*stop*/ trade_entry);
      }
    }
    if ((i_useTrail && (bx_phase === PHASE_CONFIRMED))) {
      if ((_cmp(rt.strategy.position_size, 0, '>') && _cmp(bx_bottom, trade_sl, '>'))) {
        trade_sl = bx_bottom;
        rt.strategy.exit('SL_Trail', /*stop*/ bx_bottom);
      }
       else if ((_cmp(rt.strategy.position_size, 0, '<') && _cmp(bx_top, trade_sl, '<'))) {
        trade_sl = bx_top;
        rt.strategy.exit('SL_Trail', /*stop*/ bx_top);
      }
    }
  }
  if ((rt.strategy.position_size === 0)) {
    trade_entry = null;
    trade_sl = null;
  }
  if ((i_showBoxes && (bx_phase !== PHASE_NONE))) {
    let bxCol: any = ((bx_phase === PHASE_BUILDING) ? color.new(color.purple, 75) : color.new(color.blue, 70));
    let bxBrd: any = ((bx_phase === PHASE_BUILDING) ? color.new(color.purple, 30) : color.new(color.blue, 20));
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
    let bxMid: any = _add(bx_bottom, _mul(_sub(bx_top, bx_bottom), 0.5));
    if ((!isNa(bx_midLine))) {
      rt.lineSetXy1(bx_midLine, bx_startIdx, bxMid);
      rt.lineSetXy2(bx_midLine, time, bxMid);
    }
     else {
      bx_midLine = rt.lineNew(bx_startIdx, bxMid, time, bxMid, /*color*/ color.new(color.yellow, 30), /*style*/ lineStyle.style_dashed, /*width*/ 1, /*xloc*/ rt.xloc.bar_time);
    }
  }
  if ((i_showFib && (bx_phase === PHASE_CONFIRMED))) {
    const [f50, f618, f764] = updateFibLevels(rt);
    let fibCol: any = color.new(color.orange, 40);
    if ((!isNa(bx_fibLine50))) {
      rt.lineSetXy1(bx_fibLine50, bx_startIdx, f50);
      rt.lineSetXy2(bx_fibLine50, time, f50);
      rt.lineSetXy1(bx_fibLine618, bx_startIdx, f618);
      rt.lineSetXy2(bx_fibLine618, time, f618);
      rt.lineSetXy1(bx_fibLine764, bx_startIdx, f764);
      rt.lineSetXy2(bx_fibLine764, time, f764);
    }
     else {
      bx_fibLine50 = rt.lineNew(bx_startIdx, f50, time, f50, /*color*/ fibCol, /*style*/ lineStyle.style_dotted, /*width*/ 1, /*xloc*/ rt.xloc.bar_time);
      bx_fibLine618 = rt.lineNew(bx_startIdx, f618, time, f618, /*color*/ fibCol, /*style*/ lineStyle.style_dotted, /*width*/ 1, /*xloc*/ rt.xloc.bar_time);
      bx_fibLine764 = rt.lineNew(bx_startIdx, f764, time, f764, /*color*/ fibCol, /*style*/ lineStyle.style_dotted, /*width*/ 1, /*xloc*/ rt.xloc.bar_time);
    }
  }
  if (((bx_phase !== PHASE_NONE) && (!isNa(bx_boxDraw)))) {
    let bxLiveTop: any = ((bx_dir === DIR_UP) ? pineMath.max(bx_top, high) : bx_top);
    let bxLiveBottom: any = ((bx_dir === DIR_DOWN) ? pineMath.min(bx_bottom, low) : bx_bottom);
    rt.boxSetRight(bx_boxDraw, time);
    rt.boxSetTop(bx_boxDraw, bxLiveTop);
    rt.boxSetBottom(bx_boxDraw, bxLiveBottom);
    if ((!isNa(bx_midLine))) {
      let bxLiveMid: any = _add(bxLiveBottom, _mul(_sub(bxLiveTop, bxLiveBottom), 0.5));
      rt.lineSetXy1(bx_midLine, bx_startIdx, bxLiveMid);
      rt.lineSetXy2(bx_midLine, time, bxLiveMid);
    }
  }
  rt.plot((i_showMA ? ma500 : null), 'MA500', /*color*/ color.new('#ffffff', 0), /*linewidth*/ 4);
  rt.plotshape((sig_pendingA && (sig_dir === DIR_UP)), 'Sig A Long', /*location*/ rt.location.belowbar, /*style*/ rt.shape.labelup, /*color*/ color.new(color.teal, 20), /*text*/ 'A', /*textcolor*/ color.white, /*size*/ rt.size.small);
  rt.plotshape((sig_pendingA && (sig_dir === DIR_DOWN)), 'Sig A Short', /*location*/ rt.location.abovebar, /*style*/ rt.shape.labeldown, /*color*/ color.new(color.red, 20), /*text*/ 'A', /*textcolor*/ color.white, /*size*/ rt.size.small);
  rt.plotshape((sig_pendingB && (sig_dir === DIR_UP)), 'Sig B Long', /*location*/ rt.location.belowbar, /*style*/ rt.shape.labelup, /*color*/ color.new(color.teal, 40), /*text*/ 'B', /*textcolor*/ color.white, /*size*/ rt.size.small);
  rt.plotshape((sig_pendingB && (sig_dir === DIR_DOWN)), 'Sig B Short', /*location*/ rt.location.abovebar, /*style*/ rt.shape.labeldown, /*color*/ color.new(color.red, 40), /*text*/ 'B', /*textcolor*/ color.white, /*size*/ rt.size.small);

  rt.state['PHASE_NONE'] = PHASE_NONE;
  rt.state['PHASE_BUILDING'] = PHASE_BUILDING;
  rt.state['PHASE_CONFIRMED'] = PHASE_CONFIRMED;
  rt.state['DIR_UP'] = DIR_UP;
  rt.state['DIR_DOWN'] = DIR_DOWN;
  rt.state['dailyTrades'] = dailyTrades;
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
  rt.state['bx_fib50'] = bx_fib50;
  rt.state['bx_fib618'] = bx_fib618;
  rt.state['bx_fib764'] = bx_fib764;
  rt.state['bx_fibLine50'] = bx_fibLine50;
  rt.state['bx_fibLine618'] = bx_fibLine618;
  rt.state['bx_fibLine764'] = bx_fibLine764;
  rt.state['sig_pendingA'] = sig_pendingA;
  rt.state['sig_pendingB'] = sig_pendingB;
  rt.state['sig_entry'] = sig_entry;
  rt.state['sig_sl'] = sig_sl;
  rt.state['sig_dir'] = sig_dir;
  rt.state['sig_entry618'] = sig_entry618;
  rt.state['sig_entry764'] = sig_entry764;
  rt.state['trade_entry'] = trade_entry;
  rt.state['trade_sl'] = trade_sl;
}

export const PINE_SETTINGS: PineSettings = {"indicator": "Arpa Box Strategy v1", "inputs": [{"key": "▸ Box Engine::Swing Lookback", "var": "i_bxLookback", "group": "▸ Box Engine", "title": "Swing Lookback", "type": "int", "value": 1, "default": 1, "min": 1, "max": 20}, {"key": "▸ Box Engine::Confirm Ratio", "var": "i_bxConfirmRatio", "group": "▸ Box Engine", "title": "Confirm Ratio", "type": "float", "value": 0.5, "default": 0.5, "min": 0.1, "max": 0.9, "step": 0.05}, {"key": "▸ Signals::Signal A — 50% Retracement", "var": "i_sigA", "group": "▸ Signals", "title": "Signal A — 50% Retracement", "type": "bool", "value": true, "default": true, "tooltip": "Entry when price retraces to 50% of confirmed box with rejection"}, {"key": "▸ Signals::Signal B — Breakout + MA500", "var": "i_sigB", "group": "▸ Signals", "title": "Signal B — Breakout + MA500", "type": "bool", "value": true, "default": true, "tooltip": "Entry on box extreme breakout + MA500 cross"}, {"key": "▸ Signals::Fragmented Entries (Fib)", "var": "i_fragmented", "group": "▸ Signals", "title": "Fragmented Entries (Fib)", "type": "bool", "value": false, "default": false, "tooltip": "Splits entry into 3 orders: 0.5, 0.618, 0.764"}, {"key": "▸ Filters::MA500 Filter", "var": "i_useMaFilter", "group": "▸ Filters", "title": "MA500 Filter", "type": "bool", "value": true, "default": true}, {"key": "▸ Filters::MA Length", "var": "i_maLength", "group": "▸ Filters", "title": "MA Length", "type": "int", "value": 500, "default": 500, "min": 50}, {"key": "▸ Filters::Session Filter", "var": "i_useSession", "group": "▸ Filters", "title": "Session Filter", "type": "bool", "value": false, "default": false, "tooltip": "Only trade during London (09-10 UTC) and NY (15:30-16:30 UTC)"}, {"key": "▸ Filters::London Session", "var": "i_sessionLon", "group": "▸ Filters", "title": "London Session", "type": "session", "value": "0900-1000", "default": "0900-1000"}, {"key": "▸ Filters::New York Session", "var": "i_sessionNY", "group": "▸ Filters", "title": "New York Session", "type": "session", "value": "1530-1630", "default": "1530-1630"}, {"key": "▸ Risk Management::Risk % per trade", "var": "i_riskPct", "group": "▸ Risk Management", "title": "Risk % per trade", "type": "float", "value": 1.0, "default": 1.0, "min": 0.1, "max": 5.0, "step": 0.1}, {"key": "▸ Risk Management::Move SL to Breakeven", "var": "i_useBE", "group": "▸ Risk Management", "title": "Move SL to Breakeven", "type": "bool", "value": true, "default": true, "tooltip": "Move SL to entry when P&L > 0"}, {"key": "▸ Risk Management::Box Trailing", "var": "i_useTrail", "group": "▸ Risk Management", "title": "Box Trailing", "type": "bool", "value": true, "default": true, "tooltip": "Trail SL to extreme of new confirmed box"}, {"key": "▸ Risk Management::Max trades/day", "var": "i_maxTrades", "group": "▸ Risk Management", "title": "Max trades/day", "type": "int", "value": 3, "default": 3, "min": 1, "max": 10}, {"key": "▸ Visual::Show Boxes", "var": "i_showBoxes", "group": "▸ Visual", "title": "Show Boxes", "type": "bool", "value": true, "default": true}, {"key": "▸ Visual::Show MA500", "var": "i_showMA", "group": "▸ Visual", "title": "Show MA500", "type": "bool", "value": true, "default": true}, {"key": "▸ Visual::Show Fib Levels", "var": "i_showFib", "group": "▸ Visual", "title": "Show Fib Levels", "type": "bool", "value": true, "default": true}], "styles": []};

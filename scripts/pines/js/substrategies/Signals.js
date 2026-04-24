// Auto-generated from Pine Script v5 by pine2js.
// Do not edit — regenerate from the .pine source.

const {
  PineRuntime, Series,
  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum,
  strTostring, str, format, ta, color, pineMath, array,
  barstate, timeframe, Strategy,
  line: lineStyle, label: labelStyle,
} = require('./pine-runtime');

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

  let GRP_SIG = '▸ Signals';
  rt.state['GRP_SIG'] = GRP_SIG;
  let i_sigA = rt.inputBool(true, 'Signal A — 50% Retracement', /*group*/ GRP_SIG, /*tooltip*/ 'Entry when price retraces to 50% of confirmed box with rejection');
  rt.state['i_sigA'] = i_sigA;
  let i_sigB = rt.inputBool(true, 'Signal B — Breakout + MA500', /*group*/ GRP_SIG, /*tooltip*/ 'Entry on box extreme breakout + MA500 cross');
  rt.state['i_sigB'] = i_sigB;
  let i_fragmented = rt.inputBool(false, 'Fragmented Entries (Fib)', /*group*/ GRP_SIG, /*tooltip*/ 'Splits entry into 3 orders: 0.5, 0.618, 0.764');
  rt.state['i_fragmented'] = i_fragmented;
  if ((barstate.isconfirmed && (bx_phase === PHASE_CONFIRMED))) {
    if ((((i_sigA && (rt.strategy.position_size === 0)) && canTrade) && inSession)) {
      const [f50, f618, f764] = updateFibLevels(bx_top, bx_bottom, bx_dir);
      bx_fib50 = f50;
      bx_fib618 = f618;
      bx_fib764 = f764;
      if (((bx_dir === DIR_UP) && maBullish)) {
        let touchedZone = (_cmp(low, f50, '<=') && _cmp(close, f50, '>'));
        let rejected = (isRejectionCandle(DIR_UP) || (_cmp(close, open, '>') && _cmp(close, f50, '>')));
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
        let touchedZone = (_cmp(high, f50, '>=') && _cmp(close, f50, '<'));
        let rejected = (isRejectionCandle(DIR_DOWN) || (_cmp(close, open, '<') && _cmp(close, f50, '<')));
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
}

const PINE_SETTINGS = {"strategy":"Signals","inputs":[{"key":"▸ Signals::Signal A — 50% Retracement","title":"Signal A — 50% Retracement","group":"▸ Signals","type":"bool","defval":true,"value":true,"tooltip":"Entry when price retraces to 50% of confirmed box with rejection"},{"key":"▸ Signals::Signal B — Breakout + MA500","title":"Signal B — Breakout + MA500","group":"▸ Signals","type":"bool","defval":true,"value":true,"tooltip":"Entry on box extreme breakout + MA500 cross"},{"key":"▸ Signals::Fragmented Entries (Fib)","title":"Fragmented Entries (Fib)","group":"▸ Signals","type":"bool","defval":false,"value":false}],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS };
module.exports.PINE_DECL_KIND = "strategy";

// Auto-generated from Pine Script v5 by pine2js.
// Do not edit — regenerate from the .pine source.

const {
  PineRuntime, Series,
  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum, _scalar,
  strTostring, str, format, ta, color, pineMath, array,
  barstate, timeframe, Strategy,
  line: lineStyle, label: labelStyle,
} = require('./pine-runtime');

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

  if (rt.state['trade_entry'] === undefined) {
    rt.state['trade_entry'] = null;
  }
  let trade_entry = rt.state['trade_entry'];
  if (rt.state['trade_sl'] === undefined) {
    rt.state['trade_sl'] = null;
  }
  let trade_sl = rt.state['trade_sl'];

  let GRP_RISK = '▸ Risk Management';
  rt.state['GRP_RISK'] = GRP_RISK;
  let i_riskPct = rt.inputFloat(1, 'Risk % per trade', 0.1, 5, 0.1, undefined, undefined, GRP_RISK);
  rt.state['i_riskPct'] = i_riskPct;
  if ((sig_pendingA && barstate.isconfirmed)) {
    let qty = calcQty(rt, sig_entry, sig_sl);
    if (((!isNa(qty)) && _cmp(qty, 0, '>'))) {
      if ((sig_dir === DIR_UP)) {
        if (i_fragmented) {
          let qty3 = _div(qty, 3);
          rt.strategy.entry('SigA_50', rt.strategy.long, qty3, sig_entry);
          rt.strategy.entry('SigA_618', rt.strategy.long, qty3, sig_entry618);
          rt.strategy.entry('SigA_764', rt.strategy.long, qty3, sig_entry764);
        }
         else {
          rt.strategy.entry('SigA', rt.strategy.long, qty);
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
          let qty3 = _div(qty, 3);
          rt.strategy.entry('SigA_50', rt.strategy.short, qty3, sig_entry);
          rt.strategy.entry('SigA_618', rt.strategy.short, qty3, sig_entry618);
          rt.strategy.entry('SigA_764', rt.strategy.short, qty3, sig_entry764);
        }
         else {
          rt.strategy.entry('SigA', rt.strategy.short, qty);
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
    let qty = calcQty(rt, sig_entry, sig_sl);
    if (((!isNa(qty)) && _cmp(qty, 0, '>'))) {
      if ((sig_dir === DIR_UP)) {
        rt.strategy.entry('SigB', rt.strategy.long, qty);
        trade_entry = sig_entry;
        trade_sl = sig_sl;
        rt.strategy.exit('SL_B', 'SigB', undefined, undefined, undefined, undefined, undefined, sig_sl);
      }
       else {
        rt.strategy.entry('SigB', rt.strategy.short, qty);
        trade_entry = sig_entry;
        trade_sl = sig_sl;
        rt.strategy.exit('SL_B', 'SigB', undefined, undefined, undefined, undefined, undefined, sig_sl);
      }
      dailyTrades += 1;
      sig_pendingB = false;
    }
  }

  rt.state['trade_entry'] = trade_entry;
  rt.state['trade_sl'] = trade_sl;
}

const PINE_SETTINGS = {"strategy":"Execution","inputs":[{"key":"▸ Risk Management::Risk % per trade","title":"Risk % per trade","group":"▸ Risk Management","type":"float","defval":1,"value":1,"minval":"0.1","maxval":"5.0","step":"0.1"}],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS };
module.exports.PINE_DECL_KIND = "strategy";

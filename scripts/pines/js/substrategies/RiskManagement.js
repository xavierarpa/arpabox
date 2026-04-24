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


  let GRP_RISK = '▸ Risk Management';
  rt.state['GRP_RISK'] = GRP_RISK;
  let i_useBE = rt.inputBool(true, 'Move SL to Breakeven', /*group*/ GRP_RISK, /*tooltip*/ 'Move SL to entry when P&L > 0');
  rt.state['i_useBE'] = i_useBE;
  let i_useTrail = rt.inputBool(true, 'Box Trailing', /*group*/ GRP_RISK, /*tooltip*/ 'Trail SL to extreme of new confirmed box');
  rt.state['i_useTrail'] = i_useTrail;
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

}

const PINE_SETTINGS = {"strategy":"Risk Management","inputs":[{"key":"▸ Risk Management::Move SL to Breakeven","title":"Move SL to Breakeven","group":"▸ Risk Management","type":"bool","defval":true,"value":true,"tooltip":"Move SL to entry when P&L > 0"},{"key":"▸ Risk Management::Box Trailing","title":"Box Trailing","group":"▸ Risk Management","type":"bool","defval":true,"value":true,"tooltip":"Trail SL to extreme of new confirmed box"}],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS };
module.exports.PINE_DECL_KIND = "strategy";

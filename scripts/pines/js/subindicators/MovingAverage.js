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


  let GRP_BOX = '▸ Moving Average';
  rt.state['GRP_BOX'] = GRP_BOX;
  let maEnabled = rt.inputBool(true, 'Enable MA', /*group*/ GRP_BOX, /*tooltip*/ 'Toggle the Moving Average overlay on/off');
  rt.state['maEnabled'] = maEnabled;
  let maLength = rt.inputInt(500, 'MA Length', /*minval*/ 1, /*group*/ GRP_BOX, /*tooltip*/ 'Number of bars used to calculate the SMA. Default 500 for macro trend filtering');
  rt.state['maLength'] = maLength;
  let ma = (maEnabled ? ta.sma(close, maLength) : null);
  rt.state['ma'] = ma;
  rt.plot(ma, 'MA', /*color*/ color.new('#ffffff', 0), /*linewidth*/ 4);

}

const PINE_SETTINGS = {"indicator":"MA","inputs":[{"key":"▸ Moving Average::Enable MA","title":"Enable MA","group":"▸ Moving Average","type":"bool","defval":true,"value":true,"tooltip":"Toggle the Moving Average overlay on/off"},{"key":"▸ Moving Average::MA Length","title":"MA Length","group":"▸ Moving Average","type":"int","defval":500,"value":500,"minval":"1","tooltip":"Number of bars used to calculate the SMA. Default 500 for macro trend filtering"}],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS };
module.exports.PINE_DECL_KIND = "indicator";

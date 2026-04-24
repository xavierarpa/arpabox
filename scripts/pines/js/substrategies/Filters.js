// Auto-generated from Pine Script v5 by pine2js.
// Do not edit — regenerate from the .pine source.

const {
  PineRuntime, Series,
  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum, _scalar,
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

  if (rt.state['dailyTrades'] === undefined) {
    rt.state['dailyTrades'] = 0;
  }
  let dailyTrades = rt.state['dailyTrades'];

  let GRP_FIL = '▸ Filters';
  rt.state['GRP_FIL'] = GRP_FIL;
  let i_useMaFilter = rt.inputBool(true, 'MA500 Filter', undefined, undefined, GRP_FIL);
  rt.state['i_useMaFilter'] = i_useMaFilter;
  let i_maLength = rt.inputInt(500, 'MA Length', 50, undefined, undefined, undefined, undefined, GRP_FIL);
  rt.state['i_maLength'] = i_maLength;
  let i_useSession = rt.inputBool(false, 'Session Filter', 'Only trade during London (09-10 UTC) and NY (15:30-16:30 UTC)', undefined, GRP_FIL);
  rt.state['i_useSession'] = i_useSession;
  let i_sessionLon = rt.inputSession('0900-1000', 'London Session', undefined, undefined, undefined, GRP_FIL);
  rt.state['i_sessionLon'] = i_sessionLon;
  let i_sessionNY = rt.inputSession('1530-1630', 'New York Session', undefined, undefined, undefined, GRP_FIL);
  rt.state['i_sessionNY'] = i_sessionNY;
  let GRP_RISK = '▸ Risk Management';
  rt.state['GRP_RISK'] = GRP_RISK;
  let i_maxTrades = rt.inputInt(3, 'Max trades/day', 1, 10, undefined, undefined, undefined, GRP_RISK);
  rt.state['i_maxTrades'] = i_maxTrades;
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

  rt.state['dailyTrades'] = dailyTrades;
}

const PINE_SETTINGS = {"strategy":"Filters","inputs":[{"key":"▸ Filters::MA500 Filter","title":"MA500 Filter","group":"▸ Filters","type":"bool","defval":true,"value":true},{"key":"▸ Filters::MA Length","title":"MA Length","group":"▸ Filters","type":"int","defval":500,"value":500,"minval":"50"},{"key":"▸ Filters::Session Filter","title":"Session Filter","group":"▸ Filters","type":"bool","defval":false,"value":false,"tooltip":"Only trade during London (09-10 UTC) and NY (15:30-16:30 UTC)"},{"key":"▸ Risk Management::Max trades/day","title":"Max trades/day","group":"▸ Risk Management","type":"int","defval":3,"value":3,"minval":"1","maxval":"10"}],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS };
module.exports.PINE_DECL_KIND = "strategy";

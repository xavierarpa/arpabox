// Auto-generated from Pine Script v5 by pine2js.
// Do not edit — regenerate from the .pine source.

const {
  PineRuntime, Series,
  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum,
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

function trackLine(rt, target, newLine, maxCount) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  array.push(target, newLine);
  if (_cmp(array.size(target), maxCount, '>')) {
    let oldLine = array.shift(target);
    return rt.lineDelete(oldLine);
  }
}

function levelExists(rt, levels, targetLevel) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let found = false;
  if (((!isNa(targetLevel)) && _cmp(array.size(levels), 0, '>'))) {
    let tolerance = _mul(syminfo.mintick, 0.5);
    const _start = _toNum(0), _end = _toNum(_sub(array.size(levels), 1));
    for (let idx = _start; _start <= _end ? idx <= _end : idx >= _end; idx += _start <= _end ? 1 : -1) {
      if (_cmp(pineMath.abs(_sub(array.get(levels, idx), targetLevel)), tolerance, '<=')) {
        found = true;
        break;
      }
    }
  }
  return found;
}

function findTrackedEntryIndexById(rt, entryId) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let bx_entryIds = rt.state['bx_entryIds'];
  let result = _neg(1);
  if (_cmp(array.size(bx_entryIds), 0, '>')) {
    const _start = _toNum(_sub(array.size(bx_entryIds), 1)), _end = _toNum(0);
    for (let idx = _start; _start <= _end ? idx <= _end : idx >= _end; idx += _start <= _end ? 1 : -1) {
      if ((array.get(bx_entryIds, idx) === entryId)) {
        result = idx;
        break;
      }
    }
  }
  return result;
}

function findTrackedEntryIndexBySignalBar(rt, signalBar, dir) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let bx_entryDirs = rt.state['bx_entryDirs'];
  let bx_entryIds = rt.state['bx_entryIds'];
  let bx_entrySignalBars = rt.state['bx_entrySignalBars'];
  let result = _neg(1);
  if (_cmp(array.size(bx_entryIds), 0, '>')) {
    const _start = _toNum(_sub(array.size(bx_entryIds), 1)), _end = _toNum(0);
    for (let idx = _start; _start <= _end ? idx <= _end : idx >= _end; idx += _start <= _end ? 1 : -1) {
      if (((array.get(bx_entryDirs, idx) === dir) && (array.get(bx_entrySignalBars, idx) === signalBar))) {
        result = idx;
        break;
      }
    }
  }
  return result;
}

function findOpenTradeIndexById(rt, entryId) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let result = _neg(1);
  if (_cmp(rt.strategy.opentrades, 0, '>')) {
    const _start = _toNum(0), _end = _toNum(_sub(rt.strategy.opentrades, 1));
    for (let openIdx = _start; _start <= _end ? openIdx <= _end : openIdx >= _end; openIdx += _start <= _end ? 1 : -1) {
      if ((rt.strategy.opentrades.entry_id(openIdx) === entryId)) {
        result = openIdx;
        break;
      }
    }
  }
  return result;
}

function cleanupTrackedEntries(rt) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let bx_entryDirs = rt.state['bx_entryDirs'];
  let bx_entryGreenStartLevels = rt.state['bx_entryGreenStartLevels'];
  let bx_entryIds = rt.state['bx_entryIds'];
  let bx_entrySignalBars = rt.state['bx_entrySignalBars'];
  let bx_entryTpLevels = rt.state['bx_entryTpLevels'];
  if (_cmp(array.size(bx_entryIds), 0, '>')) {
    const _start = _toNum(_sub(array.size(bx_entryIds), 1)), _end = _toNum(0);
    for (let idx = _start; _start <= _end ? idx <= _end : idx >= _end; idx += _start <= _end ? 1 : -1) {
      let entryId = array.get(bx_entryIds, idx);
      let signalBar = array.get(bx_entrySignalBars, idx);
      if (((findOpenTradeIndexById(rt, entryId) === _neg(1)) && _cmp(bar_index, _add(signalBar, 1), '>'))) {
        array.remove(bx_entryIds, idx);
        array.remove(bx_entryDirs, idx);
        array.remove(bx_entrySignalBars, idx);
        array.remove(bx_entryTpLevels, idx);
        array.remove(bx_entryGreenStartLevels, idx);
      }
    }
  }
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

  if (rt.state['BX_CONFIRM_LINE_STYLE'] === undefined) {
    rt.state['BX_CONFIRM_LINE_STYLE'] = lineStyle.style_solid;
  }
  let BX_CONFIRM_LINE_STYLE = rt.state['BX_CONFIRM_LINE_STYLE'];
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
  if (rt.state['GUIDE_BLUE'] === undefined) {
    rt.state['GUIDE_BLUE'] = 1;
  }
  let GUIDE_BLUE = rt.state['GUIDE_BLUE'];
  if (rt.state['GUIDE_ORANGE'] === undefined) {
    rt.state['GUIDE_ORANGE'] = _neg(1);
  }
  let GUIDE_ORANGE = rt.state['GUIDE_ORANGE'];
  if (rt.state['MAX_PULLBACK_LOW_LINES'] === undefined) {
    rt.state['MAX_PULLBACK_LOW_LINES'] = 160;
  }
  let MAX_PULLBACK_LOW_LINES = rt.state['MAX_PULLBACK_LOW_LINES'];
  if (rt.state['MAX_PULLBACK_LOW_INVALIDATED_LINES'] === undefined) {
    rt.state['MAX_PULLBACK_LOW_INVALIDATED_LINES'] = 160;
  }
  let MAX_PULLBACK_LOW_INVALIDATED_LINES = rt.state['MAX_PULLBACK_LOW_INVALIDATED_LINES'];
  if (rt.state['MAX_PULLBACK_HIGH_LINES'] === undefined) {
    rt.state['MAX_PULLBACK_HIGH_LINES'] = 160;
  }
  let MAX_PULLBACK_HIGH_LINES = rt.state['MAX_PULLBACK_HIGH_LINES'];
  if (rt.state['MAX_PULLBACK_HIGH_INVALIDATED_LINES'] === undefined) {
    rt.state['MAX_PULLBACK_HIGH_INVALIDATED_LINES'] = 160;
  }
  let MAX_PULLBACK_HIGH_INVALIDATED_LINES = rt.state['MAX_PULLBACK_HIGH_INVALIDATED_LINES'];
  if (rt.state['MAX_PURPLE_IMPULSE_LINES'] === undefined) {
    rt.state['MAX_PURPLE_IMPULSE_LINES'] = 160;
  }
  let MAX_PURPLE_IMPULSE_LINES = rt.state['MAX_PURPLE_IMPULSE_LINES'];
  if (rt.state['MAX_ENTRY_SIGNAL_LINES'] === undefined) {
    rt.state['MAX_ENTRY_SIGNAL_LINES'] = 120;
  }
  let MAX_ENTRY_SIGNAL_LINES = rt.state['MAX_ENTRY_SIGNAL_LINES'];
  if (rt.state['MAX_TRAIL_HISTORY_LINES'] === undefined) {
    rt.state['MAX_TRAIL_HISTORY_LINES'] = 120;
  }
  let MAX_TRAIL_HISTORY_LINES = rt.state['MAX_TRAIL_HISTORY_LINES'];
  if (rt.state['MAX_TRADE_PATH_LINES'] === undefined) {
    rt.state['MAX_TRADE_PATH_LINES'] = 80;
  }
  let MAX_TRADE_PATH_LINES = rt.state['MAX_TRADE_PATH_LINES'];
  if (rt.state['MAX_STRUCTURE_HIGH_LINES'] === undefined) {
    rt.state['MAX_STRUCTURE_HIGH_LINES'] = 120;
  }
  let MAX_STRUCTURE_HIGH_LINES = rt.state['MAX_STRUCTURE_HIGH_LINES'];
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
  if (rt.state['bx_boxDraw'] === undefined) {
    rt.state['bx_boxDraw'] = null;
  }
  let bx_boxDraw = rt.state['bx_boxDraw'];
  if (rt.state['bx_midLine'] === undefined) {
    rt.state['bx_midLine'] = null;
  }
  let bx_midLine = rt.state['bx_midLine'];
  if (rt.state['bx_confirmVL'] === undefined) {
    rt.state['bx_confirmVL'] = null;
  }
  let bx_confirmVL = rt.state['bx_confirmVL'];
  if (rt.state['bx_entryRetraced'] === undefined) {
    rt.state['bx_entryRetraced'] = false;
  }
  let bx_entryRetraced = rt.state['bx_entryRetraced'];
  if (rt.state['bx_lastEntryDepth'] === undefined) {
    rt.state['bx_lastEntryDepth'] = null;
  }
  let bx_lastEntryDepth = rt.state['bx_lastEntryDepth'];
  if (rt.state['bx_bestRetrace'] === undefined) {
    rt.state['bx_bestRetrace'] = null;
  }
  let bx_bestRetrace = rt.state['bx_bestRetrace'];
  if (rt.state['bx_bestRetraceBar'] === undefined) {
    rt.state['bx_bestRetraceBar'] = null;
  }
  let bx_bestRetraceBar = rt.state['bx_bestRetraceBar'];
  if (rt.state['bx_structureHigh'] === undefined) {
    rt.state['bx_structureHigh'] = null;
  }
  let bx_structureHigh = rt.state['bx_structureHigh'];
  if (rt.state['bx_structureHighBar'] === undefined) {
    rt.state['bx_structureHighBar'] = null;
  }
  let bx_structureHighBar = rt.state['bx_structureHighBar'];
  if (rt.state['bx_pullbackLowActive'] === undefined) {
    rt.state['bx_pullbackLowActive'] = false;
  }
  let bx_pullbackLowActive = rt.state['bx_pullbackLowActive'];
  if (rt.state['bx_pullbackLow'] === undefined) {
    rt.state['bx_pullbackLow'] = null;
  }
  let bx_pullbackLow = rt.state['bx_pullbackLow'];
  if (rt.state['bx_pullbackLowBar'] === undefined) {
    rt.state['bx_pullbackLowBar'] = null;
  }
  let bx_pullbackLowBar = rt.state['bx_pullbackLowBar'];
  if (rt.state['bx_pullbackLowCandidateActive'] === undefined) {
    rt.state['bx_pullbackLowCandidateActive'] = false;
  }
  let bx_pullbackLowCandidateActive = rt.state['bx_pullbackLowCandidateActive'];
  if (rt.state['bx_pullbackLowCandidate'] === undefined) {
    rt.state['bx_pullbackLowCandidate'] = null;
  }
  let bx_pullbackLowCandidate = rt.state['bx_pullbackLowCandidate'];
  if (rt.state['bx_pullbackLowCandidateBar'] === undefined) {
    rt.state['bx_pullbackLowCandidateBar'] = null;
  }
  let bx_pullbackLowCandidateBar = rt.state['bx_pullbackLowCandidateBar'];
  if (rt.state['bx_pullbackHighActive'] === undefined) {
    rt.state['bx_pullbackHighActive'] = false;
  }
  let bx_pullbackHighActive = rt.state['bx_pullbackHighActive'];
  if (rt.state['bx_pullbackHigh'] === undefined) {
    rt.state['bx_pullbackHigh'] = null;
  }
  let bx_pullbackHigh = rt.state['bx_pullbackHigh'];
  if (rt.state['bx_pullbackHighBar'] === undefined) {
    rt.state['bx_pullbackHighBar'] = null;
  }
  let bx_pullbackHighBar = rt.state['bx_pullbackHighBar'];
  if (rt.state['bx_pullbackHighCandidateActive'] === undefined) {
    rt.state['bx_pullbackHighCandidateActive'] = false;
  }
  let bx_pullbackHighCandidateActive = rt.state['bx_pullbackHighCandidateActive'];
  if (rt.state['bx_pullbackHighCandidate'] === undefined) {
    rt.state['bx_pullbackHighCandidate'] = null;
  }
  let bx_pullbackHighCandidate = rt.state['bx_pullbackHighCandidate'];
  if (rt.state['bx_pullbackHighCandidateBar'] === undefined) {
    rt.state['bx_pullbackHighCandidateBar'] = null;
  }
  let bx_pullbackHighCandidateBar = rt.state['bx_pullbackHighCandidateBar'];
  if (rt.state['bx_purpleTrend'] === undefined) {
    rt.state['bx_purpleTrend'] = 0;
  }
  let bx_purpleTrend = rt.state['bx_purpleTrend'];
  if (rt.state['bx_purpleStartSide'] === undefined) {
    rt.state['bx_purpleStartSide'] = 0;
  }
  let bx_purpleStartSide = rt.state['bx_purpleStartSide'];
  if (rt.state['bx_purpleStartLevel'] === undefined) {
    rt.state['bx_purpleStartLevel'] = null;
  }
  let bx_purpleStartLevel = rt.state['bx_purpleStartLevel'];
  if (rt.state['bx_purpleStartBar'] === undefined) {
    rt.state['bx_purpleStartBar'] = null;
  }
  let bx_purpleStartBar = rt.state['bx_purpleStartBar'];
  if (rt.state['bx_purpleHasOpposite'] === undefined) {
    rt.state['bx_purpleHasOpposite'] = false;
  }
  let bx_purpleHasOpposite = rt.state['bx_purpleHasOpposite'];
  if (rt.state['bx_purpleOppositeSide'] === undefined) {
    rt.state['bx_purpleOppositeSide'] = 0;
  }
  let bx_purpleOppositeSide = rt.state['bx_purpleOppositeSide'];
  if (rt.state['bx_purpleOppositeLevel'] === undefined) {
    rt.state['bx_purpleOppositeLevel'] = null;
  }
  let bx_purpleOppositeLevel = rt.state['bx_purpleOppositeLevel'];
  if (rt.state['bx_purpleOppositeBar'] === undefined) {
    rt.state['bx_purpleOppositeBar'] = null;
  }
  let bx_purpleOppositeBar = rt.state['bx_purpleOppositeBar'];
  if (rt.state['bx_entryAttempts'] === undefined) {
    rt.state['bx_entryAttempts'] = 0;
  }
  let bx_entryAttempts = rt.state['bx_entryAttempts'];
  if (rt.state['bx_drawnTrades'] === undefined) {
    rt.state['bx_drawnTrades'] = 0;
  }
  let bx_drawnTrades = rt.state['bx_drawnTrades'];
  if (rt.state['bx_tradeSeq'] === undefined) {
    rt.state['bx_tradeSeq'] = 0;
  }
  let bx_tradeSeq = rt.state['bx_tradeSeq'];
  if (rt.state['bx_entryBaseLines'] === undefined) {
    rt.state['bx_entryBaseLines'] = array.new_line();
  }
  let bx_entryBaseLines = rt.state['bx_entryBaseLines'];
  if (rt.state['bx_entryBaseLevels'] === undefined) {
    rt.state['bx_entryBaseLevels'] = array.new_float();
  }
  let bx_entryBaseLevels = rt.state['bx_entryBaseLevels'];
  if (rt.state['bx_entryBaseDirs'] === undefined) {
    rt.state['bx_entryBaseDirs'] = array.new_int();
  }
  let bx_entryBaseDirs = rt.state['bx_entryBaseDirs'];
  if (rt.state['bx_entryBaseActivationBars'] === undefined) {
    rt.state['bx_entryBaseActivationBars'] = array.new_int();
  }
  let bx_entryBaseActivationBars = rt.state['bx_entryBaseActivationBars'];
  if (rt.state['bx_entryBaseHighLevels'] === undefined) {
    rt.state['bx_entryBaseHighLevels'] = array.new_float();
  }
  let bx_entryBaseHighLevels = rt.state['bx_entryBaseHighLevels'];
  if (rt.state['bx_entryBaseHighBars'] === undefined) {
    rt.state['bx_entryBaseHighBars'] = array.new_int();
  }
  let bx_entryBaseHighBars = rt.state['bx_entryBaseHighBars'];
  if (rt.state['bx_trailHistoryLines'] === undefined) {
    rt.state['bx_trailHistoryLines'] = array.new_line();
  }
  let bx_trailHistoryLines = rt.state['bx_trailHistoryLines'];
  if (rt.state['bx_tradePathLines'] === undefined) {
    rt.state['bx_tradePathLines'] = array.new_line();
  }
  let bx_tradePathLines = rt.state['bx_tradePathLines'];
  if (rt.state['bx_entrySignalLines'] === undefined) {
    rt.state['bx_entrySignalLines'] = array.new_line();
  }
  let bx_entrySignalLines = rt.state['bx_entrySignalLines'];
  if (rt.state['bx_entrySignalLevels'] === undefined) {
    rt.state['bx_entrySignalLevels'] = array.new_float();
  }
  let bx_entrySignalLevels = rt.state['bx_entrySignalLevels'];
  if (rt.state['bx_entrySignalDirs'] === undefined) {
    rt.state['bx_entrySignalDirs'] = array.new_int();
  }
  let bx_entrySignalDirs = rt.state['bx_entrySignalDirs'];
  if (rt.state['bx_entrySignalActivationBars'] === undefined) {
    rt.state['bx_entrySignalActivationBars'] = array.new_int();
  }
  let bx_entrySignalActivationBars = rt.state['bx_entrySignalActivationBars'];
  if (rt.state['bx_pullbackLowLines'] === undefined) {
    rt.state['bx_pullbackLowLines'] = array.new_line();
  }
  let bx_pullbackLowLines = rt.state['bx_pullbackLowLines'];
  if (rt.state['bx_pullbackLowInvalidatedLines'] === undefined) {
    rt.state['bx_pullbackLowInvalidatedLines'] = array.new_line();
  }
  let bx_pullbackLowInvalidatedLines = rt.state['bx_pullbackLowInvalidatedLines'];
  if (rt.state['bx_pullbackLowLevels'] === undefined) {
    rt.state['bx_pullbackLowLevels'] = array.new_float();
  }
  let bx_pullbackLowLevels = rt.state['bx_pullbackLowLevels'];
  if (rt.state['bx_pullbackLowActivationBars'] === undefined) {
    rt.state['bx_pullbackLowActivationBars'] = array.new_int();
  }
  let bx_pullbackLowActivationBars = rt.state['bx_pullbackLowActivationBars'];
  if (rt.state['bx_pullbackLowInvalidatedLevels'] === undefined) {
    rt.state['bx_pullbackLowInvalidatedLevels'] = array.new_float();
  }
  let bx_pullbackLowInvalidatedLevels = rt.state['bx_pullbackLowInvalidatedLevels'];
  if (rt.state['bx_pullbackLowInvalidatedActivationBars'] === undefined) {
    rt.state['bx_pullbackLowInvalidatedActivationBars'] = array.new_int();
  }
  let bx_pullbackLowInvalidatedActivationBars = rt.state['bx_pullbackLowInvalidatedActivationBars'];
  if (rt.state['bx_pullbackHighLines'] === undefined) {
    rt.state['bx_pullbackHighLines'] = array.new_line();
  }
  let bx_pullbackHighLines = rt.state['bx_pullbackHighLines'];
  if (rt.state['bx_pullbackHighInvalidatedLines'] === undefined) {
    rt.state['bx_pullbackHighInvalidatedLines'] = array.new_line();
  }
  let bx_pullbackHighInvalidatedLines = rt.state['bx_pullbackHighInvalidatedLines'];
  if (rt.state['bx_pullbackHighLevels'] === undefined) {
    rt.state['bx_pullbackHighLevels'] = array.new_float();
  }
  let bx_pullbackHighLevels = rt.state['bx_pullbackHighLevels'];
  if (rt.state['bx_pullbackHighActivationBars'] === undefined) {
    rt.state['bx_pullbackHighActivationBars'] = array.new_int();
  }
  let bx_pullbackHighActivationBars = rt.state['bx_pullbackHighActivationBars'];
  if (rt.state['bx_pullbackHighInvalidatedLevels'] === undefined) {
    rt.state['bx_pullbackHighInvalidatedLevels'] = array.new_float();
  }
  let bx_pullbackHighInvalidatedLevels = rt.state['bx_pullbackHighInvalidatedLevels'];
  if (rt.state['bx_pullbackHighInvalidatedActivationBars'] === undefined) {
    rt.state['bx_pullbackHighInvalidatedActivationBars'] = array.new_int();
  }
  let bx_pullbackHighInvalidatedActivationBars = rt.state['bx_pullbackHighInvalidatedActivationBars'];
  if (rt.state['bx_purpleImpulseLines'] === undefined) {
    rt.state['bx_purpleImpulseLines'] = array.new_line();
  }
  let bx_purpleImpulseLines = rt.state['bx_purpleImpulseLines'];
  if (rt.state['bx_structureHighLines'] === undefined) {
    rt.state['bx_structureHighLines'] = array.new_line();
  }
  let bx_structureHighLines = rt.state['bx_structureHighLines'];
  if (rt.state['bx_structureHighLevels'] === undefined) {
    rt.state['bx_structureHighLevels'] = array.new_float();
  }
  let bx_structureHighLevels = rt.state['bx_structureHighLevels'];
  if (rt.state['bx_structureHighActivationBars'] === undefined) {
    rt.state['bx_structureHighActivationBars'] = array.new_int();
  }
  let bx_structureHighActivationBars = rt.state['bx_structureHighActivationBars'];
  if (rt.state['sl_current'] === undefined) {
    rt.state['sl_current'] = null;
  }
  let sl_current = rt.state['sl_current'];
  if (rt.state['sl_trail_prev'] === undefined) {
    rt.state['sl_trail_prev'] = null;
  }
  let sl_trail_prev = rt.state['sl_trail_prev'];
  if (rt.state['sl_trail_prev_bar'] === undefined) {
    rt.state['sl_trail_prev_bar'] = null;
  }
  let sl_trail_prev_bar = rt.state['sl_trail_prev_bar'];
  if (rt.state['bx_entryOrderSeq'] === undefined) {
    rt.state['bx_entryOrderSeq'] = 0;
  }
  let bx_entryOrderSeq = rt.state['bx_entryOrderSeq'];
  if (rt.state['bx_entryIds'] === undefined) {
    rt.state['bx_entryIds'] = array.new_string();
  }
  let bx_entryIds = rt.state['bx_entryIds'];
  if (rt.state['bx_entryDirs'] === undefined) {
    rt.state['bx_entryDirs'] = array.new_int();
  }
  let bx_entryDirs = rt.state['bx_entryDirs'];
  if (rt.state['bx_entrySignalBars'] === undefined) {
    rt.state['bx_entrySignalBars'] = array.new_int();
  }
  let bx_entrySignalBars = rt.state['bx_entrySignalBars'];
  if (rt.state['bx_entryTpLevels'] === undefined) {
    rt.state['bx_entryTpLevels'] = array.new_float();
  }
  let bx_entryTpLevels = rt.state['bx_entryTpLevels'];
  if (rt.state['bx_entryGreenStartLevels'] === undefined) {
    rt.state['bx_entryGreenStartLevels'] = array.new_float();
  }
  let bx_entryGreenStartLevels = rt.state['bx_entryGreenStartLevels'];

  let GRP_BOX = '▸ Box Engine';
  rt.state['GRP_BOX'] = GRP_BOX;
  let i_bxEnabled = rt.inputBool(true, 'Enable', /*group*/ GRP_BOX);
  rt.state['i_bxEnabled'] = i_bxEnabled;
  let i_bxBarLimit = rt.inputInt(0, 'Bar Limit', /*group*/ GRP_BOX, /*minval*/ 0, /*maxval*/ 100000, /*tooltip*/ 'Only process the last N bars. 0 = no limit.');
  rt.state['i_bxBarLimit'] = i_bxBarLimit;
  let i_bxLookback = rt.inputInt(20, 'Swing Lookback', /*group*/ GRP_BOX, /*minval*/ 1, /*maxval*/ 100, /*tooltip*/ 'Candles on each side for swing high/low detection. 1 = most sensitive.');
  rt.state['i_bxLookback'] = i_bxLookback;
  let i_bxConfirmRatio = rt.inputFloat(0.4865, 'Confirm Ratio', /*group*/ GRP_BOX, /*minval*/ 0, /*maxval*/ 1, /*step*/ 0.05, /*tooltip*/ 'Proportion of the range price must retrace to confirm (0.50 = 50%).');
  rt.state['i_bxConfirmRatio'] = i_bxConfirmRatio;
  let BX_BUILD_COLOR = rt.inputColor(color.new('#9d00ff', 50), 'Building', /*group*/ GRP_BOX);
  rt.state['BX_BUILD_COLOR'] = BX_BUILD_COLOR;
  let BX_CONFIRM_COLOR = rt.inputColor(color.new('#0084ff', 50), 'Confirmed', /*group*/ GRP_BOX);
  rt.state['BX_CONFIRM_COLOR'] = BX_CONFIRM_COLOR;
  let BX_BROKEN_COLOR = rt.inputColor(color.new('#ffffff', 90), 'Broken', /*group*/ GRP_BOX);
  rt.state['BX_BROKEN_COLOR'] = BX_BROKEN_COLOR;
  let BX_CONFIRM_LINE_COLOR = rt.inputColor(color.new('#fff700', 0), 'Confirm Lines', /*group*/ GRP_BOX);
  rt.state['BX_CONFIRM_LINE_COLOR'] = BX_CONFIRM_LINE_COLOR;
  let BX_ENTRY_COLOR = rt.inputColor(color.new(color.lime, 0), 'Entry Signal', /*group*/ GRP_BOX);
  rt.state['BX_ENTRY_COLOR'] = BX_ENTRY_COLOR;
  let GRP_STRAT = '▸ Strategy';
  rt.state['GRP_STRAT'] = GRP_STRAT;
  let i_showEntryShapes = rt.inputBool(true, 'Show Entry Markers', /*group*/ GRP_STRAT);
  rt.state['i_showEntryShapes'] = i_showEntryShapes;
  let i_compactChartAnnotations = rt.inputBool(true, 'Compact Chart Annotations', /*group*/ GRP_STRAT, /*tooltip*/ 'Reduce overlapping by hiding TradingView order comments and moving custom labels above/below bars.');
  rt.state['i_compactChartAnnotations'] = i_compactChartAnnotations;
  let i_slMode = rt.inputString('SL By Box', 'SL Mode', /*group*/ GRP_STRAT, /*options*/ ['No SL', 'SL By Box', 'SL By Bar'], /*tooltip*/ 'No SL = do not place any stop loss.\\nSL By Box = use the signal box floor/ceiling and ratchet on each new same-direction box.\\nSL By Bar = use the bar-based stop and trailing path.');
  rt.state['i_slMode'] = i_slMode;
  let i_tpMode = rt.inputString('TP By Break Box', 'TP Mode', /*group*/ GRP_STRAT, /*options*/ ['No TP', 'TP By Break Box', 'TP By Own Structure High Line'], /*tooltip*/ 'No TP = disable take profit behavior.\\nTP By Break Box = exit at the opposite edge of the signal box.\\nTP By Own Structure High Line = use the green structure-high line painted for that entry structure once it appears.');
  rt.state['i_tpMode'] = i_tpMode;
  let i_tpPartial = rt.inputBool(false, 'TP Partial', /*group*/ GRP_STRAT, /*tooltip*/ 'Close a percentage of the current remaining position on each qualifying TP event for the selected TP Mode.');
  rt.state['i_tpPartial'] = i_tpPartial;
  let i_partialClosePctOnBreak = rt.inputInt(50, 'TP Partial %', /*group*/ GRP_STRAT, /*minval*/ 1, /*maxval*/ 100, /*tooltip*/ 'Percentage of the current remaining position to close on each TP Partial event. Example: 50% means 100 -> 50 -> 25 -> 12.5.');
  rt.state['i_partialClosePctOnBreak'] = i_partialClosePctOnBreak;
  let i_maxAttemptsPerBox = rt.inputInt(0, 'Max Attempts per Box', /*group*/ GRP_STRAT, /*minval*/ 0, /*tooltip*/ '0 = unlimited. 1 = only the first entry signal per box is traded. 2 = at most two entries per box.');
  rt.state['i_maxAttemptsPerBox'] = i_maxAttemptsPerBox;
  let GRP_GUIDE_LINES = '▸ Guide Lines';
  rt.state['GRP_GUIDE_LINES'] = GRP_GUIDE_LINES;
  let i_showRedGuideLines = rt.inputBool(true, 'Show Red Lines', /*group*/ GRP_GUIDE_LINES, /*tooltip*/ 'Entry-base lines. They mark the deepest retrace level of an entry setup before price revisits it and promotes the setup into a green structure-high line.');
  rt.state['i_showRedGuideLines'] = i_showRedGuideLines;
  let i_showGreenGuideLines = rt.inputBool(true, 'Show Green Lines', /*group*/ GRP_GUIDE_LINES, /*tooltip*/ 'Structure-high lines. They appear after a red base line is revisited and represent the structure-high target used by the corresponding TP mode.');
  rt.state['i_showGreenGuideLines'] = i_showGreenGuideLines;
  let i_showYellowGuideLines = rt.inputBool(true, 'Show Yellow Lines', /*group*/ GRP_GUIDE_LINES, /*tooltip*/ 'Entry-signal lines. They mark the high or low of the candle that produced the entry signal and stay visible until price retests that level.');
  rt.state['i_showYellowGuideLines'] = i_showYellowGuideLines;
  let i_showBlueGuideLines = rt.inputBool(true, 'Show Blue Lines', /*group*/ GRP_GUIDE_LINES, /*tooltip*/ 'Pullback-low lines. They represent confirmed or invalidated low candidates from downward pullbacks that rebound upward.');
  rt.state['i_showBlueGuideLines'] = i_showBlueGuideLines;
  let i_showOrangeGuideLines = rt.inputBool(true, 'Show Orange Lines', /*group*/ GRP_GUIDE_LINES, /*tooltip*/ 'Pullback-high lines. They represent confirmed or invalidated high candidates from upward pullbacks that reverse downward.');
  rt.state['i_showOrangeGuideLines'] = i_showOrangeGuideLines;
  let i_showPurpleGuideLines = rt.inputBool(true, 'Show Purple Lines', /*group*/ GRP_GUIDE_LINES, /*tooltip*/ 'Impulse lines. They keep only chain extremes: a new opposite-side segment is drawn only when it breaks the previous impulse ceiling or floor, while newer same-side extremes extend the active segment.');
  rt.state['i_showPurpleGuideLines'] = i_showPurpleGuideLines;
  let i_trailEnabled = rt.inputBool(false, 'Trailing SL', /*group*/ GRP_STRAT);
  rt.state['i_trailEnabled'] = i_trailEnabled;
  let i_trailDelay = rt.inputInt(99999999, 'Trail: delay (bars)', /*group*/ GRP_STRAT, /*minval*/ 1, /*tooltip*/ _add('Wait this many bars after entry before activating the trail.\\n', 'Prevents the trail from moving the SL before price has run.'));
  rt.state['i_trailDelay'] = i_trailDelay;
  let i_trailBars = rt.inputInt(1, 'Trail: lookback (bars)', /*group*/ GRP_STRAT, /*minval*/ 1, /*tooltip*/ _add('Trail SL = lowest low (long) / highest high (short) of the last N bars.\\n', 'Larger = wider trail, smaller = tighter trail.'));
  rt.state['i_trailBars'] = i_trailBars;
  let redGuideLineColor = color.new(color.red, (i_showRedGuideLines ? 0 : 100));
  rt.state['redGuideLineColor'] = redGuideLineColor;
  let greenGuideLineColor = color.new(color.lime, (i_showGreenGuideLines ? 0 : 100));
  rt.state['greenGuideLineColor'] = greenGuideLineColor;
  let yellowGuideLineColor = color.new(BX_CONFIRM_LINE_COLOR, (i_showYellowGuideLines ? 0 : 100));
  rt.state['yellowGuideLineColor'] = yellowGuideLineColor;
  let blueGuideLineColor = color.new(color.blue, (i_showBlueGuideLines ? 0 : 100));
  rt.state['blueGuideLineColor'] = blueGuideLineColor;
  let orangeGuideLineColor = color.new(color.orange, (i_showOrangeGuideLines ? 0 : 100));
  rt.state['orangeGuideLineColor'] = orangeGuideLineColor;
  let purpleGuideLineColor = color.new(color.purple, (i_showPurpleGuideLines ? 0 : 100));
  rt.state['purpleGuideLineColor'] = purpleGuideLineColor;
  let bx_inRange = ((i_bxBarLimit === 0) || _cmp(bar_index, _sub(last_bar_index, i_bxBarLimit), '>='));
  rt.state['bx_inRange'] = bx_inRange;
  let bx_entrySignalUp = false;
  rt.state['bx_entrySignalUp'] = bx_entrySignalUp;
  let bx_entrySignalDn = false;
  rt.state['bx_entrySignalDn'] = bx_entrySignalDn;
  let bx_purpleBlueEvent = false;
  rt.state['bx_purpleBlueEvent'] = bx_purpleBlueEvent;
  let bx_purpleBlueLevel = null;
  rt.state['bx_purpleBlueLevel'] = bx_purpleBlueLevel;
  let bx_purpleBlueBar = null;
  rt.state['bx_purpleBlueBar'] = bx_purpleBlueBar;
  let bx_purpleOrangeEvent = false;
  rt.state['bx_purpleOrangeEvent'] = bx_purpleOrangeEvent;
  let bx_purpleOrangeLevel = null;
  rt.state['bx_purpleOrangeLevel'] = bx_purpleOrangeLevel;
  let bx_purpleOrangeBar = null;
  rt.state['bx_purpleOrangeBar'] = bx_purpleOrangeBar;
  if (barstate.isconfirmed) {
    if ((i_bxEnabled && bx_inRange)) {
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
          bx_retrace = null;
          bx_retraceIdx = null;
          bx_bottom = aP;
          bx_top = aP;
          bx_extreme = aP;
          bx_extremeIdx = aI;
          let bxLastExp = i_bxLookback;
          const _start = _toNum(i_bxLookback), _end = _toNum(0);
          for (let j = _start; _start <= _end ? j <= _end : j >= _end; j += _start <= _end ? 1 : -1) {
            if (_cmp(rt.seriesGet(high, j), bx_top, '>')) {
              bx_top = rt.seriesGet(high, j);
              bxLastExp = j;
            }
            if (_cmp(rt.seriesGet(close, j), bx_extreme, '>')) {
              bx_extreme = rt.seriesGet(close, j);
              bx_extremeIdx = rt.seriesGet(time, j);
            }
          }
          bx_barsSince = bxLastExp;
          bx_locked = _cmp(bxLastExp, i_bxLookback, '>=');
          bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, DIR_UP, i_bxConfirmRatio);
          bx_bestRetraceBar = null;
          bx_structureHigh = null;
          bx_structureHighBar = null;
          bx_entryAttempts = 0;
        }
         else if ((bxFoundHigh && (!bxFoundLow))) {
          let aP = rt.seriesGet(high, i_bxLookback);
          let aI = rt.seriesGet(time, i_bxLookback);
          bx_phase = PHASE_BUILDING;
          bx_dir = DIR_DOWN;
          bx_anchor = aP;
          bx_startIdx = aI;
          bx_retrace = null;
          bx_retraceIdx = null;
          bx_top = aP;
          bx_bottom = aP;
          bx_extreme = aP;
          bx_extremeIdx = aI;
          let bxLastExp = i_bxLookback;
          const _start = _toNum(i_bxLookback), _end = _toNum(0);
          for (let j = _start; _start <= _end ? j <= _end : j >= _end; j += _start <= _end ? 1 : -1) {
            if (_cmp(rt.seriesGet(low, j), bx_bottom, '<')) {
              bx_bottom = rt.seriesGet(low, j);
              bxLastExp = j;
            }
            if (_cmp(rt.seriesGet(close, j), bx_extreme, '<')) {
              bx_extreme = rt.seriesGet(close, j);
              bx_extremeIdx = rt.seriesGet(time, j);
            }
          }
          bx_barsSince = bxLastExp;
          bx_locked = _cmp(bxLastExp, i_bxLookback, '>=');
          bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, DIR_DOWN, i_bxConfirmRatio);
          bx_bestRetraceBar = null;
          bx_structureHigh = null;
          bx_structureHighBar = null;
          bx_entryAttempts = 0;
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
        if ((bx_dir === DIR_UP)) {
          if (_cmp(close, bx_extreme, '>')) {
            bx_extreme = close;
            bx_extremeIdx = time;
          }
        }
         else {
          if (_cmp(close, bx_extreme, '<')) {
            bx_extreme = close;
            bx_extremeIdx = time;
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
            let eI = nz(bx_extremeIdx, time);
            bx_phase = PHASE_BUILDING;
            bx_dir = DIR_DOWN;
            bx_anchor = bx_top;
            bx_startIdx = eI;
            bx_barsSince = 0;
            bx_locked = false;
            bx_retrace = null;
            bx_retraceIdx = null;
            bx_entryRetraced = false;
            bx_lastEntryDepth = null;
            bx_bestRetrace = null;
            bx_bestRetraceBar = null;
            bx_structureHigh = null;
            bx_structureHighBar = null;
            bx_entryAttempts = 0;
            bx_top = bx_top;
            bx_bottom = low;
            bx_extreme = close;
            bx_extremeIdx = time;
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
            bx_entryRetraced = false;
            bx_lastEntryDepth = null;
            bx_bestRetrace = null;
            bx_bestRetraceBar = null;
            bx_structureHigh = null;
            bx_structureHighBar = null;
            bx_entryAttempts = 0;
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
              bx_lastEntryDepth = null;
              bx_entryAttempts = 0;
              if ((bx_dir === DIR_UP)) {
                bx_retrace = low;
                bx_retraceIdx = time;
                bx_bestRetrace = low;
                bx_bestRetraceBar = bar_index;
                bx_structureHigh = high;
                bx_structureHighBar = bar_index;
              }
               else {
                bx_retrace = high;
                bx_retraceIdx = time;
                bx_bestRetrace = high;
                bx_bestRetraceBar = bar_index;
                bx_structureHigh = high;
                bx_structureHighBar = bar_index;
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
        if ((bx_dir === DIR_UP)) {
          if ((isNa(bx_bestRetrace) || _cmp(low, bx_bestRetrace, '<'))) {
            bx_bestRetrace = low;
            bx_bestRetraceBar = bar_index;
            bx_structureHigh = high;
            bx_structureHighBar = bar_index;
          }
           else if ((isNa(bx_structureHigh) || _cmp(high, bx_structureHigh, '>'))) {
            bx_structureHigh = high;
            bx_structureHighBar = bar_index;
          }
          if (_cmp(low, bx_confirmLvl, '<=')) {
            bx_entryRetraced = true;
          }
          if ((bx_entryRetraced && _cmp(high, rt.seriesGet(high, 1), '>'))) {
            if ((isNa(bx_lastEntryDepth) || _cmp(bx_bestRetrace, bx_lastEntryDepth, '<'))) {
              bx_entrySignalUp = true;
              bx_lastEntryDepth = bx_bestRetrace;
              let entrySignalLine = rt.lineNew(bar_index, high, bar_index, high, /*color*/ yellowGuideLineColor, /*width*/ 2);
              array.push(bx_entrySignalLines, entrySignalLine);
              array.push(bx_entrySignalLevels, high);
              array.push(bx_entrySignalDirs, DIR_UP);
              array.push(bx_entrySignalActivationBars, bar_index);
              if (_cmp(array.size(bx_entrySignalLines), MAX_ENTRY_SIGNAL_LINES, '>')) {
                let oldEntrySignalLine = array.shift(bx_entrySignalLines);
                rt.lineDelete(oldEntrySignalLine);
                array.shift(bx_entrySignalLevels);
                array.shift(bx_entrySignalDirs);
                array.shift(bx_entrySignalActivationBars);
              }
              if ((!isNa(bx_bestRetraceBar))) {
                let entryBaseLine = rt.lineNew(bx_bestRetraceBar, bx_bestRetrace, bar_index, bx_bestRetrace, /*color*/ redGuideLineColor, /*width*/ 2);
                array.push(bx_entryBaseLines, entryBaseLine);
                array.push(bx_entryBaseLevels, bx_bestRetrace);
                array.push(bx_entryBaseDirs, DIR_UP);
                array.push(bx_entryBaseActivationBars, bar_index);
                array.push(bx_entryBaseHighLevels, nz(bx_structureHigh, high));
                array.push(bx_entryBaseHighBars, nz(bx_structureHighBar, bar_index));
              }
            }
            bx_entryRetraced = false;
          }
        }
         else {
          if ((isNa(bx_bestRetrace) || _cmp(high, bx_bestRetrace, '>'))) {
            bx_bestRetrace = high;
            bx_bestRetraceBar = bar_index;
            bx_structureHigh = high;
            bx_structureHighBar = bar_index;
          }
           else if ((isNa(bx_structureHigh) || _cmp(high, bx_structureHigh, '>'))) {
            bx_structureHigh = high;
            bx_structureHighBar = bar_index;
          }
          if (_cmp(high, bx_confirmLvl, '>=')) {
            bx_entryRetraced = true;
          }
          if ((bx_entryRetraced && _cmp(low, rt.seriesGet(low, 1), '<'))) {
            if ((isNa(bx_lastEntryDepth) || _cmp(bx_bestRetrace, bx_lastEntryDepth, '>'))) {
              bx_entrySignalDn = true;
              bx_lastEntryDepth = bx_bestRetrace;
              let entrySignalLine = rt.lineNew(bar_index, low, bar_index, low, /*color*/ yellowGuideLineColor, /*width*/ 2);
              array.push(bx_entrySignalLines, entrySignalLine);
              array.push(bx_entrySignalLevels, low);
              array.push(bx_entrySignalDirs, DIR_DOWN);
              array.push(bx_entrySignalActivationBars, bar_index);
              if (_cmp(array.size(bx_entrySignalLines), MAX_ENTRY_SIGNAL_LINES, '>')) {
                let oldEntrySignalLine = array.shift(bx_entrySignalLines);
                rt.lineDelete(oldEntrySignalLine);
                array.shift(bx_entrySignalLevels);
                array.shift(bx_entrySignalDirs);
                array.shift(bx_entrySignalActivationBars);
              }
              if ((!isNa(bx_bestRetraceBar))) {
                let entryBaseLine = rt.lineNew(bx_bestRetraceBar, bx_bestRetrace, bar_index, bx_bestRetrace, /*color*/ redGuideLineColor, /*width*/ 2);
                array.push(bx_entryBaseLines, entryBaseLine);
                array.push(bx_entryBaseLevels, bx_bestRetrace);
                array.push(bx_entryBaseDirs, DIR_DOWN);
                array.push(bx_entryBaseActivationBars, bar_index);
                array.push(bx_entryBaseHighLevels, nz(bx_structureHigh, high));
                array.push(bx_entryBaseHighBars, nz(bx_structureHighBar, bar_index));
              }
            }
            bx_entryRetraced = false;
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
          let closeLongOnBreak = ((((i_tpPartial && (i_tpMode === 'TP By Break Box')) && (bxBreak === 1)) && _cmp(rt.strategy.position_size, 0, '>')) && (bx_dir === DIR_UP));
          let closeShortOnBreak = ((((i_tpPartial && (i_tpMode === 'TP By Break Box')) && (bxBreak === 1)) && _cmp(rt.strategy.position_size, 0, '<')) && (bx_dir === DIR_DOWN));
          let partialCloseText = (i_compactChartAnnotations ? _add('PC', strTostring(i_partialClosePctOnBreak)) : _add(_add('PC ', strTostring(i_partialClosePctOnBreak)), '%'));
          if (closeLongOnBreak) {
            if (_cmp(rt.strategy.opentrades, 0, '>')) {
              const _start = _toNum(0), _end = _toNum(_sub(rt.strategy.opentrades, 1));
              for (let openIdx = _start; _start <= _end ? openIdx <= _end : openIdx >= _end; openIdx += _start <= _end ? 1 : -1) {
                if (_cmp(rt.strategy.opentrades.size(openIdx), 0, '>')) {
                  rt.strategy.close(rt.strategy.opentrades.entry_id(openIdx), /*qty_percent*/ i_partialClosePctOnBreak, /*comment*/ (i_compactChartAnnotations ? '' : 'Partial Close'));
                }
              }
            }
            if (i_compactChartAnnotations) {
              rt.labelNew(bar_index, null, partialCloseText, /*yloc*/ rt.yloc.abovebar, /*style*/ labelStyle.style_label_down, /*color*/ color.new(color.orange, 75), /*textcolor*/ color.white, /*size*/ rt.size.tiny);
            }
             else {
              rt.labelNew(bar_index, high, partialCloseText, /*style*/ labelStyle.style_label_down, /*color*/ color.new(color.orange, 20), /*textcolor*/ color.white, /*size*/ rt.size.tiny);
            }
          }
          if (closeShortOnBreak) {
            if (_cmp(rt.strategy.opentrades, 0, '>')) {
              const _start = _toNum(0), _end = _toNum(_sub(rt.strategy.opentrades, 1));
              for (let openIdx = _start; _start <= _end ? openIdx <= _end : openIdx >= _end; openIdx += _start <= _end ? 1 : -1) {
                if (_cmp(rt.strategy.opentrades.size(openIdx), 0, '<')) {
                  rt.strategy.close(rt.strategy.opentrades.entry_id(openIdx), /*qty_percent*/ i_partialClosePctOnBreak, /*comment*/ (i_compactChartAnnotations ? '' : 'Partial Close'));
                }
              }
            }
            if (i_compactChartAnnotations) {
              rt.labelNew(bar_index, null, partialCloseText, /*yloc*/ rt.yloc.belowbar, /*style*/ labelStyle.style_label_up, /*color*/ color.new(color.orange, 75), /*textcolor*/ color.white, /*size*/ rt.size.tiny);
            }
             else {
              rt.labelNew(bar_index, low, partialCloseText, /*style*/ labelStyle.style_label_up, /*color*/ color.new(color.orange, 20), /*textcolor*/ color.white, /*size*/ rt.size.tiny);
            }
          }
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
              bx_entryRetraced = false;
              bx_lastEntryDepth = null;
              bx_bestRetrace = null;
              bx_bestRetraceBar = null;
              bx_structureHigh = null;
              bx_structureHighBar = null;
              bx_entryAttempts = 0;
              bx_bottom = rP;
              bx_top = high;
              bx_extreme = close;
              bx_extremeIdx = time;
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
              bx_entryRetraced = false;
              bx_lastEntryDepth = null;
              bx_bestRetrace = null;
              bx_bestRetraceBar = null;
              bx_structureHigh = null;
              bx_structureHighBar = null;
              bx_entryAttempts = 0;
              bx_top = rP;
              bx_bottom = low;
              bx_extreme = close;
              bx_extremeIdx = time;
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
              bx_entryRetraced = false;
              bx_lastEntryDepth = null;
              bx_bestRetrace = null;
              bx_bestRetraceBar = null;
              bx_structureHigh = null;
              bx_structureHighBar = null;
              bx_entryAttempts = 0;
              bx_top = bx_top;
              bx_bottom = low;
              bx_extreme = close;
              bx_extremeIdx = time;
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
              bx_entryRetraced = false;
              bx_lastEntryDepth = null;
              bx_bestRetrace = null;
              bx_bestRetraceBar = null;
              bx_structureHigh = null;
              bx_structureHighBar = null;
              bx_entryAttempts = 0;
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
  if (((barstate.isconfirmed && i_bxEnabled) && bx_inRange)) {
    if (_cmp(low, rt.seriesGet(low, 1), '<')) {
      if ((((!bx_pullbackLowActive) || isNa(bx_pullbackLow)) || _cmp(low, bx_pullbackLow, '<'))) {
        bx_pullbackLowActive = true;
        bx_pullbackLow = low;
        bx_pullbackLowBar = bar_index;
      }
    }
    if ((((bx_pullbackLowActive && _cmp(high, rt.seriesGet(high, 1), '>')) && (!isNa(bx_pullbackLow))) && (!isNa(bx_pullbackLowBar)))) {
      let newPullbackCandidate = bx_pullbackLow;
      let newPullbackCandidateBar = bx_pullbackLowBar;
      if (((bx_pullbackLowCandidateActive && (!isNa(bx_pullbackLowCandidate))) && (!isNa(bx_pullbackLowCandidateBar)))) {
        if (_cmp(newPullbackCandidate, bx_pullbackLowCandidate, '>')) {
          let pullbackLowLine = rt.lineNew(bx_pullbackLowCandidateBar, bx_pullbackLowCandidate, bar_index, bx_pullbackLowCandidate, /*color*/ blueGuideLineColor, /*width*/ 2);
          array.push(bx_pullbackLowLines, pullbackLowLine);
          array.push(bx_pullbackLowLevels, bx_pullbackLowCandidate);
          array.push(bx_pullbackLowActivationBars, bar_index);
          bx_purpleBlueEvent = true;
          bx_purpleBlueLevel = bx_pullbackLowCandidate;
          bx_purpleBlueBar = bx_pullbackLowCandidateBar;
          if (_cmp(array.size(bx_pullbackLowLines), MAX_PULLBACK_LOW_LINES, '>')) {
            let oldPullbackLowLine = array.shift(bx_pullbackLowLines);
            rt.lineDelete(oldPullbackLowLine);
            array.shift(bx_pullbackLowLevels);
            array.shift(bx_pullbackLowActivationBars);
          }
        }
         else {
          let invalidatedTouchBar = null;
          let invalidatedTouchOffsetStart = _sub(_sub(bar_index, bx_pullbackLowCandidateBar), 1);
          if (_cmp(invalidatedTouchOffsetStart, 0, '>=')) {
            const _start = _toNum(invalidatedTouchOffsetStart), _end = _toNum(0);
            for (let offset = _start; _start <= _end ? offset <= _end : offset >= _end; offset += _start <= _end ? 1 : -1) {
              if (_cmp(rt.seriesGet(low, offset), bx_pullbackLowCandidate, '<=')) {
                invalidatedTouchBar = rt.seriesGet(bar_index, offset);
                break;
              }
            }
          }
          let invalidatedPullbackLowLine = rt.lineNew(bx_pullbackLowCandidateBar, bx_pullbackLowCandidate, nz(invalidatedTouchBar, bar_index), bx_pullbackLowCandidate, /*color*/ blueGuideLineColor, /*style*/ lineStyle.style_dotted, /*width*/ 2);
          if (isNa(invalidatedTouchBar)) {
            array.push(bx_pullbackLowInvalidatedLines, invalidatedPullbackLowLine);
            array.push(bx_pullbackLowInvalidatedLevels, bx_pullbackLowCandidate);
            array.push(bx_pullbackLowInvalidatedActivationBars, bar_index);
            if (_cmp(array.size(bx_pullbackLowInvalidatedLines), MAX_PULLBACK_LOW_INVALIDATED_LINES, '>')) {
              let oldInvalidatedPullbackLowLine = array.shift(bx_pullbackLowInvalidatedLines);
              rt.lineDelete(oldInvalidatedPullbackLowLine);
              array.shift(bx_pullbackLowInvalidatedLevels);
              array.shift(bx_pullbackLowInvalidatedActivationBars);
            }
          }
        }
      }
      bx_pullbackLowCandidateActive = true;
      bx_pullbackLowCandidate = newPullbackCandidate;
      bx_pullbackLowCandidateBar = newPullbackCandidateBar;
      bx_pullbackLowActive = false;
      bx_pullbackLow = null;
      bx_pullbackLowBar = null;
    }
    if (_cmp(high, rt.seriesGet(high, 1), '>')) {
      if ((((!bx_pullbackHighActive) || isNa(bx_pullbackHigh)) || _cmp(high, bx_pullbackHigh, '>'))) {
        bx_pullbackHighActive = true;
        bx_pullbackHigh = high;
        bx_pullbackHighBar = bar_index;
      }
    }
    if ((((bx_pullbackHighActive && _cmp(low, rt.seriesGet(low, 1), '<')) && (!isNa(bx_pullbackHigh))) && (!isNa(bx_pullbackHighBar)))) {
      let newPullbackHighCandidate = bx_pullbackHigh;
      let newPullbackHighCandidateBar = bx_pullbackHighBar;
      if (((bx_pullbackHighCandidateActive && (!isNa(bx_pullbackHighCandidate))) && (!isNa(bx_pullbackHighCandidateBar)))) {
        if (_cmp(newPullbackHighCandidate, bx_pullbackHighCandidate, '<')) {
          let pullbackHighLine = rt.lineNew(bx_pullbackHighCandidateBar, bx_pullbackHighCandidate, bar_index, bx_pullbackHighCandidate, /*color*/ orangeGuideLineColor, /*width*/ 2);
          array.push(bx_pullbackHighLines, pullbackHighLine);
          array.push(bx_pullbackHighLevels, bx_pullbackHighCandidate);
          array.push(bx_pullbackHighActivationBars, bar_index);
          bx_purpleOrangeEvent = true;
          bx_purpleOrangeLevel = bx_pullbackHighCandidate;
          bx_purpleOrangeBar = bx_pullbackHighCandidateBar;
          if (_cmp(array.size(bx_pullbackHighLines), MAX_PULLBACK_HIGH_LINES, '>')) {
            let oldPullbackHighLine = array.shift(bx_pullbackHighLines);
            rt.lineDelete(oldPullbackHighLine);
            array.shift(bx_pullbackHighLevels);
            array.shift(bx_pullbackHighActivationBars);
          }
        }
         else {
          let invalidatedPullbackHighTouchBar = null;
          let invalidatedPullbackHighTouchOffsetStart = _sub(_sub(bar_index, bx_pullbackHighCandidateBar), 1);
          if (_cmp(invalidatedPullbackHighTouchOffsetStart, 0, '>=')) {
            const _start = _toNum(invalidatedPullbackHighTouchOffsetStart), _end = _toNum(0);
            for (let offset = _start; _start <= _end ? offset <= _end : offset >= _end; offset += _start <= _end ? 1 : -1) {
              if (_cmp(rt.seriesGet(high, offset), bx_pullbackHighCandidate, '>=')) {
                invalidatedPullbackHighTouchBar = rt.seriesGet(bar_index, offset);
                break;
              }
            }
          }
          let invalidatedPullbackHighLine = rt.lineNew(bx_pullbackHighCandidateBar, bx_pullbackHighCandidate, nz(invalidatedPullbackHighTouchBar, bar_index), bx_pullbackHighCandidate, /*color*/ orangeGuideLineColor, /*style*/ lineStyle.style_dotted, /*width*/ 2);
          if (isNa(invalidatedPullbackHighTouchBar)) {
            array.push(bx_pullbackHighInvalidatedLines, invalidatedPullbackHighLine);
            array.push(bx_pullbackHighInvalidatedLevels, bx_pullbackHighCandidate);
            array.push(bx_pullbackHighInvalidatedActivationBars, bar_index);
            if (_cmp(array.size(bx_pullbackHighInvalidatedLines), MAX_PULLBACK_HIGH_INVALIDATED_LINES, '>')) {
              let oldInvalidatedPullbackHighLine = array.shift(bx_pullbackHighInvalidatedLines);
              rt.lineDelete(oldInvalidatedPullbackHighLine);
              array.shift(bx_pullbackHighInvalidatedLevels);
              array.shift(bx_pullbackHighInvalidatedActivationBars);
            }
          }
        }
      }
      bx_pullbackHighCandidateActive = true;
      bx_pullbackHighCandidate = newPullbackHighCandidate;
      bx_pullbackHighCandidateBar = newPullbackHighCandidateBar;
      bx_pullbackHighActive = false;
      bx_pullbackHigh = null;
      bx_pullbackHighBar = null;
    }
    if (bx_purpleBlueEvent) {
      if ((bx_purpleStartSide === 0)) {
        bx_purpleStartSide = GUIDE_BLUE;
        bx_purpleStartLevel = bx_purpleBlueLevel;
        bx_purpleStartBar = bx_purpleBlueBar;
        bx_purpleHasOpposite = false;
        bx_purpleOppositeSide = 0;
        bx_purpleOppositeLevel = null;
        bx_purpleOppositeBar = null;
      }
       else if ((!bx_purpleHasOpposite)) {
        if ((bx_purpleStartSide === GUIDE_BLUE)) {
          if ((bx_purpleTrend !== 0)) {
            bx_purpleStartLevel = bx_purpleBlueLevel;
            bx_purpleStartBar = bx_purpleBlueBar;
          }
        }
         else {
          bx_purpleHasOpposite = true;
          bx_purpleOppositeSide = GUIDE_BLUE;
          bx_purpleOppositeLevel = bx_purpleBlueLevel;
          bx_purpleOppositeBar = bx_purpleBlueBar;
        }
      }
    }
    if (bx_purpleOrangeEvent) {
      if ((bx_purpleStartSide === 0)) {
        bx_purpleStartSide = GUIDE_ORANGE;
        bx_purpleStartLevel = bx_purpleOrangeLevel;
        bx_purpleStartBar = bx_purpleOrangeBar;
        bx_purpleHasOpposite = false;
        bx_purpleOppositeSide = 0;
        bx_purpleOppositeLevel = null;
        bx_purpleOppositeBar = null;
      }
       else if ((!bx_purpleHasOpposite)) {
        if ((bx_purpleStartSide === GUIDE_ORANGE)) {
          if ((bx_purpleTrend !== 0)) {
            bx_purpleStartLevel = bx_purpleOrangeLevel;
            bx_purpleStartBar = bx_purpleOrangeBar;
          }
        }
         else {
          bx_purpleHasOpposite = true;
          bx_purpleOppositeSide = GUIDE_ORANGE;
          bx_purpleOppositeLevel = bx_purpleOrangeLevel;
          bx_purpleOppositeBar = bx_purpleOrangeBar;
        }
      }
    }
    if (((((((bx_purpleStartSide !== 0) && bx_purpleHasOpposite) && (!isNa(bx_purpleStartLevel))) && (!isNa(bx_purpleStartBar))) && (!isNa(bx_purpleOppositeLevel))) && (!isNa(bx_purpleOppositeBar)))) {
      let purpleBlueLevel = ((bx_purpleStartSide === GUIDE_BLUE) ? bx_purpleStartLevel : bx_purpleOppositeLevel);
      let purpleBlueBar = ((bx_purpleStartSide === GUIDE_BLUE) ? bx_purpleStartBar : bx_purpleOppositeBar);
      let purpleOrangeLevel = ((bx_purpleStartSide === GUIDE_ORANGE) ? bx_purpleStartLevel : bx_purpleOppositeLevel);
      let purpleOrangeBar = ((bx_purpleStartSide === GUIDE_ORANGE) ? bx_purpleStartBar : bx_purpleOppositeBar);
      let purpleBreakUp = _cmp(high, purpleOrangeLevel, '>=');
      let purpleBreakDown = _cmp(low, purpleBlueLevel, '<=');
      if ((purpleBreakUp || purpleBreakDown)) {
        let purpleBreakDir = 0;
        if ((purpleBreakUp && purpleBreakDown)) {
          let purpleMid = _mul(_add(purpleBlueLevel, purpleOrangeLevel), 0.5);
          purpleBreakDir = (_cmp(close, purpleMid, '>=') ? DIR_UP : DIR_DOWN);
        }
         else {
          purpleBreakDir = (purpleBreakUp ? DIR_UP : DIR_DOWN);
        }
        let purpleImpulseLine = rt.lineNew(((purpleBreakDir === DIR_UP) ? purpleBlueBar : purpleOrangeBar), ((purpleBreakDir === DIR_UP) ? purpleBlueLevel : purpleOrangeLevel), ((purpleBreakDir === DIR_UP) ? purpleOrangeBar : purpleBlueBar), ((purpleBreakDir === DIR_UP) ? purpleOrangeLevel : purpleBlueLevel), /*color*/ purpleGuideLineColor, /*width*/ 3);
        trackLine(rt, bx_purpleImpulseLines, purpleImpulseLine, MAX_PURPLE_IMPULSE_LINES);
        bx_purpleTrend = purpleBreakDir;
        bx_purpleStartSide = ((purpleBreakDir === DIR_UP) ? GUIDE_ORANGE : GUIDE_BLUE);
        bx_purpleStartLevel = ((purpleBreakDir === DIR_UP) ? purpleOrangeLevel : purpleBlueLevel);
        bx_purpleStartBar = ((purpleBreakDir === DIR_UP) ? purpleOrangeBar : purpleBlueBar);
        bx_purpleHasOpposite = false;
        bx_purpleOppositeSide = 0;
        bx_purpleOppositeLevel = null;
        bx_purpleOppositeBar = null;
      }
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
  if ((barstate.isconfirmed && _cmp(array.size(bx_entryBaseLines), 0, '>'))) {
    const _start = _toNum(_sub(array.size(bx_entryBaseLines), 1)), _end = _toNum(0);
    for (let lineIdx = _start; _start <= _end ? lineIdx <= _end : lineIdx >= _end; lineIdx += _start <= _end ? 1 : -1) {
      let entryBaseLine = array.get(bx_entryBaseLines, lineIdx);
      let entryBaseLevel = array.get(bx_entryBaseLevels, lineIdx);
      let entryBaseDir = array.get(bx_entryBaseDirs, lineIdx);
      let entryBaseActivationBar = array.get(bx_entryBaseActivationBars, lineIdx);
      let entryBaseHighLevel = array.get(bx_entryBaseHighLevels, lineIdx);
      let entryBaseHighBar = array.get(bx_entryBaseHighBars, lineIdx);
      rt.lineSetX2(entryBaseLine, bar_index);
      if (_cmp(high, entryBaseHighLevel, '>')) {
        entryBaseHighLevel = high;
        entryBaseHighBar = bar_index;
        array.set(bx_entryBaseHighLevels, lineIdx, entryBaseHighLevel);
        array.set(bx_entryBaseHighBars, lineIdx, entryBaseHighBar);
      }
      let entryBaseTouched = (_cmp(bar_index, entryBaseActivationBar, '>') && ((entryBaseDir === DIR_UP) ? _cmp(low, entryBaseLevel, '<=') : _cmp(high, entryBaseLevel, '>=')));
      if (entryBaseTouched) {
        let structureHighLine = rt.lineNew(entryBaseHighBar, entryBaseHighLevel, bar_index, entryBaseHighLevel, /*color*/ greenGuideLineColor, /*width*/ 2);
        array.push(bx_structureHighLines, structureHighLine);
        array.push(bx_structureHighLevels, entryBaseHighLevel);
        array.push(bx_structureHighActivationBars, bar_index);
        if (_cmp(array.size(bx_structureHighLines), MAX_STRUCTURE_HIGH_LINES, '>')) {
          let oldStructureHighLine = array.shift(bx_structureHighLines);
          rt.lineDelete(oldStructureHighLine);
          array.shift(bx_structureHighLevels);
          array.shift(bx_structureHighActivationBars);
        }
        if (((i_tpMode === 'TP By Own Structure High Line') && (entryBaseDir === DIR_UP))) {
          let entryMetaIdx = findTrackedEntryIndexBySignalBar(rt, entryBaseActivationBar, DIR_UP);
          if ((entryMetaIdx !== _neg(1))) {
            let entryId = array.get(bx_entryIds, entryMetaIdx);
            let entryOpenIdx = findOpenTradeIndexById(rt, entryId);
            if (((entryOpenIdx !== _neg(1)) && _cmp(entryBaseHighLevel, rt.strategy.opentrades.entry_price(entryOpenIdx), '>'))) {
              if (i_tpPartial) {
                array.set(bx_entryGreenStartLevels, entryMetaIdx, entryBaseHighLevel);
              }
               else {
                array.set(bx_entryTpLevels, entryMetaIdx, entryBaseHighLevel);
                rt.strategy.exit(_add(entryId, ' Exit'), /*from_entry*/ entryId, /*stop*/ sl_current, /*limit*/ entryBaseHighLevel, /*comment*/ (i_compactChartAnnotations ? '' : ((i_slMode !== 'No SL') ? 'SL/TP' : 'TP')));
              }
            }
          }
        }
        array.remove(bx_entryBaseLines, lineIdx);
        array.remove(bx_entryBaseLevels, lineIdx);
        array.remove(bx_entryBaseDirs, lineIdx);
        array.remove(bx_entryBaseActivationBars, lineIdx);
        array.remove(bx_entryBaseHighLevels, lineIdx);
        array.remove(bx_entryBaseHighBars, lineIdx);
      }
    }
  }
  if ((barstate.isconfirmed && _cmp(array.size(bx_entrySignalLines), 0, '>'))) {
    const _start = _toNum(_sub(array.size(bx_entrySignalLines), 1)), _end = _toNum(0);
    for (let lineIdx = _start; _start <= _end ? lineIdx <= _end : lineIdx >= _end; lineIdx += _start <= _end ? 1 : -1) {
      let entrySignalLine = array.get(bx_entrySignalLines, lineIdx);
      let entrySignalLevel = array.get(bx_entrySignalLevels, lineIdx);
      let entrySignalDir = array.get(bx_entrySignalDirs, lineIdx);
      let entrySignalActivationBar = array.get(bx_entrySignalActivationBars, lineIdx);
      rt.lineSetX2(entrySignalLine, bar_index);
      let entrySignalTouched = (_cmp(bar_index, entrySignalActivationBar, '>') && ((entrySignalDir === DIR_UP) ? _cmp(high, entrySignalLevel, '>=') : _cmp(low, entrySignalLevel, '<=')));
      if (entrySignalTouched) {
        array.remove(bx_entrySignalLines, lineIdx);
        array.remove(bx_entrySignalLevels, lineIdx);
        array.remove(bx_entrySignalDirs, lineIdx);
        array.remove(bx_entrySignalActivationBars, lineIdx);
      }
    }
  }
  if ((barstate.isconfirmed && _cmp(array.size(bx_pullbackLowLines), 0, '>'))) {
    const _start = _toNum(_sub(array.size(bx_pullbackLowLines), 1)), _end = _toNum(0);
    for (let lineIdx = _start; _start <= _end ? lineIdx <= _end : lineIdx >= _end; lineIdx += _start <= _end ? 1 : -1) {
      let pullbackLowLine = array.get(bx_pullbackLowLines, lineIdx);
      let pullbackLowLevel = array.get(bx_pullbackLowLevels, lineIdx);
      let pullbackLowActivationBar = array.get(bx_pullbackLowActivationBars, lineIdx);
      rt.lineSetX2(pullbackLowLine, bar_index);
      let pullbackLowTouched = (_cmp(bar_index, pullbackLowActivationBar, '>') && _cmp(low, pullbackLowLevel, '<='));
      if (pullbackLowTouched) {
        array.remove(bx_pullbackLowLines, lineIdx);
        array.remove(bx_pullbackLowLevels, lineIdx);
        array.remove(bx_pullbackLowActivationBars, lineIdx);
      }
    }
  }
  if ((barstate.isconfirmed && _cmp(array.size(bx_pullbackLowInvalidatedLines), 0, '>'))) {
    const _start = _toNum(_sub(array.size(bx_pullbackLowInvalidatedLines), 1)), _end = _toNum(0);
    for (let lineIdx = _start; _start <= _end ? lineIdx <= _end : lineIdx >= _end; lineIdx += _start <= _end ? 1 : -1) {
      let invalidatedPullbackLowLine = array.get(bx_pullbackLowInvalidatedLines, lineIdx);
      let invalidatedPullbackLowLevel = array.get(bx_pullbackLowInvalidatedLevels, lineIdx);
      let invalidatedPullbackLowActivationBar = array.get(bx_pullbackLowInvalidatedActivationBars, lineIdx);
      rt.lineSetX2(invalidatedPullbackLowLine, bar_index);
      let invalidatedPullbackLowTouched = (_cmp(bar_index, invalidatedPullbackLowActivationBar, '>') && _cmp(low, invalidatedPullbackLowLevel, '<='));
      if (invalidatedPullbackLowTouched) {
        array.remove(bx_pullbackLowInvalidatedLines, lineIdx);
        array.remove(bx_pullbackLowInvalidatedLevels, lineIdx);
        array.remove(bx_pullbackLowInvalidatedActivationBars, lineIdx);
      }
    }
  }
  if ((barstate.isconfirmed && _cmp(array.size(bx_pullbackHighLines), 0, '>'))) {
    const _start = _toNum(_sub(array.size(bx_pullbackHighLines), 1)), _end = _toNum(0);
    for (let lineIdx = _start; _start <= _end ? lineIdx <= _end : lineIdx >= _end; lineIdx += _start <= _end ? 1 : -1) {
      let pullbackHighLine = array.get(bx_pullbackHighLines, lineIdx);
      let pullbackHighLevel = array.get(bx_pullbackHighLevels, lineIdx);
      let pullbackHighActivationBar = array.get(bx_pullbackHighActivationBars, lineIdx);
      rt.lineSetX2(pullbackHighLine, bar_index);
      let pullbackHighTouched = (_cmp(bar_index, pullbackHighActivationBar, '>') && _cmp(high, pullbackHighLevel, '>='));
      if (pullbackHighTouched) {
        array.remove(bx_pullbackHighLines, lineIdx);
        array.remove(bx_pullbackHighLevels, lineIdx);
        array.remove(bx_pullbackHighActivationBars, lineIdx);
      }
    }
  }
  if ((barstate.isconfirmed && _cmp(array.size(bx_pullbackHighInvalidatedLines), 0, '>'))) {
    const _start = _toNum(_sub(array.size(bx_pullbackHighInvalidatedLines), 1)), _end = _toNum(0);
    for (let lineIdx = _start; _start <= _end ? lineIdx <= _end : lineIdx >= _end; lineIdx += _start <= _end ? 1 : -1) {
      let invalidatedPullbackHighLine = array.get(bx_pullbackHighInvalidatedLines, lineIdx);
      let invalidatedPullbackHighLevel = array.get(bx_pullbackHighInvalidatedLevels, lineIdx);
      let invalidatedPullbackHighActivationBar = array.get(bx_pullbackHighInvalidatedActivationBars, lineIdx);
      rt.lineSetX2(invalidatedPullbackHighLine, bar_index);
      let invalidatedPullbackHighTouched = (_cmp(bar_index, invalidatedPullbackHighActivationBar, '>') && _cmp(high, invalidatedPullbackHighLevel, '>='));
      if (invalidatedPullbackHighTouched) {
        array.remove(bx_pullbackHighInvalidatedLines, lineIdx);
        array.remove(bx_pullbackHighInvalidatedLevels, lineIdx);
        array.remove(bx_pullbackHighInvalidatedActivationBars, lineIdx);
      }
    }
  }
  if ((barstate.isconfirmed && _cmp(array.size(bx_structureHighLines), 0, '>'))) {
    const _start = _toNum(_sub(array.size(bx_structureHighLines), 1)), _end = _toNum(0);
    for (let lineIdx = _start; _start <= _end ? lineIdx <= _end : lineIdx >= _end; lineIdx += _start <= _end ? 1 : -1) {
      let structureHighLine = array.get(bx_structureHighLines, lineIdx);
      let structureHighLevel = array.get(bx_structureHighLevels, lineIdx);
      let structureHighActivationBar = array.get(bx_structureHighActivationBars, lineIdx);
      rt.lineSetX2(structureHighLine, bar_index);
      let structureHighTouched = (_cmp(bar_index, structureHighActivationBar, '>') && _cmp(high, structureHighLevel, '>='));
      if (structureHighTouched) {
        if (((i_tpPartial && (i_tpMode === 'TP By Own Structure High Line')) && _cmp(rt.strategy.position_size, 0, '>'))) {
          let partialCloseText = (i_compactChartAnnotations ? _add('PC', strTostring(i_partialClosePctOnBreak)) : _add(_add('PC ', strTostring(i_partialClosePctOnBreak)), '%'));
          let didPartialClose = false;
          if (_cmp(array.size(bx_entryIds), 0, '>')) {
            const _start = _toNum(_sub(array.size(bx_entryIds), 1)), _end = _toNum(0);
            for (let entryIdx = _start; _start <= _end ? entryIdx <= _end : entryIdx >= _end; entryIdx += _start <= _end ? 1 : -1) {
              let entryId = array.get(bx_entryIds, entryIdx);
              let entryDir = array.get(bx_entryDirs, entryIdx);
              let entryGreenStartLevel = array.get(bx_entryGreenStartLevels, entryIdx);
              if (((((entryDir === DIR_UP) && (!isNa(entryGreenStartLevel))) && _cmp(structureHighLevel, entryGreenStartLevel, '>=')) && (findOpenTradeIndexById(rt, entryId) !== _neg(1)))) {
                rt.strategy.close(entryId, /*qty_percent*/ i_partialClosePctOnBreak, /*comment*/ (i_compactChartAnnotations ? '' : 'Partial Close'));
                didPartialClose = true;
              }
            }
          }
          if (didPartialClose) {
            if (i_compactChartAnnotations) {
              rt.labelNew(bar_index, null, partialCloseText, /*yloc*/ rt.yloc.abovebar, /*style*/ labelStyle.style_label_down, /*color*/ color.new(color.orange, 75), /*textcolor*/ color.white, /*size*/ rt.size.tiny);
            }
             else {
              rt.labelNew(bar_index, structureHighLevel, partialCloseText, /*style*/ labelStyle.style_label_down, /*color*/ color.new(color.orange, 20), /*textcolor*/ color.white, /*size*/ rt.size.tiny);
            }
          }
        }
        array.remove(bx_structureHighLines, lineIdx);
        array.remove(bx_structureHighLevels, lineIdx);
        array.remove(bx_structureHighActivationBars, lineIdx);
      }
    }
  }
  let trailLongCandidate = ta.lowest(low, i_trailBars);
  rt.state['trailLongCandidate'] = trailLongCandidate;
  let trailShortCandidate = ta.highest(high, i_trailBars);
  rt.state['trailShortCandidate'] = trailShortCandidate;
  let slModeHasStop = (i_slMode !== 'No SL');
  rt.state['slModeHasStop'] = slModeHasStop;
  let slModeIsBox = (i_slMode === 'SL By Box');
  rt.state['slModeIsBox'] = slModeIsBox;
  let slModeIsBar = (i_slMode === 'SL By Bar');
  rt.state['slModeIsBar'] = slModeIsBar;
  let slModeCanTrail = (slModeHasStop && i_trailEnabled);
  rt.state['slModeCanTrail'] = slModeCanTrail;
  let tpModeIsBoxEdgeTp = (i_tpMode === 'TP By Break Box');
  rt.state['tpModeIsBoxEdgeTp'] = tpModeIsBoxEdgeTp;
  let tpModeIsOwnStructureHighTp = (i_tpMode === 'TP By Own Structure High Line');
  rt.state['tpModeIsOwnStructureHighTp'] = tpModeIsOwnStructureHighTp;
  let tpModeUsesLimit = (tpModeIsBoxEdgeTp || (tpModeIsOwnStructureHighTp && (!i_tpPartial)));
  rt.state['tpModeUsesLimit'] = tpModeUsesLimit;
  let hasManagedExit = (slModeHasStop || tpModeUsesLimit);
  rt.state['hasManagedExit'] = hasManagedExit;
  let entryLongComment = (i_compactChartAnnotations ? '' : 'BX Long');
  rt.state['entryLongComment'] = entryLongComment;
  let entryShortComment = (i_compactChartAnnotations ? '' : 'BX Short');
  rt.state['entryShortComment'] = entryShortComment;
  let exitOrderComment = (i_compactChartAnnotations ? '' : ((slModeHasStop && tpModeUsesLimit) ? 'SL/TP' : (tpModeUsesLimit ? 'TP' : 'SL')));
  rt.state['exitOrderComment'] = exitOrderComment;
  let bx_canAttemptEntry = ((i_maxAttemptsPerBox === 0) || _cmp(bx_entryAttempts, i_maxAttemptsPerBox, '<'));
  rt.state['bx_canAttemptEntry'] = bx_canAttemptEntry;
  if ((bx_entrySignalUp && bx_canAttemptEntry)) {
    bx_entryOrderSeq += 1;
    let entryId = _add('Long ', strTostring(bx_entryOrderSeq));
    rt.strategy.entry(entryId, rt.strategy.long, /*comment*/ entryLongComment);
    array.push(bx_entryIds, entryId);
    array.push(bx_entryDirs, DIR_UP);
    array.push(bx_entrySignalBars, bar_index);
    array.push(bx_entryTpLevels, null);
    array.push(bx_entryGreenStartLevels, null);
    bx_entryAttempts += 1;
  }
  if ((bx_entrySignalDn && bx_canAttemptEntry)) {
    bx_entryOrderSeq += 1;
    let entryId = _add('Short ', strTostring(bx_entryOrderSeq));
    rt.strategy.entry(entryId, rt.strategy.short, /*comment*/ entryShortComment);
    array.push(bx_entryIds, entryId);
    array.push(bx_entryDirs, DIR_DOWN);
    array.push(bx_entrySignalBars, bar_index);
    array.push(bx_entryTpLevels, null);
    array.push(bx_entryGreenStartLevels, null);
    bx_entryAttempts += 1;
  }
  if (barstate.isconfirmed) {
    let totalTradesNow = _add(rt.strategy.closedtrades, rt.strategy.opentrades);
    let totalTradesPrev = _add(nz(rt.seriesGet(rt.strategy.closedtrades, 1), 0), nz(rt.seriesGet(rt.strategy.opentrades, 1), 0));
    let newTradeCount = _sub(totalTradesNow, totalTradesPrev);
    let newOpenTrades = pineMath.min(newTradeCount, rt.strategy.opentrades);
    if (_cmp(newOpenTrades, 0, '>')) {
      let prevPos = nz(rt.seriesGet(rt.strategy.position_size, 1), 0);
      let prevDir = (_cmp(prevPos, 0, '>') ? DIR_UP : (_cmp(prevPos, 0, '<') ? DIR_DOWN : PHASE_NONE));
      const _start = _toNum(_sub(rt.strategy.opentrades, newOpenTrades)), _end = _toNum(_sub(rt.strategy.opentrades, 1));
      for (let openIdx = _start; _start <= _end ? openIdx <= _end : openIdx >= _end; openIdx += _start <= _end ? 1 : -1) {
        let entryId = rt.strategy.opentrades.entry_id(openIdx);
        let entryMetaIdx = findTrackedEntryIndexById(rt, entryId);
        let entryIsLong = _cmp(rt.strategy.opentrades.size(openIdx), 0, '>');
        let candleEntrySL = (entryIsLong ? rt.seriesGet(low, 1) : rt.seriesGet(high, 1));
        let boxEntrySL = (entryIsLong ? rt.seriesGet(bx_bottom, 1) : rt.seriesGet(bx_top, 1));
        let boxEntryTP = (entryIsLong ? rt.seriesGet(bx_top, 1) : rt.seriesGet(bx_bottom, 1));
        let entrySL = (slModeIsBox ? nz(boxEntrySL, candleEntrySL) : candleEntrySL);
        let entryTP = (tpModeIsBoxEdgeTp ? boxEntryTP : null);
        let sameDirAddOn = (entryIsLong ? (prevDir === DIR_UP) : (prevDir === DIR_DOWN));
        let sameDirCanTightenStop = slModeCanTrail;
        if ((entryMetaIdx !== _neg(1))) {
          array.set(bx_entryTpLevels, entryMetaIdx, entryTP);
          if ((!tpModeIsOwnStructureHighTp)) {
            array.set(bx_entryGreenStartLevels, entryMetaIdx, null);
          }
        }
        if (sameDirAddOn) {
          if (sameDirCanTightenStop) {
            sl_current = (entryIsLong ? pineMath.max(nz(sl_current, entrySL), entrySL) : pineMath.min(nz(sl_current, entrySL), entrySL));
          }
        }
         else {
          sl_current = (slModeHasStop ? entrySL : null);
          sl_trail_prev = sl_current;
          sl_trail_prev_bar = _sub(bar_index, 1);
        }
        let exitTP = ((entryMetaIdx !== _neg(1)) ? array.get(bx_entryTpLevels, entryMetaIdx) : entryTP);
        let hasExitValues = (slModeHasStop || (!isNa(exitTP)));
        if (((entryIsLong && hasManagedExit) && hasExitValues)) {
          rt.strategy.exit(_add(entryId, ' Exit'), /*from_entry*/ entryId, /*stop*/ sl_current, /*limit*/ exitTP, /*comment*/ exitOrderComment);
        }
         else if ((hasManagedExit && hasExitValues)) {
          rt.strategy.exit(_add(entryId, ' Exit'), /*from_entry*/ entryId, /*stop*/ sl_current, /*limit*/ exitTP, /*comment*/ exitOrderComment);
        }
        bx_tradeSeq += 1;
        if (i_compactChartAnnotations) {
          rt.labelNew(rt.strategy.opentrades.entry_bar_index(openIdx), null, _add('#', strTostring(bx_tradeSeq)), /*yloc*/ (entryIsLong ? rt.yloc.belowbar : rt.yloc.abovebar), /*style*/ (entryIsLong ? labelStyle.style_label_up : labelStyle.style_label_down), /*color*/ color.new(color.gray, 80), /*textcolor*/ color.white, /*size*/ rt.size.tiny);
        }
         else {
          rt.labelNew(rt.strategy.opentrades.entry_bar_index(openIdx), rt.strategy.opentrades.entry_price(openIdx), _add('#', strTostring(bx_tradeSeq)), /*style*/ (entryIsLong ? labelStyle.style_label_up : labelStyle.style_label_down), /*color*/ color.new(color.gray, 50), /*textcolor*/ color.white, /*size*/ rt.size.small);
        }
        prevDir = (entryIsLong ? DIR_UP : DIR_DOWN);
      }
    }
  }
  if ((barstate.isconfirmed && (rt.strategy.position_size !== 0))) {
    let isLong = _cmp(rt.strategy.position_size, 0, '>');
    let barsOpen = _sub(bar_index, rt.strategy.opentrades.entry_bar_index(0));
    let newSL = sl_current;
    let boxTrailSL = (isLong ? bx_bottom : bx_top);
    let boxTrailAllowed = (isLong ? (bx_dir === DIR_UP) : (bx_dir === DIR_DOWN));
    if ((slModeIsBox && i_trailEnabled)) {
      if ((boxTrailAllowed && (!isNa(boxTrailSL)))) {
        if (isLong) {
          newSL = pineMath.max(nz(newSL, boxTrailSL), boxTrailSL);
        }
         else {
          newSL = pineMath.min(nz(newSL, boxTrailSL), boxTrailSL);
        }
      }
    }
     else if (((slModeIsBar && i_trailEnabled) && _cmp(barsOpen, i_trailDelay, '>='))) {
      if (isLong) {
        let trailSL = trailLongCandidate;
        newSL = pineMath.max(nz(newSL, trailSL), trailSL);
      }
       else {
        let trailSL = trailShortCandidate;
        newSL = pineMath.min(nz(newSL, trailSL), trailSL);
      }
    }
    if ((newSL !== sl_current)) {
      sl_current = newSL;
      if (_cmp(rt.strategy.opentrades, 0, '>')) {
        const _start = _toNum(0), _end = _toNum(_sub(rt.strategy.opentrades, 1));
        for (let openIdx = _start; _start <= _end ? openIdx <= _end : openIdx >= _end; openIdx += _start <= _end ? 1 : -1) {
          let entryId = rt.strategy.opentrades.entry_id(openIdx);
          let entryMetaIdx = findTrackedEntryIndexById(rt, entryId);
          let exitTP = ((entryMetaIdx !== _neg(1)) ? array.get(bx_entryTpLevels, entryMetaIdx) : null);
          if ((_cmp(rt.strategy.opentrades.size(openIdx), 0, '>') && (slModeHasStop || (!isNa(exitTP))))) {
            rt.strategy.exit(_add(entryId, ' Exit'), /*from_entry*/ entryId, /*stop*/ sl_current, /*limit*/ exitTP, /*comment*/ exitOrderComment);
          }
           else if ((slModeHasStop || (!isNa(exitTP)))) {
            rt.strategy.exit(_add(entryId, ' Exit'), /*from_entry*/ entryId, /*stop*/ sl_current, /*limit*/ exitTP, /*comment*/ exitOrderComment);
          }
        }
      }
    }
    if ((((i_trailEnabled && (!isNa(sl_trail_prev))) && (!isNa(sl_current))) && (!isNa(sl_trail_prev_bar)))) {
      let segColor = (isLong ? color.new(color.aqua, 0) : color.new(color.fuchsia, 0));
      let trailHorizontal = rt.lineNew(sl_trail_prev_bar, sl_trail_prev, bar_index, sl_trail_prev, /*style*/ lineStyle.style_solid, /*color*/ segColor, /*width*/ 2);
      trackLine(rt, bx_trailHistoryLines, trailHorizontal, MAX_TRAIL_HISTORY_LINES);
      if ((sl_current !== sl_trail_prev)) {
        let trailVertical = rt.lineNew(bar_index, sl_trail_prev, bar_index, sl_current, /*style*/ lineStyle.style_solid, /*color*/ segColor, /*width*/ 2);
        trackLine(rt, bx_trailHistoryLines, trailVertical, MAX_TRAIL_HISTORY_LINES);
      }
    }
    sl_trail_prev = sl_current;
    sl_trail_prev_bar = bar_index;
  }
  if ((rt.strategy.position_size === 0)) {
    sl_current = null;
    sl_trail_prev = null;
    sl_trail_prev_bar = null;
  }
  if (barstate.isconfirmed) {
    cleanupTrackedEntries(rt);
  }
  rt.plot(((rt.strategy.position_size !== 0) ? sl_current : null), /*title*/ 'Active SL', /*color*/ color.new(color.red, 0), /*style*/ 'style_linebr', /*linewidth*/ 1);
  if (_cmp(rt.strategy.closedtrades, bx_drawnTrades, '>')) {
    const _start = _toNum(bx_drawnTrades), _end = _toNum(_sub(rt.strategy.closedtrades, 1));
    for (let i = _start; _start <= _end ? i <= _end : i >= _end; i += _start <= _end ? 1 : -1) {
      let eBar = rt.strategy.closedtrades.entry_bar_index(i);
      let xBar = rt.strategy.closedtrades.exit_bar_index(i);
      let ePrice = rt.strategy.closedtrades.entry_price(i);
      let xPrice = rt.strategy.closedtrades.exit_price(i);
      let isLong = _cmp(rt.strategy.closedtrades.size(i), 0, '>');
      let profit = (isLong ? _sub(xPrice, ePrice) : _sub(ePrice, xPrice));
      let lColor = (_cmp(profit, 0, '>=') ? color.new(color.green, 0) : color.new(color.red, 0));
      let idStr = _add('#', strTostring(_add(i, 1)));
      let tradePathLine = rt.lineNew(eBar, ePrice, xBar, xPrice, /*style*/ lineStyle.style_dotted, /*color*/ lColor, /*width*/ 2);
      trackLine(rt, bx_tradePathLines, tradePathLine, MAX_TRADE_PATH_LINES);
      if (i_compactChartAnnotations) {
        rt.labelNew(xBar, null, _add(idStr, (_cmp(profit, 0, '>=') ? '✓' : '✗')), /*yloc*/ (isLong ? rt.yloc.abovebar : rt.yloc.belowbar), /*style*/ (isLong ? labelStyle.style_label_down : labelStyle.style_label_up), /*color*/ color.new(lColor, 80), /*textcolor*/ color.white, /*size*/ rt.size.tiny);
      }
       else {
        rt.labelNew(xBar, xPrice, _add(idStr, (_cmp(profit, 0, '>=') ? ' ✓' : ' ✗')), /*style*/ (isLong ? labelStyle.style_label_down : labelStyle.style_label_up), /*color*/ color.new(lColor, 40), /*textcolor*/ color.white, /*size*/ rt.size.small);
      }
    }
    bx_drawnTrades = rt.strategy.closedtrades;
  }
  rt.plotshape((i_showEntryShapes && bx_entrySignalUp), /*title*/ 'Entry ▲', /*location*/ rt.location.belowbar, /*style*/ rt.shape.square, /*color*/ BX_ENTRY_COLOR, /*size*/ rt.size.tiny);
  rt.plotshape((i_showEntryShapes && bx_entrySignalDn), /*title*/ 'Entry ▼', /*location*/ rt.location.abovebar, /*style*/ rt.shape.square, /*color*/ BX_ENTRY_COLOR, /*size*/ rt.size.tiny);

  rt.state['BX_CONFIRM_LINE_STYLE'] = BX_CONFIRM_LINE_STYLE;
  rt.state['PHASE_NONE'] = PHASE_NONE;
  rt.state['PHASE_BUILDING'] = PHASE_BUILDING;
  rt.state['PHASE_CONFIRMED'] = PHASE_CONFIRMED;
  rt.state['DIR_UP'] = DIR_UP;
  rt.state['DIR_DOWN'] = DIR_DOWN;
  rt.state['GUIDE_BLUE'] = GUIDE_BLUE;
  rt.state['GUIDE_ORANGE'] = GUIDE_ORANGE;
  rt.state['MAX_PULLBACK_LOW_LINES'] = MAX_PULLBACK_LOW_LINES;
  rt.state['MAX_PULLBACK_LOW_INVALIDATED_LINES'] = MAX_PULLBACK_LOW_INVALIDATED_LINES;
  rt.state['MAX_PULLBACK_HIGH_LINES'] = MAX_PULLBACK_HIGH_LINES;
  rt.state['MAX_PULLBACK_HIGH_INVALIDATED_LINES'] = MAX_PULLBACK_HIGH_INVALIDATED_LINES;
  rt.state['MAX_PURPLE_IMPULSE_LINES'] = MAX_PURPLE_IMPULSE_LINES;
  rt.state['MAX_ENTRY_SIGNAL_LINES'] = MAX_ENTRY_SIGNAL_LINES;
  rt.state['MAX_TRAIL_HISTORY_LINES'] = MAX_TRAIL_HISTORY_LINES;
  rt.state['MAX_TRADE_PATH_LINES'] = MAX_TRADE_PATH_LINES;
  rt.state['MAX_STRUCTURE_HIGH_LINES'] = MAX_STRUCTURE_HIGH_LINES;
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
  rt.state['bx_lastEntryDepth'] = bx_lastEntryDepth;
  rt.state['bx_bestRetrace'] = bx_bestRetrace;
  rt.state['bx_bestRetraceBar'] = bx_bestRetraceBar;
  rt.state['bx_structureHigh'] = bx_structureHigh;
  rt.state['bx_structureHighBar'] = bx_structureHighBar;
  rt.state['bx_pullbackLowActive'] = bx_pullbackLowActive;
  rt.state['bx_pullbackLow'] = bx_pullbackLow;
  rt.state['bx_pullbackLowBar'] = bx_pullbackLowBar;
  rt.state['bx_pullbackLowCandidateActive'] = bx_pullbackLowCandidateActive;
  rt.state['bx_pullbackLowCandidate'] = bx_pullbackLowCandidate;
  rt.state['bx_pullbackLowCandidateBar'] = bx_pullbackLowCandidateBar;
  rt.state['bx_pullbackHighActive'] = bx_pullbackHighActive;
  rt.state['bx_pullbackHigh'] = bx_pullbackHigh;
  rt.state['bx_pullbackHighBar'] = bx_pullbackHighBar;
  rt.state['bx_pullbackHighCandidateActive'] = bx_pullbackHighCandidateActive;
  rt.state['bx_pullbackHighCandidate'] = bx_pullbackHighCandidate;
  rt.state['bx_pullbackHighCandidateBar'] = bx_pullbackHighCandidateBar;
  rt.state['bx_purpleTrend'] = bx_purpleTrend;
  rt.state['bx_purpleStartSide'] = bx_purpleStartSide;
  rt.state['bx_purpleStartLevel'] = bx_purpleStartLevel;
  rt.state['bx_purpleStartBar'] = bx_purpleStartBar;
  rt.state['bx_purpleHasOpposite'] = bx_purpleHasOpposite;
  rt.state['bx_purpleOppositeSide'] = bx_purpleOppositeSide;
  rt.state['bx_purpleOppositeLevel'] = bx_purpleOppositeLevel;
  rt.state['bx_purpleOppositeBar'] = bx_purpleOppositeBar;
  rt.state['bx_entryAttempts'] = bx_entryAttempts;
  rt.state['bx_drawnTrades'] = bx_drawnTrades;
  rt.state['bx_tradeSeq'] = bx_tradeSeq;
  rt.state['bx_entryBaseLines'] = bx_entryBaseLines;
  rt.state['bx_entryBaseLevels'] = bx_entryBaseLevels;
  rt.state['bx_entryBaseDirs'] = bx_entryBaseDirs;
  rt.state['bx_entryBaseActivationBars'] = bx_entryBaseActivationBars;
  rt.state['bx_entryBaseHighLevels'] = bx_entryBaseHighLevels;
  rt.state['bx_entryBaseHighBars'] = bx_entryBaseHighBars;
  rt.state['bx_trailHistoryLines'] = bx_trailHistoryLines;
  rt.state['bx_tradePathLines'] = bx_tradePathLines;
  rt.state['bx_entrySignalLines'] = bx_entrySignalLines;
  rt.state['bx_entrySignalLevels'] = bx_entrySignalLevels;
  rt.state['bx_entrySignalDirs'] = bx_entrySignalDirs;
  rt.state['bx_entrySignalActivationBars'] = bx_entrySignalActivationBars;
  rt.state['bx_pullbackLowLines'] = bx_pullbackLowLines;
  rt.state['bx_pullbackLowInvalidatedLines'] = bx_pullbackLowInvalidatedLines;
  rt.state['bx_pullbackLowLevels'] = bx_pullbackLowLevels;
  rt.state['bx_pullbackLowActivationBars'] = bx_pullbackLowActivationBars;
  rt.state['bx_pullbackLowInvalidatedLevels'] = bx_pullbackLowInvalidatedLevels;
  rt.state['bx_pullbackLowInvalidatedActivationBars'] = bx_pullbackLowInvalidatedActivationBars;
  rt.state['bx_pullbackHighLines'] = bx_pullbackHighLines;
  rt.state['bx_pullbackHighInvalidatedLines'] = bx_pullbackHighInvalidatedLines;
  rt.state['bx_pullbackHighLevels'] = bx_pullbackHighLevels;
  rt.state['bx_pullbackHighActivationBars'] = bx_pullbackHighActivationBars;
  rt.state['bx_pullbackHighInvalidatedLevels'] = bx_pullbackHighInvalidatedLevels;
  rt.state['bx_pullbackHighInvalidatedActivationBars'] = bx_pullbackHighInvalidatedActivationBars;
  rt.state['bx_purpleImpulseLines'] = bx_purpleImpulseLines;
  rt.state['bx_structureHighLines'] = bx_structureHighLines;
  rt.state['bx_structureHighLevels'] = bx_structureHighLevels;
  rt.state['bx_structureHighActivationBars'] = bx_structureHighActivationBars;
  rt.state['sl_current'] = sl_current;
  rt.state['sl_trail_prev'] = sl_trail_prev;
  rt.state['sl_trail_prev_bar'] = sl_trail_prev_bar;
  rt.state['bx_entryOrderSeq'] = bx_entryOrderSeq;
  rt.state['bx_entryIds'] = bx_entryIds;
  rt.state['bx_entryDirs'] = bx_entryDirs;
  rt.state['bx_entrySignalBars'] = bx_entrySignalBars;
  rt.state['bx_entryTpLevels'] = bx_entryTpLevels;
  rt.state['bx_entryGreenStartLevels'] = bx_entryGreenStartLevels;
}

const PINE_SETTINGS = {"strategy":"ArpaBox — Box Engine Strategy","inputs":[{"key":"▸ Box Engine::Enable","title":"Enable","group":"▸ Box Engine","type":"bool","defval":true,"value":true},{"key":"▸ Box Engine::Bar Limit","title":"Bar Limit","group":"▸ Box Engine","type":"int","defval":0,"value":0,"minval":"0","maxval":"100000","tooltip":"Only process the last N bars. 0 = no limit."},{"key":"▸ Box Engine::Swing Lookback","title":"Swing Lookback","group":"▸ Box Engine","type":"int","defval":20,"value":20,"minval":"1","maxval":"100","tooltip":"Candles on each side for swing high/low detection. 1 = most sensitive."},{"key":"▸ Box Engine::Confirm Ratio","title":"Confirm Ratio","group":"▸ Box Engine","type":"float","defval":0.4865,"value":0.4865,"minval":"0","maxval":"1","step":"0.05","tooltip":"Proportion of the range price must retrace to confirm (0.50 = 50%)."},{"key":"▸ Box Engine::Building","title":"Building","group":"▸ Box Engine","type":"color","defval":"#9d00ff","value":"#9d00ff"},{"key":"▸ Box Engine::Confirmed","title":"Confirmed","group":"▸ Box Engine","type":"color","defval":"#0084ff","value":"#0084ff"},{"key":"▸ Box Engine::Broken","title":"Broken","group":"▸ Box Engine","type":"color","defval":"#ffffff","value":"#ffffff"},{"key":"▸ Box Engine::Confirm Lines","title":"Confirm Lines","group":"▸ Box Engine","type":"color","defval":"#fff700","value":"#fff700"},{"key":"▸ Box Engine::Entry Signal","title":"Entry Signal","group":"▸ Box Engine","type":"color","defval":"#00FF00","value":"#00FF00"},{"key":"▸ Strategy::Show Entry Markers","title":"Show Entry Markers","group":"▸ Strategy","type":"bool","defval":true,"value":true},{"key":"▸ Strategy::Compact Chart Annotations","title":"Compact Chart Annotations","group":"▸ Strategy","type":"bool","defval":true,"value":true,"tooltip":"Reduce overlapping by hiding TradingView order comments and moving custom labels above/below bars."},{"key":"▸ Strategy::SL Mode","title":"SL Mode","group":"▸ Strategy","type":"string","defval":"SL By Box","value":"SL By Box","tooltip":"No SL = do not place any stop loss.\\nSL By Box = use the signal box floor/ceiling and ratchet on each new same-direction box.\\nSL By Bar = use the bar-based stop and trailing path."},{"key":"▸ Strategy::TP Mode","title":"TP Mode","group":"▸ Strategy","type":"string","defval":"TP By Break Box","value":"TP By Break Box","tooltip":"No TP = disable take profit behavior.\\nTP By Break Box = exit at the opposite edge of the signal box.\\nTP By Own Structure High Line = use the green structure-high line painted for that entry structure once it appears."},{"key":"▸ Strategy::TP Partial","title":"TP Partial","group":"▸ Strategy","type":"bool","defval":false,"value":false,"tooltip":"Close a percentage of the current remaining position on each qualifying TP event for the selected TP Mode."},{"key":"▸ Strategy::TP Partial %","title":"TP Partial %","group":"▸ Strategy","type":"int","defval":50,"value":50,"minval":"1","maxval":"100","tooltip":"Percentage of the current remaining position to close on each TP Partial event. Example: 50% means 100 -> 50 -> 25 -> 12.5."},{"key":"▸ Strategy::Max Attempts per Box","title":"Max Attempts per Box","group":"▸ Strategy","type":"int","defval":0,"value":0,"minval":"0","tooltip":"0 = unlimited. 1 = only the first entry signal per box is traded. 2 = at most two entries per box."},{"key":"▸ Guide Lines::Show Red Lines","title":"Show Red Lines","group":"▸ Guide Lines","type":"bool","defval":true,"value":true,"tooltip":"Entry-base lines. They mark the deepest retrace level of an entry setup before price revisits it and promotes the setup into a green structure-high line."},{"key":"▸ Guide Lines::Show Green Lines","title":"Show Green Lines","group":"▸ Guide Lines","type":"bool","defval":true,"value":true,"tooltip":"Structure-high lines. They appear after a red base line is revisited and represent the structure-high target used by the corresponding TP mode."},{"key":"▸ Guide Lines::Show Yellow Lines","title":"Show Yellow Lines","group":"▸ Guide Lines","type":"bool","defval":true,"value":true,"tooltip":"Entry-signal lines. They mark the high or low of the candle that produced the entry signal and stay visible until price retests that level."},{"key":"▸ Guide Lines::Show Blue Lines","title":"Show Blue Lines","group":"▸ Guide Lines","type":"bool","defval":true,"value":true,"tooltip":"Pullback-low lines. They represent confirmed or invalidated low candidates from downward pullbacks that rebound upward."},{"key":"▸ Guide Lines::Show Orange Lines","title":"Show Orange Lines","group":"▸ Guide Lines","type":"bool","defval":true,"value":true,"tooltip":"Pullback-high lines. They represent confirmed or invalidated high candidates from upward pullbacks that reverse downward."},{"key":"▸ Guide Lines::Show Purple Lines","title":"Show Purple Lines","group":"▸ Guide Lines","type":"bool","defval":true,"value":true},{"key":"▸ Strategy::Trailing SL","title":"Trailing SL","group":"▸ Strategy","type":"bool","defval":false,"value":false},{"key":"▸ Strategy::Trail: delay (bars)","title":"Trail: delay (bars)","group":"▸ Strategy","type":"int","defval":99999999,"value":99999999,"minval":"1"},{"key":"▸ Strategy::Trail: lookback (bars)","title":"Trail: lookback (bars)","group":"▸ Strategy","type":"int","defval":1,"value":1,"minval":"1"}],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS };
module.exports.PINE_DECL_KIND = "strategy";

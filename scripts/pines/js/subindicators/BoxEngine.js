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
  if (rt.state['MB_CONFIRM_LINE_STYLE'] === undefined) {
    rt.state['MB_CONFIRM_LINE_STYLE'] = lineStyle.style_dashed;
  }
  let MB_CONFIRM_LINE_STYLE = rt.state['MB_CONFIRM_LINE_STYLE'];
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
  if (rt.state['bx_confirmIdx'] === undefined) {
    rt.state['bx_confirmIdx'] = null;
  }
  let bx_confirmIdx = rt.state['bx_confirmIdx'];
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
  if (rt.state['mb_phase'] === undefined) {
    rt.state['mb_phase'] = PHASE_NONE;
  }
  let mb_phase = rt.state['mb_phase'];
  if (rt.state['mb_dir'] === undefined) {
    rt.state['mb_dir'] = 0;
  }
  let mb_dir = rt.state['mb_dir'];
  if (rt.state['mb_top'] === undefined) {
    rt.state['mb_top'] = null;
  }
  let mb_top = rt.state['mb_top'];
  if (rt.state['mb_bottom'] === undefined) {
    rt.state['mb_bottom'] = null;
  }
  let mb_bottom = rt.state['mb_bottom'];
  if (rt.state['mb_anchor'] === undefined) {
    rt.state['mb_anchor'] = null;
  }
  let mb_anchor = rt.state['mb_anchor'];
  if (rt.state['mb_extreme'] === undefined) {
    rt.state['mb_extreme'] = null;
  }
  let mb_extreme = rt.state['mb_extreme'];
  if (rt.state['mb_extremeIdx'] === undefined) {
    rt.state['mb_extremeIdx'] = null;
  }
  let mb_extremeIdx = rt.state['mb_extremeIdx'];
  if (rt.state['mb_confirmLvl'] === undefined) {
    rt.state['mb_confirmLvl'] = null;
  }
  let mb_confirmLvl = rt.state['mb_confirmLvl'];
  if (rt.state['mb_retrace'] === undefined) {
    rt.state['mb_retrace'] = null;
  }
  let mb_retrace = rt.state['mb_retrace'];
  if (rt.state['mb_retraceIdx'] === undefined) {
    rt.state['mb_retraceIdx'] = null;
  }
  let mb_retraceIdx = rt.state['mb_retraceIdx'];
  if (rt.state['mb_startIdx'] === undefined) {
    rt.state['mb_startIdx'] = null;
  }
  let mb_startIdx = rt.state['mb_startIdx'];
  if (rt.state['mb_barsSince'] === undefined) {
    rt.state['mb_barsSince'] = 0;
  }
  let mb_barsSince = rt.state['mb_barsSince'];
  if (rt.state['mb_locked'] === undefined) {
    rt.state['mb_locked'] = false;
  }
  let mb_locked = rt.state['mb_locked'];
  if (rt.state['mb_boxDraw'] === undefined) {
    rt.state['mb_boxDraw'] = null;
  }
  let mb_boxDraw = rt.state['mb_boxDraw'];
  if (rt.state['mb_midLine'] === undefined) {
    rt.state['mb_midLine'] = null;
  }
  let mb_midLine = rt.state['mb_midLine'];
  if (rt.state['mb_confirmVL'] === undefined) {
    rt.state['mb_confirmVL'] = null;
  }
  let mb_confirmVL = rt.state['mb_confirmVL'];

  rt.plot(null, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, 'none');
  let GRP_BOX = '▸ Box Engine';
  rt.state['GRP_BOX'] = GRP_BOX;
  let i_bxEnabled = rt.inputBool(true, 'Enable', _add(_add(_add(_add(_add(_add(_add('Consolidation box engine.\\n\\n', 'Lifecycle:\\n'), '1. BUILDING (purple): A swing was detected and the box is forming. '), 'The extreme can still expand with new candles.\\n\\n'), '2. CONFIRMED (blue): Price retraced enough (Confirm Ratio). '), 'Valid consolidation zone, awaiting breakout.\\n\\n'), '3. BROKEN (gray): A wick exceeded the box edge. '), 'It freezes and a new box starts from the retrace or the extreme.'), undefined, GRP_BOX);
  rt.state['i_bxEnabled'] = i_bxEnabled;
  let i_bxBarLimit = rt.inputInt(100, 'Bar Limit', 0, 100000, undefined, _add(_add('Only process the last N bars. Earlier bars are ignored entirely. ', '0 = no limit (process all bars). '), 'Values > 0 = less clutter and faster computation.'), undefined, GRP_BOX);
  rt.state['i_bxBarLimit'] = i_bxBarLimit;
  let i_bxLookback = rt.inputInt(1, 'Swing Lookback', 1, 100, undefined, 'Candles on each side for swing high/low detection. 1 = most sensitive', undefined, GRP_BOX);
  rt.state['i_bxLookback'] = i_bxLookback;
  let i_bxConfirmRatio = rt.inputFloat(0.5, 'Confirm Ratio', 0, 1, 0.05, 'Proportion of the range that price must retrace to confirm (0.50 = 50%)', undefined, GRP_BOX);
  rt.state['i_bxConfirmRatio'] = i_bxConfirmRatio;
  let BX_BUILD_COLOR = rt.inputColor(color.new('#9d00ff', 50), 'Building', 'Box under construction: a swing anchor was detected and the extreme can still expand with each new candle', undefined, GRP_BOX);
  rt.state['BX_BUILD_COLOR'] = BX_BUILD_COLOR;
  let BX_CONFIRM_COLOR = rt.inputColor(color.new('#0084ff', 50), 'Confirmed', 'Confirmed box: price retraced at least the Confirm Ratio of the range. Valid consolidation zone, awaiting breakout', undefined, GRP_BOX);
  rt.state['BX_CONFIRM_COLOR'] = BX_CONFIRM_COLOR;
  let BX_BROKEN_COLOR = rt.inputColor(color.new('#ffffff', 90), 'Broken', 'Broken box: a wick exceeded the top (break up) or pierced the bottom (break down). The box freezes', undefined, GRP_BOX);
  rt.state['BX_BROKEN_COLOR'] = BX_BROKEN_COLOR;
  let BX_CONFIRM_LINE_COLOR = rt.inputColor(color.new('#fff700', 0), 'Confirm Lines', 'Color for both the confirm ratio line and the vertical confirmation line', undefined, GRP_BOX);
  rt.state['BX_CONFIRM_LINE_COLOR'] = BX_CONFIRM_LINE_COLOR;
  let i_bxShowEntries = rt.inputBool(true, 'Show Entry Signals', _add(_add(_add('Square icons at potential entries after confirmation.\\n', 'Appears when price retraces to the confirm level and then '), 'breaks back in the trend direction (high > prev high for DIR_UP, '), 'low < prev low for DIR_DOWN).'), undefined, GRP_BOX);
  rt.state['i_bxShowEntries'] = i_bxShowEntries;
  let BX_ENTRY_COLOR = rt.inputColor(color.new(color.lime, 0), 'Entry Signal', 'Color for entry signal icons', undefined, GRP_BOX);
  rt.state['BX_ENTRY_COLOR'] = BX_ENTRY_COLOR;
  let i_mbEnabled = rt.inputBool(true, 'Show Mini Boxes', 'Draw nested mini boxes inside a confirmed parent box.', undefined, 'Mini Boxes');
  rt.state['i_mbEnabled'] = i_mbEnabled;
  let i_mbConfirmRatio = rt.inputFloat(0.5, 'Mini Confirm Ratio', 0, 1, 0.05, 'Retrace ratio required to confirm a mini box.', undefined, 'Mini Boxes');
  rt.state['i_mbConfirmRatio'] = i_mbConfirmRatio;
  let MB_BUILD_COLOR = color.new('#9fd8ff', 82);
  rt.state['MB_BUILD_COLOR'] = MB_BUILD_COLOR;
  let MB_CONFIRM_COLOR = color.new('#7fc8ff', 76);
  rt.state['MB_CONFIRM_COLOR'] = MB_CONFIRM_COLOR;
  let MB_BROKEN_COLOR = color.new('#ffffff', 95);
  rt.state['MB_BROKEN_COLOR'] = MB_BROKEN_COLOR;
  let MB_CONFIRM_LINE_COLOR = color.new('#dff3ff', 0);
  rt.state['MB_CONFIRM_LINE_COLOR'] = MB_CONFIRM_LINE_COLOR;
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
          bx_confirmIdx = null;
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
          bx_confirmIdx = null;
        }
      }
       else if ((bx_phase === PHASE_BUILDING)) {
        let bxBorderExp = false;
        if ((bx_dir === DIR_UP)) {
          if (_cmp(high, bx_top, '>')) {
            bx_top = _scalar(high);
            bxBorderExp = true;
          }
        }
         else {
          if (_cmp(low, bx_bottom, '<')) {
            bx_bottom = _scalar(low);
            bxBorderExp = true;
          }
        }
        let bxNewExt = false;
        if ((bx_dir === DIR_UP)) {
          if (_cmp(close, bx_extreme, '>')) {
            bx_extreme = _scalar(close);
            bx_extremeIdx = _scalar(time);
            bxNewExt = true;
          }
        }
         else {
          if (_cmp(close, bx_extreme, '<')) {
            bx_extreme = _scalar(close);
            bx_extremeIdx = _scalar(time);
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
            bx_top = bx_top;
            bx_bottom = _scalar(low);
            bx_extreme = _scalar(close);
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
            bx_entryRetraced = false;
            bx_lastEntryDepth = null;
            bx_bestRetrace = null;
            bx_bottom = bx_bottom;
            bx_top = _scalar(high);
            bx_extreme = _scalar(close);
            bx_extremeIdx = _scalar(time);
          }
          bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, bx_dir, i_bxConfirmRatio);
          bx_confirmIdx = null;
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
              bx_confirmIdx = _scalar(time);
              bx_confirmVL = rt.lineNew(time, bx_bottom, time, bx_top, BX_CONFIRM_LINE_COLOR, 1, BX_CONFIRM_LINE_STYLE, undefined, rt.xloc.bar_time);
              bx_entryRetraced = true;
              bx_lastEntryDepth = null;
              if ((bx_dir === DIR_UP)) {
                bx_retrace = _scalar(low);
                bx_retraceIdx = _scalar(time);
                bx_bestRetrace = _scalar(low);
              }
               else {
                bx_retrace = _scalar(high);
                bx_retraceIdx = _scalar(time);
                bx_bestRetrace = _scalar(high);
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
            bx_boxDraw = rt.boxNew(bx_startIdx, bx_top, time, bx_bottom, bxBrd, bxCol, 1, undefined, undefined, undefined, rt.xloc.bar_time);
          }
          if ((!isNa(bx_midLine))) {
            rt.lineSetXy1(bx_midLine, bx_startIdx, bx_confirmLvl);
            rt.lineSetXy2(bx_midLine, time, bx_confirmLvl);
          }
           else {
            bx_midLine = rt.lineNew(bx_startIdx, bx_confirmLvl, time, bx_confirmLvl, BX_CONFIRM_LINE_COLOR, 1, BX_CONFIRM_LINE_STYLE, undefined, rt.xloc.bar_time);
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
        if (i_bxShowEntries) {
          if ((bx_dir === DIR_UP)) {
            if ((isNa(bx_bestRetrace) || _cmp(low, bx_bestRetrace, '<'))) {
              bx_bestRetrace = _scalar(low);
            }
            if (_cmp(low, bx_confirmLvl, '<=')) {
              bx_entryRetraced = true;
            }
            if ((bx_entryRetraced && _cmp(high, rt.seriesGet(high, 1), '>'))) {
              if ((isNa(bx_lastEntryDepth) || _cmp(bx_bestRetrace, bx_lastEntryDepth, '<'))) {
                bx_entrySignalUp = true;
                bx_lastEntryDepth = bx_bestRetrace;
              }
              bx_entryRetraced = false;
            }
          }
           else {
            if ((isNa(bx_bestRetrace) || _cmp(high, bx_bestRetrace, '>'))) {
              bx_bestRetrace = _scalar(high);
            }
            if (_cmp(high, bx_confirmLvl, '>=')) {
              bx_entryRetraced = true;
            }
            if ((bx_entryRetraced && _cmp(low, rt.seriesGet(low, 1), '<'))) {
              if ((isNa(bx_lastEntryDepth) || _cmp(bx_bestRetrace, bx_lastEntryDepth, '>'))) {
                bx_entrySignalDn = true;
                bx_lastEntryDepth = bx_bestRetrace;
              }
              bx_entryRetraced = false;
            }
          }
        }
        if (i_mbEnabled) {
          if ((mb_phase === PHASE_NONE)) {
            let parentConfirmIdx = nz(bx_confirmIdx, time);
            let mbFoundLow = (((bx_dir === DIR_UP) && isSwingLow(rt, i_bxLookback)) && _cmp(rt.seriesGet(time, i_bxLookback), parentConfirmIdx, '>='));
            let mbFoundHigh = (((bx_dir === DIR_DOWN) && isSwingHigh(rt, i_bxLookback)) && _cmp(rt.seriesGet(time, i_bxLookback), parentConfirmIdx, '>='));
            if (mbFoundLow) {
              let aP = rt.seriesGet(low, i_bxLookback);
              let aI = rt.seriesGet(time, i_bxLookback);
              mb_phase = PHASE_BUILDING;
              mb_dir = DIR_UP;
              mb_anchor = aP;
              mb_startIdx = aI;
              mb_retrace = null;
              mb_retraceIdx = null;
              mb_bottom = aP;
              mb_top = aP;
              mb_extreme = aP;
              mb_extremeIdx = aI;
              let mbLastExp = i_bxLookback;
              const _start = _toNum(i_bxLookback), _end = _toNum(0);
              for (let j = _start; _start <= _end ? j <= _end : j >= _end; j += _start <= _end ? 1 : -1) {
                if (_cmp(rt.seriesGet(high, j), mb_top, '>')) {
                  mb_top = rt.seriesGet(high, j);
                  mbLastExp = j;
                }
                if (_cmp(rt.seriesGet(close, j), mb_extreme, '>')) {
                  mb_extreme = rt.seriesGet(close, j);
                  mb_extremeIdx = rt.seriesGet(time, j);
                }
              }
              mb_barsSince = mbLastExp;
              mb_locked = _cmp(mbLastExp, i_bxLookback, '>=');
              mb_confirmLvl = calcConfirmLevel(rt, mb_top, mb_bottom, DIR_UP, i_mbConfirmRatio);
            }
             else if (mbFoundHigh) {
              let aP = rt.seriesGet(high, i_bxLookback);
              let aI = rt.seriesGet(time, i_bxLookback);
              mb_phase = PHASE_BUILDING;
              mb_dir = DIR_DOWN;
              mb_anchor = aP;
              mb_startIdx = aI;
              mb_retrace = null;
              mb_retraceIdx = null;
              mb_top = aP;
              mb_bottom = aP;
              mb_extreme = aP;
              mb_extremeIdx = aI;
              let mbLastExp = i_bxLookback;
              const _start = _toNum(i_bxLookback), _end = _toNum(0);
              for (let j = _start; _start <= _end ? j <= _end : j >= _end; j += _start <= _end ? 1 : -1) {
                if (_cmp(rt.seriesGet(low, j), mb_bottom, '<')) {
                  mb_bottom = rt.seriesGet(low, j);
                  mbLastExp = j;
                }
                if (_cmp(rt.seriesGet(close, j), mb_extreme, '<')) {
                  mb_extreme = rt.seriesGet(close, j);
                  mb_extremeIdx = rt.seriesGet(time, j);
                }
              }
              mb_barsSince = mbLastExp;
              mb_locked = _cmp(mbLastExp, i_bxLookback, '>=');
              mb_confirmLvl = calcConfirmLevel(rt, mb_top, mb_bottom, DIR_DOWN, i_mbConfirmRatio);
            }
          }
           else if ((mb_phase === PHASE_BUILDING)) {
            let mbBorderExp = false;
            if ((mb_dir === DIR_UP)) {
              if (_cmp(high, mb_top, '>')) {
                mb_top = _scalar(high);
                mbBorderExp = true;
              }
            }
             else {
              if (_cmp(low, mb_bottom, '<')) {
                mb_bottom = _scalar(low);
                mbBorderExp = true;
              }
            }
            if ((mb_dir === DIR_UP)) {
              if (_cmp(close, mb_extreme, '>')) {
                mb_extreme = _scalar(close);
                mb_extremeIdx = _scalar(time);
              }
            }
             else {
              if (_cmp(close, mb_extreme, '<')) {
                mb_extreme = _scalar(close);
                mb_extremeIdx = _scalar(time);
              }
            }
            if (mbBorderExp) {
              mb_barsSince = 0;
              mb_locked = false;
            }
             else {
              mb_barsSince += 1;
            }
            if (((!mb_locked) && _cmp(mb_barsSince, i_bxLookback, '>='))) {
              mb_locked = true;
            }
            let mbBuildBreak = false;
            if (((mb_dir === DIR_UP) && _cmp(low, mb_bottom, '<'))) {
              mbBuildBreak = true;
            }
             else if (((mb_dir === DIR_DOWN) && _cmp(high, mb_top, '>'))) {
              mbBuildBreak = true;
            }
            if (mbBuildBreak) {
              if ((!isNa(mb_boxDraw))) {
                rt.boxSetRight(mb_boxDraw, time);
                rt.boxSetBgcolor(mb_boxDraw, MB_BROKEN_COLOR);
                rt.boxSetBorderColor(mb_boxDraw, color.new(MB_BROKEN_COLOR, 20));
              }
              if ((!isNa(mb_midLine))) {
                rt.lineSetX2(mb_midLine, time);
              }
              if ((!isNa(mb_confirmVL))) {
                rt.lineSetY1(mb_confirmVL, mb_bottom);
                rt.lineSetY2(mb_confirmVL, mb_top);
              }
              mb_boxDraw = null;
              mb_midLine = null;
              mb_confirmVL = null;
              if ((mb_dir === DIR_UP)) {
                let eI = nz(mb_extremeIdx, time);
                mb_phase = PHASE_BUILDING;
                mb_dir = DIR_DOWN;
                mb_anchor = mb_top;
                mb_startIdx = eI;
                mb_barsSince = 0;
                mb_locked = false;
                mb_retrace = null;
                mb_retraceIdx = null;
                mb_top = mb_top;
                mb_bottom = _scalar(low);
                mb_extreme = _scalar(close);
                mb_extremeIdx = _scalar(time);
              }
               else {
                let eI = nz(mb_extremeIdx, time);
                mb_phase = PHASE_BUILDING;
                mb_dir = DIR_UP;
                mb_anchor = mb_bottom;
                mb_startIdx = eI;
                mb_barsSince = 0;
                mb_locked = false;
                mb_retrace = null;
                mb_retraceIdx = null;
                mb_bottom = mb_bottom;
                mb_top = _scalar(high);
                mb_extreme = _scalar(close);
                mb_extremeIdx = _scalar(time);
              }
              mb_confirmLvl = calcConfirmLevel(rt, mb_top, mb_bottom, mb_dir, i_mbConfirmRatio);
            }
             else {
              if (mb_locked) {
                mb_confirmLvl = calcConfirmLevel(rt, mb_top, mb_bottom, mb_dir, i_mbConfirmRatio);
                let mbConf = false;
                if ((mb_dir === DIR_UP)) {
                  mbConf = _cmp(low, mb_confirmLvl, '<=');
                }
                 else {
                  mbConf = _cmp(high, mb_confirmLvl, '>=');
                }
                if (mbConf) {
                  mb_phase = PHASE_CONFIRMED;
                  mb_confirmVL = rt.lineNew(time, mb_bottom, time, mb_top, MB_CONFIRM_LINE_COLOR, 1, MB_CONFIRM_LINE_STYLE, undefined, rt.xloc.bar_time);
                  if ((mb_dir === DIR_UP)) {
                    mb_retrace = _scalar(low);
                    mb_retraceIdx = _scalar(time);
                  }
                   else {
                    mb_retrace = _scalar(high);
                    mb_retraceIdx = _scalar(time);
                  }
                }
              }
            }
            if ((mb_phase !== PHASE_NONE)) {
              let mbCol = ((mb_phase === PHASE_BUILDING) ? MB_BUILD_COLOR : MB_CONFIRM_COLOR);
              let mbBrd = color.new(mbCol, 10);
              if ((!isNa(mb_boxDraw))) {
                rt.boxSetRight(mb_boxDraw, time);
                rt.boxSetTop(mb_boxDraw, mb_top);
                rt.boxSetBottom(mb_boxDraw, mb_bottom);
                rt.boxSetBgcolor(mb_boxDraw, mbCol);
                rt.boxSetBorderColor(mb_boxDraw, mbBrd);
              }
               else {
                mb_boxDraw = rt.boxNew(mb_startIdx, mb_top, time, mb_bottom, mbBrd, mbCol, 1, undefined, undefined, undefined, rt.xloc.bar_time);
              }
              if ((!isNa(mb_midLine))) {
                rt.lineSetXy1(mb_midLine, mb_startIdx, mb_confirmLvl);
                rt.lineSetXy2(mb_midLine, time, mb_confirmLvl);
              }
               else {
                mb_midLine = rt.lineNew(mb_startIdx, mb_confirmLvl, time, mb_confirmLvl, MB_CONFIRM_LINE_COLOR, 1, MB_CONFIRM_LINE_STYLE, undefined, rt.xloc.bar_time);
              }
            }
          }
           else if ((mb_phase === PHASE_CONFIRMED)) {
            if ((mb_dir === DIR_UP)) {
              if ((isNa(mb_retrace) || _cmp(low, mb_retrace, '<'))) {
                mb_retrace = _scalar(low);
                mb_retraceIdx = _scalar(time);
              }
            }
             else {
              if ((isNa(mb_retrace) || _cmp(high, mb_retrace, '>'))) {
                mb_retrace = _scalar(high);
                mb_retraceIdx = _scalar(time);
              }
            }
            let mbBreak = 0;
            if ((mb_dir === DIR_UP)) {
              if (_cmp(high, mb_top, '>')) {
                mbBreak = 1;
              }
               else if (_cmp(low, mb_bottom, '<')) {
                mbBreak = _neg(1);
              }
            }
             else {
              if (_cmp(low, mb_bottom, '<')) {
                mbBreak = 1;
              }
               else if (_cmp(high, mb_top, '>')) {
                mbBreak = _neg(1);
              }
            }
            if ((mbBreak !== 0)) {
              if ((!isNa(mb_boxDraw))) {
                rt.boxSetRight(mb_boxDraw, time);
                rt.boxSetBgcolor(mb_boxDraw, MB_BROKEN_COLOR);
                rt.boxSetBorderColor(mb_boxDraw, color.new(MB_BROKEN_COLOR, 20));
              }
              if ((!isNa(mb_midLine))) {
                rt.lineSetX2(mb_midLine, time);
              }
              if ((!isNa(mb_confirmVL))) {
                rt.lineSetY1(mb_confirmVL, mb_bottom);
                rt.lineSetY2(mb_confirmVL, mb_top);
              }
              mb_boxDraw = null;
              mb_midLine = null;
              mb_confirmVL = null;
              if ((mbBreak === 1)) {
                if ((mb_dir === DIR_UP)) {
                  let rP = nz(mb_retrace, mb_bottom);
                  let rI = nz(mb_retraceIdx, time);
                  mb_phase = PHASE_BUILDING;
                  mb_dir = DIR_UP;
                  mb_anchor = rP;
                  mb_startIdx = rI;
                  mb_barsSince = 0;
                  mb_locked = false;
                  mb_retrace = null;
                  mb_retraceIdx = null;
                  mb_bottom = rP;
                  mb_top = _scalar(high);
                  mb_extreme = _scalar(close);
                  mb_extremeIdx = _scalar(time);
                }
                 else {
                  let rP = nz(mb_retrace, mb_top);
                  let rI = nz(mb_retraceIdx, time);
                  mb_phase = PHASE_BUILDING;
                  mb_dir = DIR_DOWN;
                  mb_anchor = rP;
                  mb_startIdx = rI;
                  mb_barsSince = 0;
                  mb_locked = false;
                  mb_retrace = null;
                  mb_retraceIdx = null;
                  mb_top = rP;
                  mb_bottom = _scalar(low);
                  mb_extreme = _scalar(close);
                  mb_extremeIdx = _scalar(time);
                }
              }
               else {
                if ((mb_dir === DIR_UP)) {
                  let eI = nz(mb_extremeIdx, time);
                  mb_phase = PHASE_BUILDING;
                  mb_dir = DIR_DOWN;
                  mb_anchor = mb_top;
                  mb_startIdx = eI;
                  mb_barsSince = 0;
                  mb_locked = false;
                  mb_retrace = null;
                  mb_retraceIdx = null;
                  mb_top = mb_top;
                  mb_bottom = _scalar(low);
                  mb_extreme = _scalar(close);
                  mb_extremeIdx = _scalar(time);
                }
                 else {
                  let eI = nz(mb_extremeIdx, time);
                  mb_phase = PHASE_BUILDING;
                  mb_dir = DIR_UP;
                  mb_anchor = mb_bottom;
                  mb_startIdx = eI;
                  mb_barsSince = 0;
                  mb_locked = false;
                  mb_retrace = null;
                  mb_retraceIdx = null;
                  mb_bottom = mb_bottom;
                  mb_top = _scalar(high);
                  mb_extreme = _scalar(close);
                  mb_extremeIdx = _scalar(time);
                }
              }
              mb_confirmLvl = calcConfirmLevel(rt, mb_top, mb_bottom, mb_dir, i_mbConfirmRatio);
            }
            let mbCol2 = ((mb_phase === PHASE_BUILDING) ? MB_BUILD_COLOR : MB_CONFIRM_COLOR);
            let mbBrd2 = color.new(mbCol2, 10);
            if ((!isNa(mb_boxDraw))) {
              rt.boxSetRight(mb_boxDraw, time);
              rt.boxSetTop(mb_boxDraw, mb_top);
              rt.boxSetBottom(mb_boxDraw, mb_bottom);
              rt.boxSetBgcolor(mb_boxDraw, mbCol2);
              rt.boxSetBorderColor(mb_boxDraw, mbBrd2);
            }
             else {
              mb_boxDraw = rt.boxNew(mb_startIdx, mb_top, time, mb_bottom, mbBrd2, mbCol2, 1, undefined, undefined, undefined, rt.xloc.bar_time);
            }
            if ((!isNa(mb_midLine))) {
              rt.lineSetXy1(mb_midLine, mb_startIdx, mb_confirmLvl);
              rt.lineSetXy2(mb_midLine, time, mb_confirmLvl);
            }
             else {
              mb_midLine = rt.lineNew(mb_startIdx, mb_confirmLvl, time, mb_confirmLvl, MB_CONFIRM_LINE_COLOR, 1, MB_CONFIRM_LINE_STYLE, undefined, rt.xloc.bar_time);
            }
            if ((!isNa(mb_confirmVL))) {
              rt.lineSetY1(mb_confirmVL, mb_bottom);
              rt.lineSetY2(mb_confirmVL, mb_top);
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
              bx_bottom = rP;
              bx_top = _scalar(high);
              bx_extreme = _scalar(close);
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
              bx_entryRetraced = false;
              bx_lastEntryDepth = null;
              bx_bestRetrace = null;
              bx_top = rP;
              bx_bottom = _scalar(low);
              bx_extreme = _scalar(close);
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
              bx_entryRetraced = false;
              bx_lastEntryDepth = null;
              bx_bestRetrace = null;
              bx_top = bx_top;
              bx_bottom = _scalar(low);
              bx_extreme = _scalar(close);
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
              bx_entryRetraced = false;
              bx_lastEntryDepth = null;
              bx_bestRetrace = null;
              bx_bottom = bx_bottom;
              bx_top = _scalar(high);
              bx_extreme = _scalar(close);
              bx_extremeIdx = _scalar(time);
            }
          }
          bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, bx_dir, i_bxConfirmRatio);
          bx_confirmIdx = null;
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
          bx_boxDraw = rt.boxNew(bx_startIdx, bx_top, time, bx_bottom, bxBrd2, bxCol2, 1, undefined, undefined, undefined, rt.xloc.bar_time);
        }
        if ((!isNa(bx_midLine))) {
          rt.lineSetXy1(bx_midLine, bx_startIdx, bx_confirmLvl);
          rt.lineSetXy2(bx_midLine, time, bx_confirmLvl);
        }
         else {
          bx_midLine = rt.lineNew(bx_startIdx, bx_confirmLvl, time, bx_confirmLvl, BX_CONFIRM_LINE_COLOR, 1, BX_CONFIRM_LINE_STYLE, undefined, rt.xloc.bar_time);
        }
        if ((!isNa(bx_confirmVL))) {
          rt.lineSetY1(bx_confirmVL, bx_bottom);
          rt.lineSetY2(bx_confirmVL, bx_top);
        }
      }
    }
    if ((((((!i_bxEnabled) || (!bx_inRange)) || (!i_mbEnabled)) || (bx_phase !== PHASE_CONFIRMED)) && (mb_phase !== PHASE_NONE))) {
      if ((!isNa(mb_boxDraw))) {
        rt.boxSetRight(mb_boxDraw, time);
        rt.boxSetBgcolor(mb_boxDraw, MB_BROKEN_COLOR);
        rt.boxSetBorderColor(mb_boxDraw, color.new(MB_BROKEN_COLOR, 20));
      }
      if ((!isNa(mb_midLine))) {
        rt.lineSetX2(mb_midLine, time);
      }
      if ((!isNa(mb_confirmVL))) {
        rt.lineSetY1(mb_confirmVL, mb_bottom);
        rt.lineSetY2(mb_confirmVL, mb_top);
      }
      mb_phase = PHASE_NONE;
      mb_dir = 0;
      mb_top = null;
      mb_bottom = null;
      mb_anchor = null;
      mb_extreme = null;
      mb_extremeIdx = null;
      mb_confirmLvl = null;
      mb_retrace = null;
      mb_retraceIdx = null;
      mb_startIdx = null;
      mb_barsSince = 0;
      mb_locked = false;
      mb_boxDraw = null;
      mb_midLine = null;
      mb_confirmVL = null;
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
  if ((((((i_bxEnabled && bx_inRange) && i_mbEnabled) && (bx_phase === PHASE_CONFIRMED)) && (mb_phase !== PHASE_NONE)) && (!isNa(mb_boxDraw)))) {
    let mbLiveTop = (((mb_phase === PHASE_BUILDING) && (mb_dir === DIR_UP)) ? pineMath.max(mb_top, high) : mb_top);
    let mbLiveBottom = (((mb_phase === PHASE_BUILDING) && (mb_dir === DIR_DOWN)) ? pineMath.min(mb_bottom, low) : mb_bottom);
    rt.boxSetRight(mb_boxDraw, time);
    rt.boxSetTop(mb_boxDraw, mbLiveTop);
    rt.boxSetBottom(mb_boxDraw, mbLiveBottom);
    if ((!isNa(mb_confirmVL))) {
      rt.lineSetY1(mb_confirmVL, mbLiveBottom);
      rt.lineSetY2(mb_confirmVL, mbLiveTop);
    }
    if ((!isNa(mb_midLine))) {
      let mbLiveConfirm = ((mb_dir === DIR_UP) ? _sub(mbLiveTop, _mul(_sub(mbLiveTop, mbLiveBottom), i_mbConfirmRatio)) : _add(mbLiveBottom, _mul(_sub(mbLiveTop, mbLiveBottom), i_mbConfirmRatio)));
      rt.lineSetXy1(mb_midLine, mb_startIdx, mbLiveConfirm);
      rt.lineSetXy2(mb_midLine, time, mbLiveConfirm);
    }
  }
  rt.plotshape((i_bxEnabled && bx_entrySignalUp), 'Entry ▲', rt.shape.square, rt.location.belowbar, BX_ENTRY_COLOR, undefined, undefined, undefined, undefined, rt.size.tiny);
  rt.plotshape((i_bxEnabled && bx_entrySignalDn), 'Entry ▼', rt.shape.square, rt.location.abovebar, BX_ENTRY_COLOR, undefined, undefined, undefined, undefined, rt.size.tiny);

  rt.state['BX_CONFIRM_LINE_STYLE'] = BX_CONFIRM_LINE_STYLE;
  rt.state['MB_CONFIRM_LINE_STYLE'] = MB_CONFIRM_LINE_STYLE;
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
  rt.state['bx_confirmIdx'] = bx_confirmIdx;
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
  rt.state['mb_phase'] = mb_phase;
  rt.state['mb_dir'] = mb_dir;
  rt.state['mb_top'] = mb_top;
  rt.state['mb_bottom'] = mb_bottom;
  rt.state['mb_anchor'] = mb_anchor;
  rt.state['mb_extreme'] = mb_extreme;
  rt.state['mb_extremeIdx'] = mb_extremeIdx;
  rt.state['mb_confirmLvl'] = mb_confirmLvl;
  rt.state['mb_retrace'] = mb_retrace;
  rt.state['mb_retraceIdx'] = mb_retraceIdx;
  rt.state['mb_startIdx'] = mb_startIdx;
  rt.state['mb_barsSince'] = mb_barsSince;
  rt.state['mb_locked'] = mb_locked;
  rt.state['mb_boxDraw'] = mb_boxDraw;
  rt.state['mb_midLine'] = mb_midLine;
  rt.state['mb_confirmVL'] = mb_confirmVL;
}

const PINE_SETTINGS = {"indicator":"Box Engine","inputs":[{"key":"▸ Box Engine::Enable","title":"Enable","group":"▸ Box Engine","type":"bool","defval":true,"value":true},{"key":"▸ Box Engine::Bar Limit","title":"Bar Limit","group":"▸ Box Engine","type":"int","defval":100,"value":100,"minval":"0","maxval":"100000"},{"key":"▸ Box Engine::Swing Lookback","title":"Swing Lookback","group":"▸ Box Engine","type":"int","defval":1,"value":1,"minval":"1","maxval":"100","tooltip":"Candles on each side for swing high/low detection. 1 = most sensitive"},{"key":"▸ Box Engine::Confirm Ratio","title":"Confirm Ratio","group":"▸ Box Engine","type":"float","defval":0.5,"value":0.5,"minval":"0","maxval":"1","step":"0.05","tooltip":"Proportion of the range that price must retrace to confirm (0.50 = 50%)"},{"key":"▸ Box Engine::Building","title":"Building","group":"▸ Box Engine","type":"color","defval":"#9d00ff","value":"#9d00ff","tooltip":"Box under construction: a swing anchor was detected and the extreme can still expand with each new candle"},{"key":"▸ Box Engine::Confirmed","title":"Confirmed","group":"▸ Box Engine","type":"color","defval":"#0084ff","value":"#0084ff"},{"key":"▸ Box Engine::Broken","title":"Broken","group":"▸ Box Engine","type":"color","defval":"#ffffff","value":"#ffffff","tooltip":"Broken box: a wick exceeded the top (break up) or pierced the bottom (break down). The box freezes"},{"key":"▸ Box Engine::Confirm Lines","title":"Confirm Lines","group":"▸ Box Engine","type":"color","defval":"#fff700","value":"#fff700","tooltip":"Color for both the confirm ratio line and the vertical confirmation line"},{"key":"▸ Box Engine::Show Entry Signals","title":"Show Entry Signals","group":"▸ Box Engine","type":"bool","defval":true,"value":true},{"key":"▸ Box Engine::Entry Signal","title":"Entry Signal","group":"▸ Box Engine","type":"color","defval":"#00FF00","value":"#00FF00","tooltip":"Color for entry signal icons"},{"key":"Mini Boxes::Show Mini Boxes","title":"Show Mini Boxes","group":"Mini Boxes","type":"bool","defval":true,"value":true,"tooltip":"Draw nested mini boxes inside a confirmed parent box."},{"key":"Mini Boxes::Mini Confirm Ratio","title":"Mini Confirm Ratio","group":"Mini Boxes","type":"float","defval":0.5,"value":0.5,"minval":"0","maxval":"1","step":"0.05","tooltip":"Retrace ratio required to confirm a mini box."}],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS };
module.exports.PINE_DECL_KIND = "indicator";

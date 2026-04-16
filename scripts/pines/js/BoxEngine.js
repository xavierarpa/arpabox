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

  rt.plot(null, /*display*/ display.none);
  let GRP_BOX = '▸ Box Engine';
  rt.state['GRP_BOX'] = GRP_BOX;
  let i_bxEnabled = rt.inputBool(true, 'Enable', /*group*/ GRP_BOX, /*tooltip*/ _add(_add(_add(_add(_add(_add(_add('Consolidation box engine.\\n\\n', 'Lifecycle:\\n'), '1. BUILDING (purple): A swing was detected and the box is forming. '), 'The extreme can still expand with new candles.\\n\\n'), '2. CONFIRMED (blue): Price retraced enough (Confirm Ratio). '), 'Valid consolidation zone, awaiting breakout.\\n\\n'), '3. BROKEN (gray): A wick exceeded the box edge. '), 'It freezes and a new box starts from the retrace or the extreme.'));
  rt.state['i_bxEnabled'] = i_bxEnabled;
  let i_bxBarLimit = rt.inputInt(100, 'Bar Limit', /*group*/ GRP_BOX, /*minval*/ 0, /*maxval*/ 100000, /*tooltip*/ _add(_add('Only process the last N bars. Earlier bars are ignored entirely. ', '0 = no limit (process all bars). '), 'Values > 0 = less clutter and faster computation.'));
  rt.state['i_bxBarLimit'] = i_bxBarLimit;
  let i_bxLookback = rt.inputInt(1, 'Swing Lookback', /*group*/ GRP_BOX, /*minval*/ 1, /*maxval*/ 100, /*tooltip*/ 'Candles on each side for swing high/low detection. 1 = most sensitive');
  rt.state['i_bxLookback'] = i_bxLookback;
  let i_bxConfirmRatio = rt.inputFloat(0.5, 'Confirm Ratio', /*group*/ GRP_BOX, /*minval*/ 0, /*maxval*/ 1, /*step*/ 0.05, /*tooltip*/ 'Proportion of the range that price must retrace to confirm (0.50 = 50%)');
  rt.state['i_bxConfirmRatio'] = i_bxConfirmRatio;
  let BX_BUILD_COLOR = rt.inputColor(color.new('#000000', 50), 'Building', /*group*/ GRP_BOX, /*tooltip*/ 'Box under construction: a swing anchor was detected and the extreme can still expand with each new candle');
  rt.state['BX_BUILD_COLOR'] = BX_BUILD_COLOR;
  let BX_CONFIRM_COLOR = rt.inputColor(color.new('#ffffff', 50), 'Confirmed', /*group*/ GRP_BOX, /*tooltip*/ 'Confirmed box: price retraced at least the Confirm Ratio of the range. Valid consolidation zone, awaiting breakout');
  rt.state['BX_CONFIRM_COLOR'] = BX_CONFIRM_COLOR;
  let BX_BROKEN_COLOR = rt.inputColor(color.new('#ffffff', 90), 'Broken', /*group*/ GRP_BOX, /*tooltip*/ 'Broken box: a wick exceeded the top (break up) or pierced the bottom (break down). The box freezes');
  rt.state['BX_BROKEN_COLOR'] = BX_BROKEN_COLOR;
  let BX_CONFIRM_LINE_COLOR = rt.inputColor(color.new('#ffffff', 0), 'Confirm Lines', /*group*/ GRP_BOX, /*tooltip*/ 'Color for both the confirm ratio line and the vertical confirmation line');
  rt.state['BX_CONFIRM_LINE_COLOR'] = BX_CONFIRM_LINE_COLOR;
  let i_bxShowEntries = rt.inputBool(true, 'Show Entry Signals', /*group*/ GRP_BOX, /*tooltip*/ _add(_add(_add('Square icons at potential entries after confirmation.\\n', 'Appears when price retraces to the confirm level and then '), 'breaks back in the trend direction (high > prev high for DIR_UP, '), 'low < prev low for DIR_DOWN).'));
  rt.state['i_bxShowEntries'] = i_bxShowEntries;
  let BX_ENTRY_COLOR = rt.inputColor(color.new(color.lime, 0), 'Entry Signal', /*group*/ GRP_BOX, /*tooltip*/ 'Color for entry signal icons');
  rt.state['BX_ENTRY_COLOR'] = BX_ENTRY_COLOR;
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
}

const PINE_SETTINGS = {"indicator": "ArpaBox — Box Engine [Test]", "inputs": [{"key": "▸ Box Engine::Enable", "var": "i_bxEnabled", "group": "▸ Box Engine", "title": "Enable", "type": "bool", "value": true, "default": true, "tooltip": ""}, {"key": "▸ Box Engine::Bar Limit", "var": "i_bxBarLimit", "group": "▸ Box Engine", "title": "Bar Limit", "type": "int", "value": 100, "default": 100, "min": 0, "max": 100000, "tooltip": ""}, {"key": "▸ Box Engine::Swing Lookback", "var": "i_bxLookback", "group": "▸ Box Engine", "title": "Swing Lookback", "type": "int", "value": 1, "default": 1, "min": 1, "max": 100, "tooltip": "Candles on each side for swing high/low detection. 1 = most sensitive"}, {"key": "▸ Box Engine::Confirm Ratio", "var": "i_bxConfirmRatio", "group": "▸ Box Engine", "title": "Confirm Ratio", "type": "float", "value": 0.5, "default": 0.5, "min": 0, "max": 1, "step": 0.05, "tooltip": "Proportion of the range that price must retrace to confirm (0.50 = 50%)"}, {"key": "▸ Box Engine::Building", "var": "BX_BUILD_COLOR", "group": "▸ Box Engine", "title": "Building", "type": "color", "value": "#0000007F", "default": "#0000007F", "tooltip": "Box under construction: a swing anchor was detected and the extreme can still expand with each new candle"}, {"key": "▸ Box Engine::Confirmed", "var": "BX_CONFIRM_COLOR", "group": "▸ Box Engine", "title": "Confirmed", "type": "color", "value": "#FFFFFF7F", "default": "#FFFFFF7F", "tooltip": "Confirmed box: price retraced at least the Confirm Ratio of the range. Valid consolidation zone, awaiting breakout"}, {"key": "▸ Box Engine::Broken", "var": "BX_BROKEN_COLOR", "group": "▸ Box Engine", "title": "Broken", "type": "color", "value": "#FFFFFF19", "default": "#FFFFFF19", "tooltip": "Broken box: a wick exceeded the top (break up) or pierced the bottom (break down). The box freezes"}, {"key": "▸ Box Engine::Confirm Lines", "var": "BX_CONFIRM_LINE_COLOR", "group": "▸ Box Engine", "title": "Confirm Lines", "type": "color", "value": "#FFFFFFFF", "default": "#FFFFFFFF", "tooltip": "Color for both the confirm ratio line and the vertical confirmation line"}, {"key": "▸ Box Engine::Show Entry Signals", "var": "i_bxShowEntries", "group": "▸ Box Engine", "title": "Show Entry Signals", "type": "bool", "value": true, "default": true, "tooltip": ""}, {"key": "▸ Box Engine::Entry Signal", "var": "BX_ENTRY_COLOR", "group": "▸ Box Engine", "title": "Entry Signal", "type": "color", "value": "#00FF00FF", "default": "#00FF00FF", "tooltip": "Color for entry signal icons"}], "styles": [{"key": "BX_CONFIRM_LINE_STYLE", "name": "Box Confirm Line Style", "type": "string", "value": "solid", "default": "solid"}]};

module.exports = { pineMain, PINE_SETTINGS };

"""Auto-generated from Pine Script v5 by pine2py."""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any

from pine2py.runtime import (
    PineRuntime, na, nz, _cmp, _add, _sub, _mul, _div, _mod, _neg, str_tostring, Series,
    ta, color, line as line_mod, box as box_mod, label as label_mod,
    array as array_mod, str_ as str_mod, format_ as format_mod,
    barstate, bar_index_series, time_series,
    math_ as pine_math, strategy,
)


def isSwingLow(rt: PineRuntime, lb: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    result = False
    if _cmp(bar_index, _mul(lb, 2), '>='):
        pivotLow = rt.series_get(low, lb)
        isLowest = True
        for j in range(int(0), int(_mul(lb, 2)) + 1):
            if _cmp(rt.series_get(low, j), pivotLow, '<'):
                isLowest = False
                break
        result = isLowest
    return result


def isSwingHigh(rt: PineRuntime, lb: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    result = False
    if _cmp(bar_index, _mul(lb, 2), '>='):
        pivotHigh = rt.series_get(high, lb)
        isHighest = True
        for j in range(int(0), int(_mul(lb, 2)) + 1):
            if _cmp(rt.series_get(high, j), pivotHigh, '>'):
                isHighest = False
                break
        result = isHighest
    return result


def calcConfirmLevel(rt: PineRuntime, bTop: float | None, bBottom: float | None, dir: int | None, ratio: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    DIR_UP = rt.state.get('DIR_UP')
    h = _sub(bTop, bBottom)
    return (_sub(bTop, _mul(h, ratio)) if (dir == DIR_UP) else _add(bBottom, _mul(h, ratio)))


def pine_main(rt: PineRuntime) -> None:
    """Executes one bar of the indicator."""
    open = rt.open
    high = rt.high
    low = rt.low
    close = rt.close
    volume = rt.volume
    time = rt.time
    bar_index = rt.bar_index
    last_bar_index = rt.last_bar_index
    strategy = rt.strategy
    timeframe = rt.timeframe

    if 'BX_CONFIRM_LINE_STYLE' not in rt.state:
        rt.state['BX_CONFIRM_LINE_STYLE'] = line_mod.style_solid
    BX_CONFIRM_LINE_STYLE = rt.state['BX_CONFIRM_LINE_STYLE']
    if 'PHASE_NONE' not in rt.state:
        rt.state['PHASE_NONE'] = 0
    PHASE_NONE = rt.state['PHASE_NONE']
    if 'PHASE_BUILDING' not in rt.state:
        rt.state['PHASE_BUILDING'] = 1
    PHASE_BUILDING = rt.state['PHASE_BUILDING']
    if 'PHASE_CONFIRMED' not in rt.state:
        rt.state['PHASE_CONFIRMED'] = 2
    PHASE_CONFIRMED = rt.state['PHASE_CONFIRMED']
    if 'DIR_UP' not in rt.state:
        rt.state['DIR_UP'] = 1
    DIR_UP = rt.state['DIR_UP']
    if 'DIR_DOWN' not in rt.state:
        rt.state['DIR_DOWN'] = _neg(1)
    DIR_DOWN = rt.state['DIR_DOWN']
    if 'bx_phase' not in rt.state:
        rt.state['bx_phase'] = PHASE_NONE
    bx_phase = rt.state['bx_phase']
    if 'bx_dir' not in rt.state:
        rt.state['bx_dir'] = 0
    bx_dir = rt.state['bx_dir']
    if 'bx_top' not in rt.state:
        rt.state['bx_top'] = None
    bx_top = rt.state['bx_top']
    if 'bx_bottom' not in rt.state:
        rt.state['bx_bottom'] = None
    bx_bottom = rt.state['bx_bottom']
    if 'bx_anchor' not in rt.state:
        rt.state['bx_anchor'] = None
    bx_anchor = rt.state['bx_anchor']
    if 'bx_extreme' not in rt.state:
        rt.state['bx_extreme'] = None
    bx_extreme = rt.state['bx_extreme']
    if 'bx_extremeIdx' not in rt.state:
        rt.state['bx_extremeIdx'] = None
    bx_extremeIdx = rt.state['bx_extremeIdx']
    if 'bx_confirmLvl' not in rt.state:
        rt.state['bx_confirmLvl'] = None
    bx_confirmLvl = rt.state['bx_confirmLvl']
    if 'bx_retrace' not in rt.state:
        rt.state['bx_retrace'] = None
    bx_retrace = rt.state['bx_retrace']
    if 'bx_retraceIdx' not in rt.state:
        rt.state['bx_retraceIdx'] = None
    bx_retraceIdx = rt.state['bx_retraceIdx']
    if 'bx_startIdx' not in rt.state:
        rt.state['bx_startIdx'] = None
    bx_startIdx = rt.state['bx_startIdx']
    if 'bx_barsSince' not in rt.state:
        rt.state['bx_barsSince'] = 0
    bx_barsSince = rt.state['bx_barsSince']
    if 'bx_locked' not in rt.state:
        rt.state['bx_locked'] = False
    bx_locked = rt.state['bx_locked']
    if 'bx_boxDraw' not in rt.state:
        rt.state['bx_boxDraw'] = None
    bx_boxDraw = rt.state['bx_boxDraw']
    if 'bx_midLine' not in rt.state:
        rt.state['bx_midLine'] = None
    bx_midLine = rt.state['bx_midLine']
    if 'bx_confirmVL' not in rt.state:
        rt.state['bx_confirmVL'] = None
    bx_confirmVL = rt.state['bx_confirmVL']
    if 'bx_entryRetraced' not in rt.state:
        rt.state['bx_entryRetraced'] = False
    bx_entryRetraced = rt.state['bx_entryRetraced']

    rt.plot(None, display=display.none)
    GRP_BOX = '▸ Box Engine'
    rt.state['GRP_BOX'] = GRP_BOX
    i_bxEnabled = rt.input_bool(True, 'Enable', group=GRP_BOX, tooltip=_add(_add(_add(_add(_add(_add(_add('Consolidation box engine.\\n\\n', 'Lifecycle:\\n'), '1. BUILDING (purple): A swing was detected and the box is forming. '), 'The extreme can still expand with new candles.\\n\\n'), '2. CONFIRMED (blue): Price retraced enough (Confirm Ratio). '), 'Valid consolidation zone, awaiting breakout.\\n\\n'), '3. BROKEN (gray): A wick exceeded the box edge. '), 'It freezes and a new box starts from the retrace or the extreme.'))
    rt.state['i_bxEnabled'] = i_bxEnabled
    i_bxBarLimit = rt.input_int(100, 'Bar Limit', group=GRP_BOX, minval=0, maxval=100000, tooltip=_add(_add('Only process the last N bars. Earlier bars are ignored entirely. ', '0 = no limit (process all bars). '), 'Values > 0 = less clutter and faster computation.'))
    rt.state['i_bxBarLimit'] = i_bxBarLimit
    i_bxLookback = rt.input_int(1, 'Swing Lookback', group=GRP_BOX, minval=1, maxval=100, tooltip='Candles on each side for swing high/low detection. 1 = most sensitive')
    rt.state['i_bxLookback'] = i_bxLookback
    i_bxConfirmRatio = rt.input_float(0.5, 'Confirm Ratio', group=GRP_BOX, minval=0, maxval=1, step=0.05, tooltip='Proportion of the range that price must retrace to confirm (0.50 = 50%)')
    rt.state['i_bxConfirmRatio'] = i_bxConfirmRatio
    BX_BUILD_COLOR = rt.input_color(color.new('#000000', 50), 'Building', group=GRP_BOX, tooltip='Box under construction: a swing anchor was detected and the extreme can still expand with each new candle')
    rt.state['BX_BUILD_COLOR'] = BX_BUILD_COLOR
    BX_CONFIRM_COLOR = rt.input_color(color.new('#ffffff', 50), 'Confirmed', group=GRP_BOX, tooltip='Confirmed box: price retraced at least the Confirm Ratio of the range. Valid consolidation zone, awaiting breakout')
    rt.state['BX_CONFIRM_COLOR'] = BX_CONFIRM_COLOR
    BX_BROKEN_COLOR = rt.input_color(color.new('#ffffff', 90), 'Broken', group=GRP_BOX, tooltip='Broken box: a wick exceeded the top (break up) or pierced the bottom (break down). The box freezes')
    rt.state['BX_BROKEN_COLOR'] = BX_BROKEN_COLOR
    BX_CONFIRM_LINE_COLOR = rt.input_color(color.new('#ffffff', 0), 'Confirm Lines', group=GRP_BOX, tooltip='Color for both the confirm ratio line and the vertical confirmation line')
    rt.state['BX_CONFIRM_LINE_COLOR'] = BX_CONFIRM_LINE_COLOR
    i_bxShowEntries = rt.input_bool(True, 'Show Entry Signals', group=GRP_BOX, tooltip=_add(_add(_add('Square icons at potential entries after confirmation.\\n', 'Appears when price retraces to the confirm level and then '), 'breaks back in the trend direction (high > prev high for DIR_UP, '), 'low < prev low for DIR_DOWN).'))
    rt.state['i_bxShowEntries'] = i_bxShowEntries
    BX_ENTRY_COLOR = rt.input_color(color.new(color.lime, 0), 'Entry Signal', group=GRP_BOX, tooltip='Color for entry signal icons')
    rt.state['BX_ENTRY_COLOR'] = BX_ENTRY_COLOR
    bx_inRange = ((i_bxBarLimit == 0) or _cmp(bar_index, _sub(last_bar_index, i_bxBarLimit), '>='))
    rt.state['bx_inRange'] = bx_inRange
    bx_entrySignalUp = False
    rt.state['bx_entrySignalUp'] = bx_entrySignalUp
    bx_entrySignalDn = False
    rt.state['bx_entrySignalDn'] = bx_entrySignalDn
    if barstate.isconfirmed:
        if (i_bxEnabled and bx_inRange):
            if (bx_phase == PHASE_NONE):
                bxFoundLow = isSwingLow(rt, i_bxLookback)
                bxFoundHigh = isSwingHigh(rt, i_bxLookback)
                if (bxFoundLow and (not bxFoundHigh)):
                    aP = rt.series_get(low, i_bxLookback)
                    aI = rt.series_get(time, i_bxLookback)
                    bx_phase = PHASE_BUILDING
                    bx_dir = DIR_UP
                    bx_anchor = aP
                    bx_startIdx = aI
                    bx_retrace = None
                    bx_retraceIdx = None
                    bx_bottom = aP
                    bx_top = aP
                    bx_extreme = aP
                    bx_extremeIdx = aI
                    bxLastExp = i_bxLookback
                    for j in range(int(i_bxLookback), int(0) + 1):
                        if _cmp(rt.series_get(high, j), bx_top, '>'):
                            bx_top = rt.series_get(high, j)
                            bxLastExp = j
                        if _cmp(rt.series_get(close, j), bx_extreme, '>'):
                            bx_extreme = rt.series_get(close, j)
                            bx_extremeIdx = rt.series_get(time, j)
                    bx_barsSince = bxLastExp
                    bx_locked = _cmp(bxLastExp, i_bxLookback, '>=')
                    bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, DIR_UP, i_bxConfirmRatio)
                elif (bxFoundHigh and (not bxFoundLow)):
                    aP = rt.series_get(high, i_bxLookback)
                    aI = rt.series_get(time, i_bxLookback)
                    bx_phase = PHASE_BUILDING
                    bx_dir = DIR_DOWN
                    bx_anchor = aP
                    bx_startIdx = aI
                    bx_retrace = None
                    bx_retraceIdx = None
                    bx_top = aP
                    bx_bottom = aP
                    bx_extreme = aP
                    bx_extremeIdx = aI
                    bxLastExp = i_bxLookback
                    for j in range(int(i_bxLookback), int(0) + 1):
                        if _cmp(rt.series_get(low, j), bx_bottom, '<'):
                            bx_bottom = rt.series_get(low, j)
                            bxLastExp = j
                        if _cmp(rt.series_get(close, j), bx_extreme, '<'):
                            bx_extreme = rt.series_get(close, j)
                            bx_extremeIdx = rt.series_get(time, j)
                    bx_barsSince = bxLastExp
                    bx_locked = _cmp(bxLastExp, i_bxLookback, '>=')
                    bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, DIR_DOWN, i_bxConfirmRatio)
            elif (bx_phase == PHASE_BUILDING):
                bxBorderExp = False
                if (bx_dir == DIR_UP):
                    if _cmp(high, bx_top, '>'):
                        bx_top = high
                        bxBorderExp = True
                else:
                    if _cmp(low, bx_bottom, '<'):
                        bx_bottom = low
                        bxBorderExp = True
                bxNewExt = False
                if (bx_dir == DIR_UP):
                    if _cmp(close, bx_extreme, '>'):
                        bx_extreme = close
                        bx_extremeIdx = time
                        bxNewExt = True
                else:
                    if _cmp(close, bx_extreme, '<'):
                        bx_extreme = close
                        bx_extremeIdx = time
                        bxNewExt = True
                if bxBorderExp:
                    bx_barsSince = 0
                    bx_locked = False
                else:
                    bx_barsSince += 1
                if ((not bx_locked) and _cmp(bx_barsSince, i_bxLookback, '>=')):
                    bx_locked = True
                bxBuildBreak = False
                if ((bx_dir == DIR_UP) and _cmp(low, bx_bottom, '<')):
                    bxBuildBreak = True
                elif ((bx_dir == DIR_DOWN) and _cmp(high, bx_top, '>')):
                    bxBuildBreak = True
                if bxBuildBreak:
                    if (not na(bx_boxDraw)):
                        rt.box_set_right(bx_boxDraw, time)
                        rt.box_set_bgcolor(bx_boxDraw, BX_BROKEN_COLOR)
                        rt.box_set_border_color(bx_boxDraw, color.new(BX_BROKEN_COLOR, 20))
                    if (not na(bx_midLine)):
                        rt.line_set_x2(bx_midLine, time)
                    if (not na(bx_confirmVL)):
                        rt.line_set_y1(bx_confirmVL, bx_bottom)
                        rt.line_set_y2(bx_confirmVL, bx_top)
                    bx_boxDraw = None
                    bx_midLine = None
                    bx_confirmVL = None
                    if (bx_dir == DIR_UP):
                        eI = nz(bx_extremeIdx, time)
                        bx_phase = PHASE_BUILDING
                        bx_dir = DIR_DOWN
                        bx_anchor = bx_top
                        bx_startIdx = eI
                        bx_barsSince = 0
                        bx_locked = False
                        bx_retrace = None
                        bx_retraceIdx = None
                        bx_entryRetraced = False
                        bx_top = bx_top
                        bx_bottom = low
                        bx_extreme = close
                        bx_extremeIdx = time
                    else:
                        eI = nz(bx_extremeIdx, time)
                        bx_phase = PHASE_BUILDING
                        bx_dir = DIR_UP
                        bx_anchor = bx_bottom
                        bx_startIdx = eI
                        bx_barsSince = 0
                        bx_locked = False
                        bx_retrace = None
                        bx_retraceIdx = None
                        bx_entryRetraced = False
                        bx_bottom = bx_bottom
                        bx_top = high
                        bx_extreme = close
                        bx_extremeIdx = time
                    bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, bx_dir, i_bxConfirmRatio)
                else:
                    if bx_locked:
                        bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, bx_dir, i_bxConfirmRatio)
                        bxConf = False
                        if (bx_dir == DIR_UP):
                            bxConf = _cmp(low, bx_confirmLvl, '<=')
                        else:
                            bxConf = _cmp(high, bx_confirmLvl, '>=')
                        if bxConf:
                            bx_phase = PHASE_CONFIRMED
                            bx_confirmVL = rt.line_new(time, bx_bottom, time, bx_top, color=BX_CONFIRM_LINE_COLOR, style=BX_CONFIRM_LINE_STYLE, width=1, xloc=rt.xloc.bar_time)
                            bx_entryRetraced = True
                            if (bx_dir == DIR_UP):
                                bx_retrace = low
                                bx_retraceIdx = time
                            else:
                                bx_retrace = high
                                bx_retraceIdx = time
                if (bx_phase != PHASE_NONE):
                    bxCol = (BX_BUILD_COLOR if (bx_phase == PHASE_BUILDING) else BX_CONFIRM_COLOR)
                    bxBrd = color.new(bxCol, 20)
                    if (not na(bx_boxDraw)):
                        rt.box_set_right(bx_boxDraw, time)
                        rt.box_set_top(bx_boxDraw, bx_top)
                        rt.box_set_bottom(bx_boxDraw, bx_bottom)
                        rt.box_set_bgcolor(bx_boxDraw, bxCol)
                        rt.box_set_border_color(bx_boxDraw, bxBrd)
                    else:
                        bx_boxDraw = rt.box_new(bx_startIdx, bx_top, time, bx_bottom, border_color=bxBrd, bgcolor=bxCol, border_width=1, xloc=rt.xloc.bar_time)
                    if (not na(bx_midLine)):
                        rt.line_set_xy1(bx_midLine, bx_startIdx, bx_confirmLvl)
                        rt.line_set_xy2(bx_midLine, time, bx_confirmLvl)
                    else:
                        bx_midLine = rt.line_new(bx_startIdx, bx_confirmLvl, time, bx_confirmLvl, color=BX_CONFIRM_LINE_COLOR, style=BX_CONFIRM_LINE_STYLE, width=1, xloc=rt.xloc.bar_time)
            elif (bx_phase == PHASE_CONFIRMED):
                if (bx_dir == DIR_UP):
                    if (na(bx_retrace) or _cmp(low, bx_retrace, '<')):
                        bx_retrace = low
                        bx_retraceIdx = time
                else:
                    if (na(bx_retrace) or _cmp(high, bx_retrace, '>')):
                        bx_retrace = high
                        bx_retraceIdx = time
                if i_bxShowEntries:
                    if (bx_dir == DIR_UP):
                        if _cmp(low, bx_confirmLvl, '<='):
                            bx_entryRetraced = True
                        if (bx_entryRetraced and _cmp(high, rt.series_get(high, 1), '>')):
                            bx_entrySignalUp = True
                            bx_entryRetraced = False
                    else:
                        if _cmp(high, bx_confirmLvl, '>='):
                            bx_entryRetraced = True
                        if (bx_entryRetraced and _cmp(low, rt.series_get(low, 1), '<')):
                            bx_entrySignalDn = True
                            bx_entryRetraced = False
                bxBreak = 0
                if (bx_dir == DIR_UP):
                    if _cmp(high, bx_top, '>'):
                        bxBreak = 1
                    elif _cmp(low, bx_bottom, '<'):
                        bxBreak = _neg(1)
                else:
                    if _cmp(low, bx_bottom, '<'):
                        bxBreak = 1
                    elif _cmp(high, bx_top, '>'):
                        bxBreak = _neg(1)
                if (bxBreak != 0):
                    if (not na(bx_boxDraw)):
                        rt.box_set_right(bx_boxDraw, time)
                        rt.box_set_bgcolor(bx_boxDraw, BX_BROKEN_COLOR)
                        rt.box_set_border_color(bx_boxDraw, color.new(BX_BROKEN_COLOR, 20))
                    if (not na(bx_midLine)):
                        rt.line_set_x2(bx_midLine, time)
                    if (not na(bx_confirmVL)):
                        rt.line_set_y1(bx_confirmVL, bx_bottom)
                        rt.line_set_y2(bx_confirmVL, bx_top)
                    bx_boxDraw = None
                    bx_midLine = None
                    bx_confirmVL = None
                    if (bxBreak == 1):
                        if (bx_dir == DIR_UP):
                            rP = nz(bx_retrace, bx_bottom)
                            rI = nz(bx_retraceIdx, time)
                            bx_phase = PHASE_BUILDING
                            bx_dir = DIR_UP
                            bx_anchor = rP
                            bx_startIdx = rI
                            bx_barsSince = 0
                            bx_locked = False
                            bx_retrace = None
                            bx_retraceIdx = None
                            bx_entryRetraced = False
                            bx_bottom = rP
                            bx_top = high
                            bx_extreme = close
                            bx_extremeIdx = time
                        else:
                            rP = nz(bx_retrace, bx_top)
                            rI = nz(bx_retraceIdx, time)
                            bx_phase = PHASE_BUILDING
                            bx_dir = DIR_DOWN
                            bx_anchor = rP
                            bx_startIdx = rI
                            bx_barsSince = 0
                            bx_locked = False
                            bx_retrace = None
                            bx_retraceIdx = None
                            bx_entryRetraced = False
                            bx_top = rP
                            bx_bottom = low
                            bx_extreme = close
                            bx_extremeIdx = time
                    else:
                        if (bx_dir == DIR_UP):
                            eI = nz(bx_extremeIdx, time)
                            bx_phase = PHASE_BUILDING
                            bx_dir = DIR_DOWN
                            bx_anchor = bx_top
                            bx_startIdx = eI
                            bx_barsSince = 0
                            bx_locked = False
                            bx_retrace = None
                            bx_retraceIdx = None
                            bx_entryRetraced = False
                            bx_top = bx_top
                            bx_bottom = low
                            bx_extreme = close
                            bx_extremeIdx = time
                        else:
                            eI = nz(bx_extremeIdx, time)
                            bx_phase = PHASE_BUILDING
                            bx_dir = DIR_UP
                            bx_anchor = bx_bottom
                            bx_startIdx = eI
                            bx_barsSince = 0
                            bx_locked = False
                            bx_retrace = None
                            bx_retraceIdx = None
                            bx_entryRetraced = False
                            bx_bottom = bx_bottom
                            bx_top = high
                            bx_extreme = close
                            bx_extremeIdx = time
                    bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, bx_dir, i_bxConfirmRatio)
                bxCol2 = (BX_BUILD_COLOR if (bx_phase == PHASE_BUILDING) else BX_CONFIRM_COLOR)
                bxBrd2 = color.new(bxCol2, 20)
                if (not na(bx_boxDraw)):
                    rt.box_set_right(bx_boxDraw, time)
                    rt.box_set_top(bx_boxDraw, bx_top)
                    rt.box_set_bottom(bx_boxDraw, bx_bottom)
                    rt.box_set_bgcolor(bx_boxDraw, bxCol2)
                    rt.box_set_border_color(bx_boxDraw, bxBrd2)
                else:
                    bx_boxDraw = rt.box_new(bx_startIdx, bx_top, time, bx_bottom, border_color=bxBrd2, bgcolor=bxCol2, border_width=1, xloc=rt.xloc.bar_time)
                if (not na(bx_midLine)):
                    rt.line_set_xy1(bx_midLine, bx_startIdx, bx_confirmLvl)
                    rt.line_set_xy2(bx_midLine, time, bx_confirmLvl)
                else:
                    bx_midLine = rt.line_new(bx_startIdx, bx_confirmLvl, time, bx_confirmLvl, color=BX_CONFIRM_LINE_COLOR, style=BX_CONFIRM_LINE_STYLE, width=1, xloc=rt.xloc.bar_time)
                if (not na(bx_confirmVL)):
                    rt.line_set_y1(bx_confirmVL, bx_bottom)
                    rt.line_set_y2(bx_confirmVL, bx_top)
    if (((i_bxEnabled and bx_inRange) and (bx_phase != PHASE_NONE)) and (not na(bx_boxDraw))):
        bxLiveTop = (pine_math.max(bx_top, high) if ((bx_phase == PHASE_BUILDING) and (bx_dir == DIR_UP)) else bx_top)
        bxLiveBottom = (pine_math.min(bx_bottom, low) if ((bx_phase == PHASE_BUILDING) and (bx_dir == DIR_DOWN)) else bx_bottom)
        rt.box_set_right(bx_boxDraw, time)
        rt.box_set_top(bx_boxDraw, bxLiveTop)
        rt.box_set_bottom(bx_boxDraw, bxLiveBottom)
        if (not na(bx_confirmVL)):
            rt.line_set_y1(bx_confirmVL, bxLiveBottom)
            rt.line_set_y2(bx_confirmVL, bxLiveTop)
        if (not na(bx_midLine)):
            bxLiveConfirm = (_sub(bxLiveTop, _mul(_sub(bxLiveTop, bxLiveBottom), i_bxConfirmRatio)) if (bx_dir == DIR_UP) else _add(bxLiveBottom, _mul(_sub(bxLiveTop, bxLiveBottom), i_bxConfirmRatio)))
            rt.line_set_xy1(bx_midLine, bx_startIdx, bxLiveConfirm)
            rt.line_set_xy2(bx_midLine, time, bxLiveConfirm)
    rt.plotshape((i_bxEnabled and bx_entrySignalUp), title='Entry ▲', location=rt.location.belowbar, style=rt.shape.square, color=BX_ENTRY_COLOR, size=rt.size.tiny)
    rt.plotshape((i_bxEnabled and bx_entrySignalDn), title='Entry ▼', location=rt.location.abovebar, style=rt.shape.square, color=BX_ENTRY_COLOR, size=rt.size.tiny)

    rt.state['BX_CONFIRM_LINE_STYLE'] = BX_CONFIRM_LINE_STYLE
    rt.state['PHASE_NONE'] = PHASE_NONE
    rt.state['PHASE_BUILDING'] = PHASE_BUILDING
    rt.state['PHASE_CONFIRMED'] = PHASE_CONFIRMED
    rt.state['DIR_UP'] = DIR_UP
    rt.state['DIR_DOWN'] = DIR_DOWN
    rt.state['bx_phase'] = bx_phase
    rt.state['bx_dir'] = bx_dir
    rt.state['bx_top'] = bx_top
    rt.state['bx_bottom'] = bx_bottom
    rt.state['bx_anchor'] = bx_anchor
    rt.state['bx_extreme'] = bx_extreme
    rt.state['bx_extremeIdx'] = bx_extremeIdx
    rt.state['bx_confirmLvl'] = bx_confirmLvl
    rt.state['bx_retrace'] = bx_retrace
    rt.state['bx_retraceIdx'] = bx_retraceIdx
    rt.state['bx_startIdx'] = bx_startIdx
    rt.state['bx_barsSince'] = bx_barsSince
    rt.state['bx_locked'] = bx_locked
    rt.state['bx_boxDraw'] = bx_boxDraw
    rt.state['bx_midLine'] = bx_midLine
    rt.state['bx_confirmVL'] = bx_confirmVL
    rt.state['bx_entryRetraced'] = bx_entryRetraced

PINE_SETTINGS = {'indicator': 'ArpaBox — Box Engine [Test]', 'inputs': [{'key': '▸ Box Engine::Enable', 'var': 'i_bxEnabled', 'group': '▸ Box Engine', 'title': 'Enable', 'type': 'bool', 'value': True, 'default': True, 'tooltip': ''}, {'key': '▸ Box Engine::Bar Limit', 'var': 'i_bxBarLimit', 'group': '▸ Box Engine', 'title': 'Bar Limit', 'type': 'int', 'value': 100, 'default': 100, 'min': 0, 'max': 100000, 'tooltip': ''}, {'key': '▸ Box Engine::Swing Lookback', 'var': 'i_bxLookback', 'group': '▸ Box Engine', 'title': 'Swing Lookback', 'type': 'int', 'value': 1, 'default': 1, 'min': 1, 'max': 100, 'tooltip': 'Candles on each side for swing high/low detection. 1 = most sensitive'}, {'key': '▸ Box Engine::Confirm Ratio', 'var': 'i_bxConfirmRatio', 'group': '▸ Box Engine', 'title': 'Confirm Ratio', 'type': 'float', 'value': 0.5, 'default': 0.5, 'min': 0, 'max': 1, 'step': 0.05, 'tooltip': 'Proportion of the range that price must retrace to confirm (0.50 = 50%)'}, {'key': '▸ Box Engine::Building', 'var': 'BX_BUILD_COLOR', 'group': '▸ Box Engine', 'title': 'Building', 'type': 'color', 'value': '#0000007F', 'default': '#0000007F', 'tooltip': 'Box under construction: a swing anchor was detected and the extreme can still expand with each new candle'}, {'key': '▸ Box Engine::Confirmed', 'var': 'BX_CONFIRM_COLOR', 'group': '▸ Box Engine', 'title': 'Confirmed', 'type': 'color', 'value': '#FFFFFF7F', 'default': '#FFFFFF7F', 'tooltip': 'Confirmed box: price retraced at least the Confirm Ratio of the range. Valid consolidation zone, awaiting breakout'}, {'key': '▸ Box Engine::Broken', 'var': 'BX_BROKEN_COLOR', 'group': '▸ Box Engine', 'title': 'Broken', 'type': 'color', 'value': '#FFFFFF19', 'default': '#FFFFFF19', 'tooltip': 'Broken box: a wick exceeded the top (break up) or pierced the bottom (break down). The box freezes'}, {'key': '▸ Box Engine::Confirm Lines', 'var': 'BX_CONFIRM_LINE_COLOR', 'group': '▸ Box Engine', 'title': 'Confirm Lines', 'type': 'color', 'value': '#FFFFFFFF', 'default': '#FFFFFFFF', 'tooltip': 'Color for both the confirm ratio line and the vertical confirmation line'}, {'key': '▸ Box Engine::Show Entry Signals', 'var': 'i_bxShowEntries', 'group': '▸ Box Engine', 'title': 'Show Entry Signals', 'type': 'bool', 'value': True, 'default': True, 'tooltip': ''}, {'key': '▸ Box Engine::Entry Signal', 'var': 'BX_ENTRY_COLOR', 'group': '▸ Box Engine', 'title': 'Entry Signal', 'type': 'color', 'value': '#00FF00FF', 'default': '#00FF00FF', 'tooltip': 'Color for entry signal icons'}], 'styles': [{'key': 'BX_CONFIRM_LINE_STYLE', 'name': 'Box Confirm Line Style', 'type': 'string', 'value': 'solid', 'default': 'solid'}]}

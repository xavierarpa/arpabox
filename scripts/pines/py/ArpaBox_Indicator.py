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
        for j in (range(int(0), int(_mul(lb, 2)) + 1) if int(0) <= int(_mul(lb, 2)) else range(int(0), int(_mul(lb, 2)) - 1, -1)):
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
        for j in (range(int(0), int(_mul(lb, 2)) + 1) if int(0) <= int(_mul(lb, 2)) else range(int(0), int(_mul(lb, 2)) - 1, -1)):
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


def pv_f_addBox(rt: PineRuntime, _leftT: int | None, pv__top: float | None, pv__bot: float | None, _brd: str | None, _bg: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    pb_bots = rt.state.get('pb_bots')
    pb_boxes = rt.state.get('pb_boxes')
    pb_tops = rt.state.get('pb_tops')
    pv__bx = rt.box_new(_leftT, pv__top, time, pv__bot, border_color=_brd, bgcolor=_bg, border_width=1, border_style=line_mod.style_solid, xloc=rt.xloc.bar_time)
    rt.array_push(pb_boxes, pv__bx)
    rt.array_push(pb_tops, pv__top)
    return rt.array_push(pb_bots, pv__bot)


def f_findBreak(rt: PineRuntime, _level: float | None, _isSupp: bool):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    pv_i_lookback = rt.state.get('pv_i_lookback')
    _breakK = _neg(1)
    if _cmp(pv_i_lookback, 1, '>'):
        for k in (range(int(_sub(pv_i_lookback, 1)), int(0) + 1) if int(_sub(pv_i_lookback, 1)) <= int(0) else range(int(_sub(pv_i_lookback, 1)), int(0) - 1, -1)):
            _broken = (_cmp(rt.series_get(low, k), _level, '<') if _isSupp else _cmp(rt.series_get(high, k), _level, '>'))
            if _broken:
                _breakK = k
                break
    return _breakK


def f_addAB(rt: PineRuntime, _level: float | None, _isSupp: bool):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    COL_AB_ACTIVE = rt.state.get('COL_AB_ACTIVE')
    COL_AB_BROKEN = rt.state.get('COL_AB_BROKEN')
    ab_levels = rt.state.get('ab_levels')
    ab_lines = rt.state.get('ab_lines')
    ab_supp = rt.state.get('ab_supp')
    pv_i_lookback = rt.state.get('pv_i_lookback')
    _ln = rt.line_new(rt.series_get(time, pv_i_lookback), _level, time, _level, color=COL_AB_ACTIVE, style=line_mod.style_solid, width=1, xloc=rt.xloc.bar_time)
    _breakK = f_findBreak(rt, _level, _isSupp)
    if _cmp(_breakK, 0, '>='):
        rt.line_set_x2(_ln, rt.series_get(time, _breakK))
        return rt.line_set_color(_ln, COL_AB_BROKEN)
    else:
        rt.array_push(ab_lines, _ln)
        rt.array_push(ab_levels, _level)
        return rt.array_push(ab_supp, _isSupp)


def pv_f_drawLink(rt: PineRuntime, _x1: int | None, _y1: float | None, _x2: int | None, _y2: float | None, pv__col: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    return rt.line_new(_x1, _y1, _x2, _y2, color=pv__col, width=2)


def f_clsHigh(rt: PineRuntime, _ph: float | None, _ref: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    return ('High' if na(_ref) else ('HH' if _cmp(_ph, _ref, '>') else 'LH'))


def f_clsLow(rt: PineRuntime, _pl: float | None, _ref: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    return ('Low' if na(_ref) else ('HL' if _cmp(_pl, _ref, '>') else 'LL'))


def f_colForCls(rt: PineRuntime, st__cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    COL_HH = rt.state.get('COL_HH')
    COL_HL = rt.state.get('COL_HL')
    COL_INIT = rt.state.get('COL_INIT')
    COL_LH = rt.state.get('COL_LH')
    COL_LL = rt.state.get('COL_LL')
    _sw_val = st__cls
    if _sw_val == 'HH':
        return COL_HH
    elif _sw_val == 'HL':
        return COL_HL
    elif _sw_val == 'LH':
        return COL_LH
    elif _sw_val == 'LL':
        return COL_LL
    else:
        return COL_INIT


def f_idxCls(rt: PineRuntime, st__cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    _sw_val = st__cls
    if _sw_val == 'HH':
        return 0
    elif _sw_val == 'HL':
        return 1
    elif _sw_val == 'LH':
        return 2
    elif _sw_val == 'LL':
        return 3
    else:
        return 0


def f_incCls(rt: PineRuntime, st__cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    ids = rt.state.get('ids')
    _i = f_idxCls(rt, st__cls)
    _v = _add(rt.array_get(ids, _i), 1)
    rt.array_set(ids, _i, _v)
    return _v


def f_decCls(rt: PineRuntime, st__cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    ids = rt.state.get('ids')
    _i = f_idxCls(rt, st__cls)
    return rt.array_set(ids, _i, _sub(rt.array_get(ids, _i), 1))


def st_f_drawLink(rt: PineRuntime, _fromT: int | None, _fromV: float | None, _toT: int | None, _toV: float | None, st__cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    i_showLK = rt.state.get('i_showLK')
    _ln = None
    if (i_showLK and (not na(_fromT))):
        _ln = rt.line_new(_fromT, _fromV, _toT, _toV, color=f_colForCls(rt, st__cls), width=2, xloc=rt.xloc.bar_time)
    return _ln


def f_labelH(rt: PineRuntime, _bi: int | None, _price: float | None, st__cls: str | None, st__id: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    i_showLabels = rt.state.get('i_showLabels')
    _lbl = None
    if i_showLabels:
        _txt = (_add(_add(st__cls, '\\n'), str_tostring(st__id)) if _cmp(st__id, 0, '>') else st__cls)
        _lbl = rt.label_new(_bi, _price, _txt, color=color.new(f_colForCls(rt, st__cls), 60), textcolor=color.white, size=rt.size.small, style=label_mod.style_label_down)
    return _lbl


def f_labelL(rt: PineRuntime, _bi: int | None, _price: float | None, st__cls: str | None, st__id: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    i_showLabels = rt.state.get('i_showLabels')
    _lbl = None
    if i_showLabels:
        _txt = (_add(_add(st__cls, '\\n'), str_tostring(st__id)) if _cmp(st__id, 0, '>') else st__cls)
        _lbl = rt.label_new(_bi, _price, _txt, color=color.new(f_colForCls(rt, st__cls), 60), textcolor=color.white, size=rt.size.small, style=label_mod.style_label_up)
    return _lbl


def st_f_addBox(rt: PineRuntime, _leftT: int | None, st__top: float | None, st__bot: float | None, _brd: str | None, _bg: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    sb_bots = rt.state.get('sb_bots')
    sb_boxes = rt.state.get('sb_boxes')
    sb_tops = rt.state.get('sb_tops')
    st__bx = rt.box_new(_leftT, st__top, time, st__bot, border_color=_brd, bgcolor=_bg, border_width=1, border_style=line_mod.style_solid, xloc=rt.xloc.bar_time)
    _k = _sub(rt.array_size(sb_boxes), 1)
    while _cmp(_k, 0, '>='):
        if (_cmp(rt.array_get(sb_tops, _k), st__top, '<=') and _cmp(rt.array_get(sb_bots, _k), st__bot, '>=')):
            rt.box_delete(rt.array_get(sb_boxes, _k))
            rt.array_remove(sb_boxes, _k)
            rt.array_remove(sb_tops, _k)
            rt.array_remove(sb_bots, _k)
        _k -= 1
    rt.array_push(sb_boxes, st__bx)
    rt.array_push(sb_tops, st__top)
    return rt.array_push(sb_bots, st__bot)


def f_isContained(rt: PineRuntime, st__top: float | None, st__bot: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    sb_bots = rt.state.get('sb_bots')
    sb_tops = rt.state.get('sb_tops')
    _hit = False
    if _cmp(rt.array_size(sb_tops), 0, '>'):
        for _k in (range(int(0), int(_sub(rt.array_size(sb_tops), 1)) + 1) if int(0) <= int(_sub(rt.array_size(sb_tops), 1)) else range(int(0), int(_sub(rt.array_size(sb_tops), 1)) - 1, -1)):
            if (_cmp(rt.array_get(sb_tops, _k), st__top, '>=') and _cmp(rt.array_get(sb_bots, _k), st__bot, '<=')):
                _hit = True
                break
    return _hit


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
    if 'ab_lines' not in rt.state:
        rt.state['ab_lines'] = rt.array_new()
    ab_lines = rt.state['ab_lines']
    if 'ab_levels' not in rt.state:
        rt.state['ab_levels'] = rt.array_new()
    ab_levels = rt.state['ab_levels']
    if 'ab_supp' not in rt.state:
        rt.state['ab_supp'] = rt.array_new()
    ab_supp = rt.state['ab_supp']
    if 'id_h' not in rt.state:
        rt.state['id_h'] = 0
    id_h = rt.state['id_h']
    if 'id_l' not in rt.state:
        rt.state['id_l'] = 0
    id_l = rt.state['id_l']
    if 'lastH' not in rt.state:
        rt.state['lastH'] = None
    lastH = rt.state['lastH']
    if 'lastHB' not in rt.state:
        rt.state['lastHB'] = None
    lastHB = rt.state['lastHB']
    if 'lastHT' not in rt.state:
        rt.state['lastHT'] = None
    lastHT = rt.state['lastHT']
    if 'lastL' not in rt.state:
        rt.state['lastL'] = None
    lastL = rt.state['lastL']
    if 'lastLB' not in rt.state:
        rt.state['lastLB'] = None
    lastLB = rt.state['lastLB']
    if 'lastLT' not in rt.state:
        rt.state['lastLT'] = None
    lastLT = rt.state['lastLT']
    if 'anchorH' not in rt.state:
        rt.state['anchorH'] = None
    anchorH = rt.state['anchorH']
    if 'anchorHB' not in rt.state:
        rt.state['anchorHB'] = None
    anchorHB = rt.state['anchorHB']
    if 'anchorHT' not in rt.state:
        rt.state['anchorHT'] = None
    anchorHT = rt.state['anchorHT']
    if 'anchorL' not in rt.state:
        rt.state['anchorL'] = None
    anchorL = rt.state['anchorL']
    if 'anchorLB' not in rt.state:
        rt.state['anchorLB'] = None
    anchorLB = rt.state['anchorLB']
    if 'anchorLT' not in rt.state:
        rt.state['anchorLT'] = None
    anchorLT = rt.state['anchorLT']
    if 'deepestL' not in rt.state:
        rt.state['deepestL'] = None
    deepestL = rt.state['deepestL']
    if 'highestH' not in rt.state:
        rt.state['highestH'] = None
    highestH = rt.state['highestH']
    if 'pb_boxes' not in rt.state:
        rt.state['pb_boxes'] = rt.array_new()
    pb_boxes = rt.state['pb_boxes']
    if 'pb_tops' not in rt.state:
        rt.state['pb_tops'] = rt.array_new()
    pb_tops = rt.state['pb_tops']
    if 'pb_bots' not in rt.state:
        rt.state['pb_bots'] = rt.array_new()
    pb_bots = rt.state['pb_bots']
    if 'st_dir' not in rt.state:
        rt.state['st_dir'] = 0
    st_dir = rt.state['st_dir']
    if 'st_swH' not in rt.state:
        rt.state['st_swH'] = None
    st_swH = rt.state['st_swH']
    if 'st_swHt' not in rt.state:
        rt.state['st_swHt'] = None
    st_swHt = rt.state['st_swHt']
    if 'st_swHbi' not in rt.state:
        rt.state['st_swHbi'] = None
    st_swHbi = rt.state['st_swHbi']
    if 'st_swL' not in rt.state:
        rt.state['st_swL'] = None
    st_swL = rt.state['st_swL']
    if 'st_swLt' not in rt.state:
        rt.state['st_swLt'] = None
    st_swLt = rt.state['st_swLt']
    if 'st_swLbi' not in rt.state:
        rt.state['st_swLbi'] = None
    st_swLbi = rt.state['st_swLbi']
    if 'st_swHprev' not in rt.state:
        rt.state['st_swHprev'] = None
    st_swHprev = rt.state['st_swHprev']
    if 'st_swLprev' not in rt.state:
        rt.state['st_swLprev'] = None
    st_swLprev = rt.state['st_swLprev']
    if 'st_pLbl' not in rt.state:
        rt.state['st_pLbl'] = None
    st_pLbl = rt.state['st_pLbl']
    if 'st_pLK' not in rt.state:
        rt.state['st_pLK'] = None
    st_pLK = rt.state['st_pLK']
    if 'st_pCls' not in rt.state:
        rt.state['st_pCls'] = None
    st_pCls = rt.state['st_pCls']
    if 'ids' not in rt.state:
        rt.state['ids'] = rt.array_from(0, 0, 0, 0)
    ids = rt.state['ids']
    if 'st_clsH' not in rt.state:
        rt.state['st_clsH'] = None
    st_clsH = rt.state['st_clsH']
    if 'st_clsL' not in rt.state:
        rt.state['st_clsL'] = None
    st_clsL = rt.state['st_clsL']
    if 'st_deepL' not in rt.state:
        rt.state['st_deepL'] = None
    st_deepL = rt.state['st_deepL']
    if 'st_deepLt' not in rt.state:
        rt.state['st_deepLt'] = None
    st_deepLt = rt.state['st_deepLt']
    if 'st_deepH' not in rt.state:
        rt.state['st_deepH'] = None
    st_deepH = rt.state['st_deepH']
    if 'st_deepHt' not in rt.state:
        rt.state['st_deepHt'] = None
    st_deepHt = rt.state['st_deepHt']
    if 'sb_boxes' not in rt.state:
        rt.state['sb_boxes'] = rt.array_new()
    sb_boxes = rt.state['sb_boxes']
    if 'sb_tops' not in rt.state:
        rt.state['sb_tops'] = rt.array_new()
    sb_tops = rt.state['sb_tops']
    if 'sb_bots' not in rt.state:
        rt.state['sb_bots'] = rt.array_new()
    sb_bots = rt.state['sb_bots']
    if 'st_pBoxTop' not in rt.state:
        rt.state['st_pBoxTop'] = None
    st_pBoxTop = rt.state['st_pBoxTop']
    if 'st_pBoxBot' not in rt.state:
        rt.state['st_pBoxBot'] = None
    st_pBoxBot = rt.state['st_pBoxBot']
    if 'st_pBox' not in rt.state:
        rt.state['st_pBox'] = None
    st_pBox = rt.state['st_pBox']

    BX_GRP_BOX = '▸ Box Engine'
    rt.state['BX_GRP_BOX'] = BX_GRP_BOX
    i_bxEnabled = rt.input_bool(True, 'Enable', group=BX_GRP_BOX, tooltip=_add(_add(_add(_add(_add(_add(_add('Consolidation box engine.\\n\\n', 'Lifecycle:\\n'), '1. BUILDING (purple): A swing was detected and the box is forming. '), 'The extreme can still expand with new candles.\\n\\n'), '2. CONFIRMED (blue): Price retraced enough (Confirm Ratio). '), 'Valid consolidation zone, awaiting breakout.\\n\\n'), '3. BROKEN (gray): A wick exceeded the box edge. '), 'It freezes and a new box starts from the retrace or the extreme.'))
    rt.state['i_bxEnabled'] = i_bxEnabled
    i_bxBarLimit = rt.input_int(100, 'Bar Limit', group=BX_GRP_BOX, minval=0, maxval=100000, tooltip=_add(_add('Only process the last N bars. Earlier bars are ignored entirely. ', '0 = no limit (process all bars). '), 'Values > 0 = less clutter and faster computation.'))
    rt.state['i_bxBarLimit'] = i_bxBarLimit
    i_bxLookback = rt.input_int(1, 'Swing Lookback', group=BX_GRP_BOX, minval=1, maxval=100, tooltip='Candles on each side for swing high/low detection. 1 = most sensitive')
    rt.state['i_bxLookback'] = i_bxLookback
    i_bxConfirmRatio = rt.input_float(0.5, 'Confirm Ratio', group=BX_GRP_BOX, minval=0, maxval=1, step=0.05, tooltip='Proportion of the range that price must retrace to confirm (0.50 = 50%)')
    rt.state['i_bxConfirmRatio'] = i_bxConfirmRatio
    BX_BUILD_COLOR = rt.input_color(color.new('#000000', 50), 'Building', group=BX_GRP_BOX, tooltip='Box under construction: a swing anchor was detected and the extreme can still expand with each new candle')
    rt.state['BX_BUILD_COLOR'] = BX_BUILD_COLOR
    BX_CONFIRM_COLOR = rt.input_color(color.new('#ffffff', 50), 'Confirmed', group=BX_GRP_BOX, tooltip='Confirmed box: price retraced at least the Confirm Ratio of the range. Valid consolidation zone, awaiting breakout')
    rt.state['BX_CONFIRM_COLOR'] = BX_CONFIRM_COLOR
    BX_BROKEN_COLOR = rt.input_color(color.new('#ffffff', 90), 'Broken', group=BX_GRP_BOX, tooltip='Broken box: a wick exceeded the top (break up) or pierced the bottom (break down). The box freezes')
    rt.state['BX_BROKEN_COLOR'] = BX_BROKEN_COLOR
    BX_CONFIRM_LINE_COLOR = rt.input_color(color.new('#ffffff', 0), 'Confirm Lines', group=BX_GRP_BOX, tooltip='Color for both the confirm ratio line and the vertical confirmation line')
    rt.state['BX_CONFIRM_LINE_COLOR'] = BX_CONFIRM_LINE_COLOR
    i_bxShowEntries = rt.input_bool(True, 'Show Entry Signals', group=BX_GRP_BOX, tooltip=_add(_add(_add('Square icons at potential entries after confirmation.\\n', 'Appears when price retraces to the confirm level and then '), 'breaks back in the trend direction (high > prev high for DIR_UP, '), 'low < prev low for DIR_DOWN).'))
    rt.state['i_bxShowEntries'] = i_bxShowEntries
    BX_ENTRY_COLOR = rt.input_color(color.new(color.lime, 0), 'Entry Signal', group=BX_GRP_BOX, tooltip='Color for entry signal icons')
    rt.state['BX_ENTRY_COLOR'] = BX_ENTRY_COLOR
    MV_GRP_BOX = '▸ Moving Average'
    rt.state['MV_GRP_BOX'] = MV_GRP_BOX
    maEnabled = rt.input_bool(True, 'Enable MA', group=MV_GRP_BOX, tooltip='Toggle the Moving Average overlay on/off')
    rt.state['maEnabled'] = maEnabled
    maLength = rt.input_int(500, 'MA Length', minval=1, group=MV_GRP_BOX, tooltip='Number of bars used to calculate the SMA. Default 500 for macro trend filtering')
    rt.state['maLength'] = maLength
    ma = (ta.sma(close, maLength) if maEnabled else None)
    rt.state['ma'] = ma
    rt.plot(ma, 'MA', color=color.new('#ffffff', 0), linewidth=4)
    PV_GRP = '▸ Pivot Engine'
    rt.state['PV_GRP'] = PV_GRP
    pv_i_lookback = rt.input_int(1, 'Swing Lookback', group=PV_GRP, minval=1, tooltip='Bars on each side to confirm pivot')
    rt.state['pv_i_lookback'] = pv_i_lookback
    i_showRaw = rt.input_bool(False, 'Show Raw Pivots', group=PV_GRP, tooltip='▲▼ triangles at each detected swing')
    rt.state['i_showRaw'] = i_showRaw
    COL_RAW = rt.input_color(color.new(color.yellow, 20), 'Raw Pivots', group=PV_GRP)
    rt.state['COL_RAW'] = COL_RAW
    i_showIDs = rt.input_bool(False, 'Show Pivot IDs', group=PV_GRP, tooltip='Sequential labels H1,H2… / L1,L2…')
    rt.state['i_showIDs'] = i_showIDs
    i_showAB = rt.input_bool(False, 'Show AB Lines', group=PV_GRP, tooltip='Horizontal lines from each pivot until price breaks them')
    rt.state['i_showAB'] = i_showAB
    COL_AB_ACTIVE = rt.input_color(color.new(color.yellow, 50), 'Active', group=PV_GRP)
    rt.state['COL_AB_ACTIVE'] = COL_AB_ACTIVE
    COL_AB_BROKEN = rt.input_color(color.new('#ffffff', 80), 'Broken', group=PV_GRP)
    rt.state['COL_AB_BROKEN'] = COL_AB_BROKEN
    i_showLinks = rt.input_bool(False, 'Show Links', group=PV_GRP, tooltip='Diagonal lines between opposite pivots')
    rt.state['i_showLinks'] = i_showLinks
    COL_LINK = rt.input_color(color.new('#ffa600', 20), 'Normal (orange)', group=PV_GRP)
    rt.state['COL_LINK'] = COL_LINK
    COL_LINK_INV_H = rt.input_color(color.new(color.green, 20), 'Inverted H<L (green)', group=PV_GRP)
    rt.state['COL_LINK_INV_H'] = COL_LINK_INV_H
    COL_LINK_INV_L = rt.input_color(color.new(color.red, 20), 'Inverted L>H (red)', group=PV_GRP)
    rt.state['COL_LINK_INV_L'] = COL_LINK_INV_L
    COL_LINK_WHITE = rt.input_color(color.new(color.blue, 20), 'Anchor (blue)', group=PV_GRP)
    rt.state['COL_LINK_WHITE'] = COL_LINK_WHITE
    COL_LINK_GRAY = rt.input_color(color.new(color.gray, 20), 'No record (gray)', group=PV_GRP)
    rt.state['COL_LINK_GRAY'] = COL_LINK_GRAY
    pv_i_showBoxes = rt.input_bool(False, 'Show Boxes', group=PV_GRP, tooltip='Boxes between H↔L pivots')
    rt.state['pv_i_showBoxes'] = pv_i_showBoxes
    COL_PB_BRD = rt.input_color(color.new(color.yellow, 30), 'Normal Border', group=PV_GRP)
    rt.state['COL_PB_BRD'] = COL_PB_BRD
    COL_PB_BG = rt.input_color(color.new(color.yellow, 90), 'Normal Fill', group=PV_GRP)
    rt.state['COL_PB_BG'] = COL_PB_BG
    COL_PB_BLUE_BRD = rt.input_color(color.new(color.blue, 30), 'Anchor Border', group=PV_GRP)
    rt.state['COL_PB_BLUE_BRD'] = COL_PB_BLUE_BRD
    COL_PB_BLUE_BG = rt.input_color(color.new(color.blue, 90), 'Anchor Fill', group=PV_GRP)
    rt.state['COL_PB_BLUE_BG'] = COL_PB_BLUE_BG
    ST_GRP = '▸ Structure Engine'
    rt.state['ST_GRP'] = ST_GRP
    st_i_lookback = rt.input_int(1, 'Swing Lookback', group=ST_GRP, minval=1, maxval=50, tooltip='Bars on each side to confirm pivot')
    rt.state['st_i_lookback'] = st_i_lookback
    i_showLK = rt.input_bool(False, 'Show Links', group=ST_GRP)
    rt.state['i_showLK'] = i_showLK
    COL_HH = rt.input_color(color.new(color.green, 20), 'HH — Bullish breakout', group=ST_GRP)
    rt.state['COL_HH'] = COL_HH
    COL_HL = rt.input_color(color.new(color.teal, 20), 'HL — Bullish retrace', group=ST_GRP)
    rt.state['COL_HL'] = COL_HL
    COL_LH = rt.input_color(color.new(color.orange, 20), 'LH — Bearish retrace', group=ST_GRP)
    rt.state['COL_LH'] = COL_LH
    COL_LL = rt.input_color(color.new(color.red, 20), 'LL — Bearish breakout', group=ST_GRP)
    rt.state['COL_LL'] = COL_LL
    COL_INIT = rt.input_color(color.new(color.gray, 40), 'Initial (no ref)', group=ST_GRP)
    rt.state['COL_INIT'] = COL_INIT
    i_showLabels = rt.input_bool(False, 'Show Labels', group=ST_GRP)
    rt.state['i_showLabels'] = i_showLabels
    st_i_showBoxes = rt.input_bool(False, 'Show Boxes', group=ST_GRP)
    rt.state['st_i_showBoxes'] = st_i_showBoxes
    i_bxRetrace = rt.input_string('Latest', 'Box retrace mode', group=ST_GRP, options=['Latest', 'Deepest'], tooltip="'Latest' uses the last LL/HH. 'Deepest' uses the most extreme LL/HH of the leg.")
    rt.state['i_bxRetrace'] = i_bxRetrace
    COL_BULL_BRD = rt.input_color(color.new(color.green, 30), 'Bull (LL→HH) Border', group=ST_GRP)
    rt.state['COL_BULL_BRD'] = COL_BULL_BRD
    COL_BULL_BG = rt.input_color(color.new(color.green, 88), 'Bull (LL→HH) Fill', group=ST_GRP)
    rt.state['COL_BULL_BG'] = COL_BULL_BG
    COL_BEAR_BRD = rt.input_color(color.new(color.red, 30), 'Bear (HH→LL) Border', group=ST_GRP)
    rt.state['COL_BEAR_BRD'] = COL_BEAR_BRD
    COL_BEAR_BG = rt.input_color(color.new(color.red, 88), 'Bear (HH→LL) Fill', group=ST_GRP)
    rt.state['COL_BEAR_BG'] = COL_BEAR_BG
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
                    bx_aP = rt.series_get(low, i_bxLookback)
                    bx_aI = rt.series_get(time, i_bxLookback)
                    bx_phase = PHASE_BUILDING
                    bx_dir = DIR_UP
                    bx_anchor = bx_aP
                    bx_startIdx = bx_aI
                    bx_retrace = None
                    bx_retraceIdx = None
                    bx_bottom = bx_aP
                    bx_top = bx_aP
                    bx_extreme = bx_aP
                    bx_extremeIdx = bx_aI
                    bx_bxLastExp = i_bxLookback
                    for j in (range(int(i_bxLookback), int(0) + 1) if int(i_bxLookback) <= int(0) else range(int(i_bxLookback), int(0) - 1, -1)):
                        if _cmp(rt.series_get(high, j), bx_top, '>'):
                            bx_top = rt.series_get(high, j)
                            bx_bxLastExp = j
                        if _cmp(rt.series_get(close, j), bx_extreme, '>'):
                            bx_extreme = rt.series_get(close, j)
                            bx_extremeIdx = rt.series_get(time, j)
                    bx_barsSince = bx_bxLastExp
                    bx_locked = _cmp(bx_bxLastExp, i_bxLookback, '>=')
                    bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, DIR_UP, i_bxConfirmRatio)
                elif (bxFoundHigh and (not bxFoundLow)):
                    bx_aP = rt.series_get(high, i_bxLookback)
                    bx_aI = rt.series_get(time, i_bxLookback)
                    bx_phase = PHASE_BUILDING
                    bx_dir = DIR_DOWN
                    bx_anchor = bx_aP
                    bx_startIdx = bx_aI
                    bx_retrace = None
                    bx_retraceIdx = None
                    bx_top = bx_aP
                    bx_bottom = bx_aP
                    bx_extreme = bx_aP
                    bx_extremeIdx = bx_aI
                    bx_bxLastExp = i_bxLookback
                    for j in (range(int(i_bxLookback), int(0) + 1) if int(i_bxLookback) <= int(0) else range(int(i_bxLookback), int(0) - 1, -1)):
                        if _cmp(rt.series_get(low, j), bx_bottom, '<'):
                            bx_bottom = rt.series_get(low, j)
                            bx_bxLastExp = j
                        if _cmp(rt.series_get(close, j), bx_extreme, '<'):
                            bx_extreme = rt.series_get(close, j)
                            bx_extremeIdx = rt.series_get(time, j)
                    bx_barsSince = bx_bxLastExp
                    bx_locked = _cmp(bx_bxLastExp, i_bxLookback, '>=')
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
                        bx_eI = nz(bx_extremeIdx, time)
                        bx_phase = PHASE_BUILDING
                        bx_dir = DIR_DOWN
                        bx_anchor = bx_top
                        bx_startIdx = bx_eI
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
                        bx_eI = nz(bx_extremeIdx, time)
                        bx_phase = PHASE_BUILDING
                        bx_dir = DIR_UP
                        bx_anchor = bx_bottom
                        bx_startIdx = bx_eI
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
                            bx_rP = nz(bx_retrace, bx_bottom)
                            bx_rI = nz(bx_retraceIdx, time)
                            bx_phase = PHASE_BUILDING
                            bx_dir = DIR_UP
                            bx_anchor = bx_rP
                            bx_startIdx = bx_rI
                            bx_barsSince = 0
                            bx_locked = False
                            bx_retrace = None
                            bx_retraceIdx = None
                            bx_entryRetraced = False
                            bx_bottom = bx_rP
                            bx_top = high
                            bx_extreme = close
                            bx_extremeIdx = time
                        else:
                            bx_rP = nz(bx_retrace, bx_top)
                            bx_rI = nz(bx_retraceIdx, time)
                            bx_phase = PHASE_BUILDING
                            bx_dir = DIR_DOWN
                            bx_anchor = bx_rP
                            bx_startIdx = bx_rI
                            bx_barsSince = 0
                            bx_locked = False
                            bx_retrace = None
                            bx_retraceIdx = None
                            bx_entryRetraced = False
                            bx_top = bx_rP
                            bx_bottom = low
                            bx_extreme = close
                            bx_extremeIdx = time
                    else:
                        if (bx_dir == DIR_UP):
                            bx_eI = nz(bx_extremeIdx, time)
                            bx_phase = PHASE_BUILDING
                            bx_dir = DIR_DOWN
                            bx_anchor = bx_top
                            bx_startIdx = bx_eI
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
                            bx_eI = nz(bx_extremeIdx, time)
                            bx_phase = PHASE_BUILDING
                            bx_dir = DIR_UP
                            bx_anchor = bx_bottom
                            bx_startIdx = bx_eI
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
    pv_ph = ta.pivothigh(high, pv_i_lookback, pv_i_lookback)
    rt.state['pv_ph'] = pv_ph
    pv_pl = ta.pivotlow(low, pv_i_lookback, pv_i_lookback)
    rt.state['pv_pl'] = pv_pl
    pv__pivBI = rt.series_get(bar_index, pv_i_lookback)
    rt.state['pv__pivBI'] = pv__pivBI
    pv__pivT = rt.series_get(time, pv_i_lookback)
    rt.state['pv__pivT'] = pv__pivT
    if (barstate.isconfirmed and (not na(pv_ph))):
        if (not na(lastL)):
            pv__inverted = _cmp(pv_ph, lastL, '<')
            pv__beatsRecord = (na(highestH) or _cmp(pv_ph, highestH, '>'))
            if i_showLinks:
                pv__col = (COL_LINK_INV_H if pv__inverted else (COL_LINK if pv__beatsRecord else COL_LINK_GRAY))
                pv_f_drawLink(rt, lastLB, lastL, pv__pivBI, pv_ph, pv__col)
            if ((pv_i_showBoxes and (not pv__inverted)) and pv__beatsRecord):
                pv_f_addBox(rt, pine_math.min(lastLT, pv__pivT), pv_ph, lastL, COL_PB_BRD, COL_PB_BG)
        if (na(highestH) or _cmp(pv_ph, highestH, '>')):
            highestH = pv_ph
        if (na(lastL) or _cmp(pv_ph, lastL, '>')):
            deepestL = None
        if ((not na(anchorL)) and (anchorLB != lastLB)):
            if i_showLinks:
                pv_f_drawLink(rt, anchorLB, anchorL, pv__pivBI, pv_ph, COL_LINK_WHITE)
            if (pv_i_showBoxes and _cmp(pv_ph, anchorL, '>')):
                pv_f_addBox(rt, pine_math.min(anchorLT, pv__pivT), pv_ph, anchorL, COL_PB_BLUE_BRD, COL_PB_BLUE_BG)
        lastH = pv_ph
        lastHB = pv__pivBI
        lastHT = pv__pivT
        if (na(lastL) or _cmp(pv_ph, lastL, '>')):
            anchorH = pv_ph
            anchorHB = pv__pivBI
            anchorHT = pv__pivT
            anchorL = lastL
            anchorLB = lastLB
            anchorLT = lastLT
    if (barstate.isconfirmed and (not na(pv_pl))):
        if (not na(lastH)):
            pv__inverted = _cmp(pv_pl, lastH, '>')
            pv__beatsRecord = (na(deepestL) or _cmp(pv_pl, deepestL, '<'))
            if i_showLinks:
                pv__col = (COL_LINK_INV_L if pv__inverted else (COL_LINK if pv__beatsRecord else COL_LINK_GRAY))
                pv_f_drawLink(rt, lastHB, lastH, pv__pivBI, pv_pl, pv__col)
            if ((pv_i_showBoxes and (not pv__inverted)) and pv__beatsRecord):
                pv_f_addBox(rt, pine_math.min(lastHT, pv__pivT), lastH, pv_pl, COL_PB_BRD, COL_PB_BG)
        if (na(deepestL) or _cmp(pv_pl, deepestL, '<')):
            deepestL = pv_pl
        if (na(lastH) or _cmp(lastH, pv_pl, '>')):
            highestH = None
        if ((not na(anchorH)) and (anchorHB != lastHB)):
            if i_showLinks:
                pv_f_drawLink(rt, anchorHB, anchorH, pv__pivBI, pv_pl, COL_LINK_WHITE)
            if (pv_i_showBoxes and _cmp(anchorH, pv_pl, '>')):
                pv_f_addBox(rt, pine_math.min(anchorHT, pv__pivT), anchorH, pv_pl, COL_PB_BLUE_BRD, COL_PB_BLUE_BG)
        lastL = pv_pl
        lastLB = pv__pivBI
        lastLT = pv__pivT
        if (na(lastH) or _cmp(lastH, pv_pl, '>')):
            anchorL = pv_pl
            anchorLB = pv__pivBI
            anchorLT = pv__pivT
            anchorH = lastH
            anchorHB = lastHB
            anchorHT = lastHT
    if i_showIDs:
        _atr = rt.ta_atr(14)
        _off = _mul(nz(_atr), 0.1)
        if (barstate.isconfirmed and (not na(pv_ph))):
            id_h += 1
            rt.label_new(rt.series_get(bar_index, pv_i_lookback), _add(pv_ph, _off), _add('H', str_tostring(id_h)), style=label_mod.style_label_down, textcolor=COL_RAW, color=color.new(color.black, 100), size=rt.size.normal)
        if (barstate.isconfirmed and (not na(pv_pl))):
            id_l += 1
            rt.label_new(rt.series_get(bar_index, pv_i_lookback), _sub(pv_pl, _off), _add('L', str_tostring(id_l)), style=label_mod.style_label_up, textcolor=COL_RAW, color=color.new(color.black, 100), size=rt.size.normal)
    if (barstate.isconfirmed and i_showAB):
        if (not na(pv_ph)):
            f_addAB(rt, pv_ph, False)
        if (not na(pv_pl)):
            f_addAB(rt, pv_pl, True)
    if (barstate.isconfirmed and i_showAB):
        _i = _sub(rt.array_size(ab_lines), 1)
        while _cmp(_i, 0, '>='):
            _ln = rt.array_get(ab_lines, _i)
            _lv = rt.array_get(ab_levels, _i)
            _sp = rt.array_get(ab_supp, _i)
            rt.line_set_x2(_ln, time)
            _broken = (_cmp(low, _lv, '<') if _sp else _cmp(high, _lv, '>'))
            if _broken:
                rt.line_set_color(_ln, COL_AB_BROKEN)
                rt.array_remove(ab_lines, _i)
                rt.array_remove(ab_levels, _i)
                rt.array_remove(ab_supp, _i)
            _i -= 1
    if barstate.isconfirmed:
        pv__j = _sub(rt.array_size(pb_boxes), 1)
        while _cmp(pv__j, 0, '>='):
            pv__bx = rt.array_get(pb_boxes, pv__j)
            pv__top = rt.array_get(pb_tops, pv__j)
            pv__bot = rt.array_get(pb_bots, pv__j)
            rt.box_set_right(pv__bx, time)
            if (_cmp(high, pv__top, '>') or _cmp(low, pv__bot, '<')):
                rt.array_remove(pb_boxes, pv__j)
                rt.array_remove(pb_tops, pv__j)
                rt.array_remove(pb_bots, pv__j)
            pv__j -= 1
    rt.plotshape((i_showRaw and (not na(pv_ph))), title='PH', location=rt.location.abovebar, style=rt.shape.triangledown, color=COL_RAW, size=rt.size.tiny, offset=_neg(pv_i_lookback))
    rt.plotshape((i_showRaw and (not na(pv_pl))), title='PL', location=rt.location.belowbar, style=rt.shape.triangleup, color=COL_RAW, size=rt.size.tiny, offset=_neg(pv_i_lookback))
    st_ph = ta.pivothigh(high, st_i_lookback, st_i_lookback)
    rt.state['st_ph'] = st_ph
    st_pl = ta.pivotlow(low, st_i_lookback, st_i_lookback)
    rt.state['st_pl'] = st_pl
    st__pivBI = rt.series_get(bar_index, st_i_lookback)
    rt.state['st__pivBI'] = st__pivBI
    st__pivT = rt.series_get(time, st_i_lookback)
    rt.state['st__pivT'] = st__pivT
    if (barstate.isconfirmed and (not na(st_ph))):
        if (st_dir == 0):
            st_swH = st_ph
            st_swHt = st__pivT
            st_swHbi = st__pivBI
            st_dir = 1
            rt.label_delete(st_pLbl)
            rt.line_delete(st_pLK)
            st_pLbl = f_labelH(rt, st__pivBI, st_ph, 'High', 0)
            st_pCls = None
            st_clsH = None
            st_pLK = None
            st_pBoxTop = None
            st_pBoxBot = None
            st_pBox = None
        elif (st_dir == _neg(1)):
            st__cls = f_clsHigh(rt, st_ph, st_swH)
            st__id = f_incCls(rt, st__cls)
            st_pLbl = f_labelH(rt, st__pivBI, st_ph, st__cls, st__id)
            st_pLK = st_f_drawLink(rt, st_swLt, st_swL, st__pivT, st_ph, st__cls)
            st_pCls = st__cls
            st_clsH = st__cls
            st_pBoxTop = None
            st_pBoxBot = None
            st_pBox = None
            if (na(st_deepH) or _cmp(st_ph, st_deepH, '>')):
                st_deepH = st_ph
                st_deepHt = st__pivT
            if (((st__cls == 'HH') and ((st_clsL == 'LL') or (st_clsL == 'HL'))) and st_i_showBoxes):
                st__boxBot = (st_deepL if ((i_bxRetrace == 'Deepest') and (not na(st_deepL))) else st_swL)
                st__boxBotT = (st_deepLt if ((i_bxRetrace == 'Deepest') and (not na(st_deepLt))) else st_swLt)
                if (not f_isContained(rt, st_ph, st__boxBot)):
                    st_f_addBox(rt, pine_math.min(st__boxBotT, st__pivT), st_ph, st__boxBot, COL_BULL_BRD, COL_BULL_BG)
                    st_pBoxTop = st_ph
                    st_pBoxBot = st__boxBot
                    st_pBox = rt.array_last(sb_boxes)
                    st_deepL = None
                    st_deepLt = None
            st_swHprev = st_swH
            st_swH = st_ph
            st_swHt = st__pivT
            st_swHbi = st__pivBI
            st_dir = 1
        else:
            if _cmp(st_ph, st_swH, '>='):
                if (not na(st_pCls)):
                    f_decCls(rt, st_pCls)
                st__cls = f_clsHigh(rt, st_ph, st_swHprev)
                st__id = f_incCls(rt, st__cls)
                if ((st_pCls == 'HH') and (not na(st_pBoxTop))):
                    if (not na(st_pBox)):
                        rt.box_delete(st_pBox)
                    if _cmp(rt.array_size(sb_tops), 0, '>'):
                        for _k in (range(int(0), int(_sub(rt.array_size(sb_tops), 1)) + 1) if int(0) <= int(_sub(rt.array_size(sb_tops), 1)) else range(int(0), int(_sub(rt.array_size(sb_tops), 1)) - 1, -1)):
                            if ((rt.array_get(sb_tops, _k) == st_pBoxTop) and (rt.array_get(sb_bots, _k) == st_pBoxBot)):
                                rt.array_remove(sb_boxes, _k)
                                rt.array_remove(sb_tops, _k)
                                rt.array_remove(sb_bots, _k)
                                break
                st_pBoxTop = None
                st_pBoxBot = None
                st_pBox = None
                rt.label_delete(st_pLbl)
                rt.line_delete(st_pLK)
                st_pLbl = f_labelH(rt, st__pivBI, st_ph, st__cls, st__id)
                st_pLK = st_f_drawLink(rt, st_swLt, st_swL, st__pivT, st_ph, st__cls)
                st_pCls = st__cls
                st_clsH = st__cls
                if (na(st_deepH) or _cmp(st_ph, st_deepH, '>')):
                    st_deepH = st_ph
                    st_deepHt = st__pivT
                if (((st__cls == 'HH') and ((st_clsL == 'LL') or (st_clsL == 'HL'))) and st_i_showBoxes):
                    st__boxBot = (st_deepL if ((i_bxRetrace == 'Deepest') and (not na(st_deepL))) else st_swL)
                    st__boxBotT = (st_deepLt if ((i_bxRetrace == 'Deepest') and (not na(st_deepLt))) else st_swLt)
                    if (not f_isContained(rt, st_ph, st__boxBot)):
                        st_f_addBox(rt, pine_math.min(st__boxBotT, st__pivT), st_ph, st__boxBot, COL_BULL_BRD, COL_BULL_BG)
                        st_pBoxTop = st_ph
                        st_pBoxBot = st__boxBot
                        st_pBox = rt.array_last(sb_boxes)
                        st_deepL = None
                        st_deepLt = None
                st_swH = st_ph
                st_swHt = st__pivT
                st_swHbi = st__pivBI
    if (barstate.isconfirmed and (not na(st_pl))):
        if (st_dir == 0):
            st_swL = st_pl
            st_swLt = st__pivT
            st_swLbi = st__pivBI
            st_dir = _neg(1)
            rt.label_delete(st_pLbl)
            rt.line_delete(st_pLK)
            st_pLbl = f_labelL(rt, st__pivBI, st_pl, 'Low', 0)
            st_pCls = None
            st_clsL = None
            st_pLK = None
            st_pBoxTop = None
            st_pBoxBot = None
            st_pBox = None
        elif (st_dir == 1):
            st__cls = f_clsLow(rt, st_pl, st_swL)
            st__id = f_incCls(rt, st__cls)
            st_pLbl = f_labelL(rt, st__pivBI, st_pl, st__cls, st__id)
            st_pLK = st_f_drawLink(rt, st_swHt, st_swH, st__pivT, st_pl, st__cls)
            st_pCls = st__cls
            st_clsL = st__cls
            st_pBoxTop = None
            st_pBoxBot = None
            st_pBox = None
            if (na(st_deepL) or _cmp(st_pl, st_deepL, '<')):
                st_deepL = st_pl
                st_deepLt = st__pivT
            if (((st__cls == 'LL') and ((st_clsH == 'HH') or (st_clsH == 'LH'))) and st_i_showBoxes):
                st__boxTop = (st_deepH if ((i_bxRetrace == 'Deepest') and (not na(st_deepH))) else st_swH)
                st__boxTopT = (st_deepHt if ((i_bxRetrace == 'Deepest') and (not na(st_deepHt))) else st_swHt)
                if (not f_isContained(rt, st__boxTop, st_pl)):
                    st_f_addBox(rt, pine_math.min(st__boxTopT, st__pivT), st__boxTop, st_pl, COL_BEAR_BRD, COL_BEAR_BG)
                    st_pBoxTop = st__boxTop
                    st_pBoxBot = st_pl
                    st_pBox = rt.array_last(sb_boxes)
                    st_deepH = None
                    st_deepHt = None
            st_swLprev = st_swL
            st_swL = st_pl
            st_swLt = st__pivT
            st_swLbi = st__pivBI
            st_dir = _neg(1)
        else:
            if _cmp(st_pl, st_swL, '<='):
                if (not na(st_pCls)):
                    f_decCls(rt, st_pCls)
                st__cls = f_clsLow(rt, st_pl, st_swLprev)
                st__id = f_incCls(rt, st__cls)
                if ((st_pCls == 'LL') and (not na(st_pBoxTop))):
                    if (not na(st_pBox)):
                        rt.box_delete(st_pBox)
                    if _cmp(rt.array_size(sb_tops), 0, '>'):
                        for _k in (range(int(0), int(_sub(rt.array_size(sb_tops), 1)) + 1) if int(0) <= int(_sub(rt.array_size(sb_tops), 1)) else range(int(0), int(_sub(rt.array_size(sb_tops), 1)) - 1, -1)):
                            if ((rt.array_get(sb_tops, _k) == st_pBoxTop) and (rt.array_get(sb_bots, _k) == st_pBoxBot)):
                                rt.array_remove(sb_boxes, _k)
                                rt.array_remove(sb_tops, _k)
                                rt.array_remove(sb_bots, _k)
                                break
                st_pBoxTop = None
                st_pBoxBot = None
                st_pBox = None
                rt.label_delete(st_pLbl)
                rt.line_delete(st_pLK)
                st_pLbl = f_labelL(rt, st__pivBI, st_pl, st__cls, st__id)
                st_pLK = st_f_drawLink(rt, st_swHt, st_swH, st__pivT, st_pl, st__cls)
                st_pCls = st__cls
                st_clsL = st__cls
                if (na(st_deepL) or _cmp(st_pl, st_deepL, '<')):
                    st_deepL = st_pl
                    st_deepLt = st__pivT
                if (((st__cls == 'LL') and ((st_clsH == 'HH') or (st_clsH == 'LH'))) and st_i_showBoxes):
                    st__boxTop = (st_deepH if ((i_bxRetrace == 'Deepest') and (not na(st_deepH))) else st_swH)
                    st__boxTopT = (st_deepHt if ((i_bxRetrace == 'Deepest') and (not na(st_deepHt))) else st_swHt)
                    if (not f_isContained(rt, st__boxTop, st_pl)):
                        st_f_addBox(rt, pine_math.min(st__boxTopT, st__pivT), st__boxTop, st_pl, COL_BEAR_BRD, COL_BEAR_BG)
                        st_pBoxTop = st__boxTop
                        st_pBoxBot = st_pl
                        st_pBox = rt.array_last(sb_boxes)
                        st_deepH = None
                        st_deepHt = None
                st_swL = st_pl
                st_swLt = st__pivT
                st_swLbi = st__pivBI
    if barstate.isconfirmed:
        st__j = _sub(rt.array_size(sb_boxes), 1)
        while _cmp(st__j, 0, '>='):
            st__bx = rt.array_get(sb_boxes, st__j)
            st__top = rt.array_get(sb_tops, st__j)
            st__bot = rt.array_get(sb_bots, st__j)
            rt.box_set_right(st__bx, time)
            if (_cmp(high, st__top, '>') or _cmp(low, st__bot, '<')):
                rt.array_remove(sb_boxes, st__j)
                rt.array_remove(sb_tops, st__j)
                rt.array_remove(sb_bots, st__j)
            st__j -= 1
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
    rt.state['ab_lines'] = ab_lines
    rt.state['ab_levels'] = ab_levels
    rt.state['ab_supp'] = ab_supp
    rt.state['id_h'] = id_h
    rt.state['id_l'] = id_l
    rt.state['lastH'] = lastH
    rt.state['lastHB'] = lastHB
    rt.state['lastHT'] = lastHT
    rt.state['lastL'] = lastL
    rt.state['lastLB'] = lastLB
    rt.state['lastLT'] = lastLT
    rt.state['anchorH'] = anchorH
    rt.state['anchorHB'] = anchorHB
    rt.state['anchorHT'] = anchorHT
    rt.state['anchorL'] = anchorL
    rt.state['anchorLB'] = anchorLB
    rt.state['anchorLT'] = anchorLT
    rt.state['deepestL'] = deepestL
    rt.state['highestH'] = highestH
    rt.state['pb_boxes'] = pb_boxes
    rt.state['pb_tops'] = pb_tops
    rt.state['pb_bots'] = pb_bots
    rt.state['st_dir'] = st_dir
    rt.state['st_swH'] = st_swH
    rt.state['st_swHt'] = st_swHt
    rt.state['st_swHbi'] = st_swHbi
    rt.state['st_swL'] = st_swL
    rt.state['st_swLt'] = st_swLt
    rt.state['st_swLbi'] = st_swLbi
    rt.state['st_swHprev'] = st_swHprev
    rt.state['st_swLprev'] = st_swLprev
    rt.state['st_pLbl'] = st_pLbl
    rt.state['st_pLK'] = st_pLK
    rt.state['st_pCls'] = st_pCls
    rt.state['ids'] = ids
    rt.state['st_clsH'] = st_clsH
    rt.state['st_clsL'] = st_clsL
    rt.state['st_deepL'] = st_deepL
    rt.state['st_deepLt'] = st_deepLt
    rt.state['st_deepH'] = st_deepH
    rt.state['st_deepHt'] = st_deepHt
    rt.state['sb_boxes'] = sb_boxes
    rt.state['sb_tops'] = sb_tops
    rt.state['sb_bots'] = sb_bots
    rt.state['st_pBoxTop'] = st_pBoxTop
    rt.state['st_pBoxBot'] = st_pBoxBot
    rt.state['st_pBox'] = st_pBox

PINE_SETTINGS = {'indicator': 'ArpaBox Indicator', 'inputs': [{'key': '▸ Box Engine::Enable', 'var': 'i_bxEnabled', 'group': '▸ Box Engine', 'title': 'Enable', 'type': 'bool', 'value': True, 'default': True, 'tooltip': ''}, {'key': '▸ Box Engine::Bar Limit', 'var': 'i_bxBarLimit', 'group': '▸ Box Engine', 'title': 'Bar Limit', 'type': 'int', 'value': 100, 'default': 100, 'min': 0, 'max': 100000, 'tooltip': ''}, {'key': '▸ Box Engine::Swing Lookback', 'var': 'i_bxLookback', 'group': '▸ Box Engine', 'title': 'Swing Lookback', 'type': 'int', 'value': 1, 'default': 1, 'min': 1, 'max': 100, 'tooltip': 'Candles on each side for swing high/low detection. 1 = most sensitive'}, {'key': '▸ Box Engine::Confirm Ratio', 'var': 'i_bxConfirmRatio', 'group': '▸ Box Engine', 'title': 'Confirm Ratio', 'type': 'float', 'value': 0.5, 'default': 0.5, 'min': 0, 'max': 1, 'step': 0.05, 'tooltip': 'Proportion of the range that price must retrace to confirm (0.50 = 50%)'}, {'key': '▸ Box Engine::Building', 'var': 'BX_BUILD_COLOR', 'group': '▸ Box Engine', 'title': 'Building', 'type': 'color', 'value': '#0000007F', 'default': '#0000007F', 'tooltip': 'Box under construction: a swing anchor was detected and the extreme can still expand with each new candle'}, {'key': '▸ Box Engine::Confirmed', 'var': 'BX_CONFIRM_COLOR', 'group': '▸ Box Engine', 'title': 'Confirmed', 'type': 'color', 'value': '#FFFFFF7F', 'default': '#FFFFFF7F', 'tooltip': 'Confirmed box: price retraced at least the Confirm Ratio of the range. Valid consolidation zone, awaiting breakout'}, {'key': '▸ Box Engine::Broken', 'var': 'BX_BROKEN_COLOR', 'group': '▸ Box Engine', 'title': 'Broken', 'type': 'color', 'value': '#FFFFFF19', 'default': '#FFFFFF19', 'tooltip': 'Broken box: a wick exceeded the top (break up) or pierced the bottom (break down). The box freezes'}, {'key': '▸ Box Engine::Confirm Lines', 'var': 'BX_CONFIRM_LINE_COLOR', 'group': '▸ Box Engine', 'title': 'Confirm Lines', 'type': 'color', 'value': '#FFFFFFFF', 'default': '#FFFFFFFF', 'tooltip': 'Color for both the confirm ratio line and the vertical confirmation line'}, {'key': '▸ Box Engine::Show Entry Signals', 'var': 'i_bxShowEntries', 'group': '▸ Box Engine', 'title': 'Show Entry Signals', 'type': 'bool', 'value': True, 'default': True, 'tooltip': ''}, {'key': '▸ Box Engine::Entry Signal', 'var': 'BX_ENTRY_COLOR', 'group': '▸ Box Engine', 'title': 'Entry Signal', 'type': 'color', 'value': '#00FF00FF', 'default': '#00FF00FF', 'tooltip': 'Color for entry signal icons'}, {'key': '▸ Moving Average::Enable MA', 'var': 'maEnabled', 'group': '▸ Moving Average', 'title': 'Enable MA', 'type': 'bool', 'value': True, 'default': True, 'tooltip': 'Toggle the Moving Average overlay on/off'}, {'key': '▸ Moving Average::MA Length', 'var': 'maLength', 'group': '▸ Moving Average', 'title': 'MA Length', 'type': 'int', 'value': 500, 'default': 500, 'min': 1, 'tooltip': 'Number of bars used to calculate the SMA. Default 500 for macro trend filtering'}, {'key': '▸ Pivot Engine::Swing Lookback', 'var': 'pv_i_lookback', 'group': '▸ Pivot Engine', 'title': 'Swing Lookback', 'type': 'int', 'value': 1, 'default': 1, 'min': 1, 'tooltip': 'Bars on each side to confirm pivot'}, {'key': '▸ Pivot Engine::Show Raw Pivots', 'var': 'i_showRaw', 'group': '▸ Pivot Engine', 'title': 'Show Raw Pivots', 'type': 'bool', 'value': False, 'default': False, 'tooltip': '▲▼ triangles at each detected swing'}, {'key': '▸ Pivot Engine::Raw Pivots', 'var': 'COL_RAW', 'group': '▸ Pivot Engine', 'title': 'Raw Pivots', 'type': 'color', 'value': '#FFFF00CC', 'default': '#FFFF00CC'}, {'key': '▸ Pivot Engine::Show Pivot IDs', 'var': 'i_showIDs', 'group': '▸ Pivot Engine', 'title': 'Show Pivot IDs', 'type': 'bool', 'value': False, 'default': False, 'tooltip': 'Sequential labels H1,H2… / L1,L2…'}, {'key': '▸ Pivot Engine::Show AB Lines', 'var': 'i_showAB', 'group': '▸ Pivot Engine', 'title': 'Show AB Lines', 'type': 'bool', 'value': False, 'default': False, 'tooltip': 'Horizontal lines from each pivot until price breaks them'}, {'key': '▸ Pivot Engine::Active', 'var': 'COL_AB_ACTIVE', 'group': '▸ Pivot Engine', 'title': 'Active', 'type': 'color', 'value': '#FFFF007F', 'default': '#FFFF007F'}, {'key': '▸ Pivot Engine::Broken', 'var': 'COL_AB_BROKEN', 'group': '▸ Pivot Engine', 'title': 'Broken', 'type': 'color', 'value': '#FFFFFF33', 'default': '#FFFFFF33'}, {'key': '▸ Pivot Engine::Show Links', 'var': 'i_showLinks', 'group': '▸ Pivot Engine', 'title': 'Show Links', 'type': 'bool', 'value': False, 'default': False, 'tooltip': 'Diagonal lines between opposite pivots'}, {'key': '▸ Pivot Engine::Normal (orange)', 'var': 'COL_LINK', 'group': '▸ Pivot Engine', 'title': 'Normal (orange)', 'type': 'color', 'value': '#FFA600CC', 'default': '#FFA600CC'}, {'key': '▸ Pivot Engine::Inverted H<L (green)', 'var': 'COL_LINK_INV_H', 'group': '▸ Pivot Engine', 'title': 'Inverted H<L (green)', 'type': 'color', 'value': '#00FF00CC', 'default': '#00FF00CC'}, {'key': '▸ Pivot Engine::Inverted L>H (red)', 'var': 'COL_LINK_INV_L', 'group': '▸ Pivot Engine', 'title': 'Inverted L>H (red)', 'type': 'color', 'value': '#FF0000CC', 'default': '#FF0000CC'}, {'key': '▸ Pivot Engine::Anchor (blue)', 'var': 'COL_LINK_WHITE', 'group': '▸ Pivot Engine', 'title': 'Anchor (blue)', 'type': 'color', 'value': '#0000FFCC', 'default': '#0000FFCC'}, {'key': '▸ Pivot Engine::No record (gray)', 'var': 'COL_LINK_GRAY', 'group': '▸ Pivot Engine', 'title': 'No record (gray)', 'type': 'color', 'value': '#808080CC', 'default': '#808080CC'}, {'key': '▸ Pivot Engine::Show Boxes', 'var': 'pv_i_showBoxes', 'group': '▸ Pivot Engine', 'title': 'Show Boxes', 'type': 'bool', 'value': False, 'default': False, 'tooltip': 'Boxes between H↔L pivots'}, {'key': '▸ Pivot Engine::Normal Border', 'var': 'COL_PB_BRD', 'group': '▸ Pivot Engine', 'title': 'Normal Border', 'type': 'color', 'value': '#FFFF00B2', 'default': '#FFFF00B2'}, {'key': '▸ Pivot Engine::Normal Fill', 'var': 'COL_PB_BG', 'group': '▸ Pivot Engine', 'title': 'Normal Fill', 'type': 'color', 'value': '#FFFF0019', 'default': '#FFFF0019'}, {'key': '▸ Pivot Engine::Anchor Border', 'var': 'COL_PB_BLUE_BRD', 'group': '▸ Pivot Engine', 'title': 'Anchor Border', 'type': 'color', 'value': '#0000FFB2', 'default': '#0000FFB2'}, {'key': '▸ Pivot Engine::Anchor Fill', 'var': 'COL_PB_BLUE_BG', 'group': '▸ Pivot Engine', 'title': 'Anchor Fill', 'type': 'color', 'value': '#0000FF19', 'default': '#0000FF19'}, {'key': '▸ Structure Engine::Swing Lookback', 'var': 'st_i_lookback', 'group': '▸ Structure Engine', 'title': 'Swing Lookback', 'type': 'int', 'value': 1, 'default': 1, 'min': 1, 'max': 50, 'tooltip': 'Bars on each side to confirm pivot'}, {'key': '▸ Structure Engine::Show Links', 'var': 'i_showLK', 'group': '▸ Structure Engine', 'title': 'Show Links', 'type': 'bool', 'value': False, 'default': False}, {'key': '▸ Structure Engine::HH — Bullish breakout', 'var': 'COL_HH', 'group': '▸ Structure Engine', 'title': 'HH — Bullish breakout', 'type': 'color', 'value': '#00FF00CC', 'default': '#00FF00CC'}, {'key': '▸ Structure Engine::HL — Bullish retrace', 'var': 'COL_HL', 'group': '▸ Structure Engine', 'title': 'HL — Bullish retrace', 'type': 'color', 'value': '#008080CC', 'default': '#008080CC'}, {'key': '▸ Structure Engine::LH — Bearish retrace', 'var': 'COL_LH', 'group': '▸ Structure Engine', 'title': 'LH — Bearish retrace', 'type': 'color', 'value': '#FFA500CC', 'default': '#FFA500CC'}, {'key': '▸ Structure Engine::LL — Bearish breakout', 'var': 'COL_LL', 'group': '▸ Structure Engine', 'title': 'LL — Bearish breakout', 'type': 'color', 'value': '#FF0000CC', 'default': '#FF0000CC'}, {'key': '▸ Structure Engine::Initial (no ref)', 'var': 'COL_INIT', 'group': '▸ Structure Engine', 'title': 'Initial (no ref)', 'type': 'color', 'value': '#80808099', 'default': '#80808099'}, {'key': '▸ Structure Engine::Show Labels', 'var': 'i_showLabels', 'group': '▸ Structure Engine', 'title': 'Show Labels', 'type': 'bool', 'value': False, 'default': False}, {'key': '▸ Structure Engine::Show Boxes', 'var': 'st_i_showBoxes', 'group': '▸ Structure Engine', 'title': 'Show Boxes', 'type': 'bool', 'value': False, 'default': False}, {'key': '▸ Structure Engine::Box retrace mode', 'var': 'i_bxRetrace', 'group': '▸ Structure Engine', 'title': 'Box retrace mode', 'type': 'string', 'value': 'Latest', 'default': 'Latest', 'options': ['Latest', 'Deepest'], 'tooltip': "'Latest' uses the last LL/HH. 'Deepest' uses the most extreme LL/HH of the leg."}, {'key': '▸ Structure Engine::Bull (LL→HH) Border', 'var': 'COL_BULL_BRD', 'group': '▸ Structure Engine', 'title': 'Bull (LL→HH) Border', 'type': 'color', 'value': '#00FF00B2', 'default': '#00FF00B2'}, {'key': '▸ Structure Engine::Bull (LL→HH) Fill', 'var': 'COL_BULL_BG', 'group': '▸ Structure Engine', 'title': 'Bull (LL→HH) Fill', 'type': 'color', 'value': '#00FF001E', 'default': '#00FF001E'}, {'key': '▸ Structure Engine::Bear (HH→LL) Border', 'var': 'COL_BEAR_BRD', 'group': '▸ Structure Engine', 'title': 'Bear (HH→LL) Border', 'type': 'color', 'value': '#FF0000B2', 'default': '#FF0000B2'}, {'key': '▸ Structure Engine::Bear (HH→LL) Fill', 'var': 'COL_BEAR_BG', 'group': '▸ Structure Engine', 'title': 'Bear (HH→LL) Fill', 'type': 'color', 'value': '#FF00001E', 'default': '#FF00001E'}], 'styles': [{'key': 'BX_CONFIRM_LINE_STYLE', 'name': 'Box Confirm Line Style', 'type': 'string', 'value': 'solid', 'default': 'solid'}]}

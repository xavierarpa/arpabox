"""Auto-generated from Pine Script v5 by pine2py."""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from typing import Any

from tools.pine2py.runtime import (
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


def st_clsHigh(rt: PineRuntime, _ph: float | None, _ref: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    return ('High' if na(_ref) else ('HH' if _cmp(_ph, _ref, '>') else 'LH'))


def st_clsLow(rt: PineRuntime, _pl: float | None, _ref: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    return ('Low' if na(_ref) else ('HL' if _cmp(_pl, _ref, '>') else 'LL'))


def st_colForCls(rt: PineRuntime, _cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    ST_COL_HH = rt.state.get('ST_COL_HH')
    ST_COL_HL = rt.state.get('ST_COL_HL')
    ST_COL_INIT = rt.state.get('ST_COL_INIT')
    ST_COL_LH = rt.state.get('ST_COL_LH')
    ST_COL_LL = rt.state.get('ST_COL_LL')
    _sw_val = _cls
    if _sw_val == 'HH':
        return ST_COL_HH
    elif _sw_val == 'HL':
        return ST_COL_HL
    elif _sw_val == 'LH':
        return ST_COL_LH
    elif _sw_val == 'LL':
        return ST_COL_LL
    else:
        return ST_COL_INIT


def st_idxCls(rt: PineRuntime, _cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    _sw_val = _cls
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


def st_incCls(rt: PineRuntime, _cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    st_ids = rt.state.get('st_ids')
    _i = st_idxCls(rt, _cls)
    _v = _add(rt.array_get(st_ids, _i), 1)
    rt.array_set(st_ids, _i, _v)
    return _v


def st_decCls(rt: PineRuntime, _cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    st_ids = rt.state.get('st_ids')
    _i = st_idxCls(rt, _cls)
    return rt.array_set(st_ids, _i, _sub(rt.array_get(st_ids, _i), 1))


def st_drawLink(rt: PineRuntime, _fromT: int | None, _fromV: float | None, _toT: int | None, _toV: float | None, _cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    i_stLkWidth = rt.state.get('i_stLkWidth')
    i_stShowLK = rt.state.get('i_stShowLK')
    _ln = None
    if (i_stShowLK and (not na(_fromT))):
        _ln = rt.line_new(_fromT, _fromV, _toT, _toV, color=st_colForCls(rt, _cls), width=i_stLkWidth, xloc=rt.xloc.bar_time)
    return _ln


def st_labelH(rt: PineRuntime, _bi: int | None, _price: float | None, _cls: str | None, _id: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    i_stShowLabels = rt.state.get('i_stShowLabels')
    _lbl = None
    if i_stShowLabels:
        _txt = (_add(_add(_cls, '\\n'), str_tostring(_id)) if _cmp(_id, 0, '>') else _cls)
        _lbl = rt.label_new(_bi, _price, _txt, color=color.new(st_colForCls(rt, _cls), 60), textcolor=color.white, size=rt.size.small, style=label_mod.style_label_down)
    return _lbl


def st_labelL(rt: PineRuntime, _bi: int | None, _price: float | None, _cls: str | None, _id: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    i_stShowLabels = rt.state.get('i_stShowLabels')
    _lbl = None
    if i_stShowLabels:
        _txt = (_add(_add(_cls, '\\n'), str_tostring(_id)) if _cmp(_id, 0, '>') else _cls)
        _lbl = rt.label_new(_bi, _price, _txt, color=color.new(st_colForCls(rt, _cls), 60), textcolor=color.white, size=rt.size.small, style=label_mod.style_label_up)
    return _lbl


def st_addBox(rt: PineRuntime, _leftT: int | None, _top: float | None, _bot: float | None, _brd: str | None, _bg: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    i_stBxWidth = rt.state.get('i_stBxWidth')
    st_bots = rt.state.get('st_bots')
    st_boxes = rt.state.get('st_boxes')
    st_tops = rt.state.get('st_tops')
    _bx = rt.box_new(_leftT, _top, time, _bot, border_color=_brd, bgcolor=_bg, border_width=i_stBxWidth, border_style=line_mod.style_solid, xloc=rt.xloc.bar_time)
    _k = _sub(rt.array_size(st_boxes), 1)
    while _cmp(_k, 0, '>='):
        if (_cmp(rt.array_get(st_tops, _k), _top, '<=') and _cmp(rt.array_get(st_bots, _k), _bot, '>=')):
            rt.box_delete(rt.array_get(st_boxes, _k))
            rt.array_remove(st_boxes, _k)
            rt.array_remove(st_tops, _k)
            rt.array_remove(st_bots, _k)
        _k -= 1
    rt.array_push(st_boxes, _bx)
    rt.array_push(st_tops, _top)
    return rt.array_push(st_bots, _bot)


def st_isContained(rt: PineRuntime, _top: float | None, _bot: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    st_bots = rt.state.get('st_bots')
    st_tops = rt.state.get('st_tops')
    _hit = False
    if _cmp(rt.array_size(st_tops), 0, '>'):
        for _k in range(int(0), int(_sub(rt.array_size(st_tops), 1)) + 1):
            if (_cmp(rt.array_get(st_tops, _k), _top, '>=') and _cmp(rt.array_get(st_bots, _k), _bot, '<=')):
                _hit = True
                break
    return _hit


def pv_addBox(rt: PineRuntime, _leftT: int | None, _top: float | None, _bot: float | None, _brd: str | None, _bg: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    i_pvBxWidth = rt.state.get('i_pvBxWidth')
    pv_pbBots = rt.state.get('pv_pbBots')
    pv_pbBoxes = rt.state.get('pv_pbBoxes')
    pv_pbTops = rt.state.get('pv_pbTops')
    _bx = rt.box_new(_leftT, _top, time, _bot, border_color=_brd, bgcolor=_bg, border_width=i_pvBxWidth, border_style=line_mod.style_solid, xloc=rt.xloc.bar_time)
    rt.array_push(pv_pbBoxes, _bx)
    rt.array_push(pv_pbTops, _top)
    return rt.array_push(pv_pbBots, _bot)


def pv_findBreak(rt: PineRuntime, _level: float | None, _isSupp: bool):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    i_pvLookback = rt.state.get('i_pvLookback')
    _breakK = _neg(1)
    if _cmp(i_pvLookback, 1, '>'):
        for k in range(int(_sub(i_pvLookback, 1)), int(0) + 1):
            _broken = (_cmp(rt.series_get(low, k), _level, '<') if _isSupp else _cmp(rt.series_get(high, k), _level, '>'))
            if _broken:
                _breakK = k
                break
    return _breakK


def pv_addAB(rt: PineRuntime, _level: float | None, _isSupp: bool):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    PV_AB_ACTIVE = rt.state.get('PV_AB_ACTIVE')
    PV_AB_BROKEN = rt.state.get('PV_AB_BROKEN')
    i_pvAbWidth = rt.state.get('i_pvAbWidth')
    i_pvLookback = rt.state.get('i_pvLookback')
    pv_abLevels = rt.state.get('pv_abLevels')
    pv_abLines = rt.state.get('pv_abLines')
    pv_abSupp = rt.state.get('pv_abSupp')
    _ln = rt.line_new(rt.series_get(time, i_pvLookback), _level, time, _level, color=PV_AB_ACTIVE, style=line_mod.style_solid, width=i_pvAbWidth, xloc=rt.xloc.bar_time)
    _breakK = pv_findBreak(rt, _level, _isSupp)
    if _cmp(_breakK, 0, '>='):
        rt.line_set_x2(_ln, rt.series_get(time, _breakK))
        return rt.line_set_color(_ln, PV_AB_BROKEN)
    else:
        rt.array_push(pv_abLines, _ln)
        rt.array_push(pv_abLevels, _level)
        return rt.array_push(pv_abSupp, _isSupp)


def pv_drawLink(rt: PineRuntime, _x1: int | None, _y1: float | None, _x2: int | None, _y2: float | None, _col: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    i_pvLkWidth = rt.state.get('i_pvLkWidth')
    return rt.line_new(_x1, _y1, _x2, _y2, color=_col, width=i_pvLkWidth)


def pine_main(rt: PineRuntime) -> None:
    """Ejecuta una barra del indicador."""
    open = rt.open
    high = rt.high
    low = rt.low
    close = rt.close
    volume = rt.volume
    time = rt.time
    bar_index = rt.bar_index
    strategy = rt.strategy
    timeframe = rt.timeframe

    if 'BX_50_STYLE' not in rt.state:
        rt.state['BX_50_STYLE'] = line_mod.style_dashed
    BX_50_STYLE = rt.state['BX_50_STYLE']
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
    if 'bb_phase' not in rt.state:
        rt.state['bb_phase'] = PHASE_NONE
    bb_phase = rt.state['bb_phase']
    if 'bb_dir' not in rt.state:
        rt.state['bb_dir'] = 0
    bb_dir = rt.state['bb_dir']
    if 'bb_top' not in rt.state:
        rt.state['bb_top'] = None
    bb_top = rt.state['bb_top']
    if 'bb_bottom' not in rt.state:
        rt.state['bb_bottom'] = None
    bb_bottom = rt.state['bb_bottom']
    if 'bb_anchor' not in rt.state:
        rt.state['bb_anchor'] = None
    bb_anchor = rt.state['bb_anchor']
    if 'bb_extreme' not in rt.state:
        rt.state['bb_extreme'] = None
    bb_extreme = rt.state['bb_extreme']
    if 'bb_extremeIdx' not in rt.state:
        rt.state['bb_extremeIdx'] = None
    bb_extremeIdx = rt.state['bb_extremeIdx']
    if 'bb_confirmLvl' not in rt.state:
        rt.state['bb_confirmLvl'] = None
    bb_confirmLvl = rt.state['bb_confirmLvl']
    if 'bb_retrace' not in rt.state:
        rt.state['bb_retrace'] = None
    bb_retrace = rt.state['bb_retrace']
    if 'bb_retraceIdx' not in rt.state:
        rt.state['bb_retraceIdx'] = None
    bb_retraceIdx = rt.state['bb_retraceIdx']
    if 'bb_startIdx' not in rt.state:
        rt.state['bb_startIdx'] = None
    bb_startIdx = rt.state['bb_startIdx']
    if 'bb_barsSince' not in rt.state:
        rt.state['bb_barsSince'] = 0
    bb_barsSince = rt.state['bb_barsSince']
    if 'bb_locked' not in rt.state:
        rt.state['bb_locked'] = False
    bb_locked = rt.state['bb_locked']
    if 'bb_boxDraw' not in rt.state:
        rt.state['bb_boxDraw'] = None
    bb_boxDraw = rt.state['bb_boxDraw']
    if 'bb_confirmVL' not in rt.state:
        rt.state['bb_confirmVL'] = None
    bb_confirmVL = rt.state['bb_confirmVL']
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
    if 'st_ids' not in rt.state:
        rt.state['st_ids'] = rt.array_from(0, 0, 0, 0)
    st_ids = rt.state['st_ids']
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
    if 'st_boxes' not in rt.state:
        rt.state['st_boxes'] = rt.array_new()
    st_boxes = rt.state['st_boxes']
    if 'st_tops' not in rt.state:
        rt.state['st_tops'] = rt.array_new()
    st_tops = rt.state['st_tops']
    if 'st_bots' not in rt.state:
        rt.state['st_bots'] = rt.array_new()
    st_bots = rt.state['st_bots']
    if 'st_pBoxTop' not in rt.state:
        rt.state['st_pBoxTop'] = None
    st_pBoxTop = rt.state['st_pBoxTop']
    if 'st_pBoxBot' not in rt.state:
        rt.state['st_pBoxBot'] = None
    st_pBoxBot = rt.state['st_pBoxBot']
    if 'st_pBox' not in rt.state:
        rt.state['st_pBox'] = None
    st_pBox = rt.state['st_pBox']
    if 'pv_abLines' not in rt.state:
        rt.state['pv_abLines'] = rt.array_new()
    pv_abLines = rt.state['pv_abLines']
    if 'pv_abLevels' not in rt.state:
        rt.state['pv_abLevels'] = rt.array_new()
    pv_abLevels = rt.state['pv_abLevels']
    if 'pv_abSupp' not in rt.state:
        rt.state['pv_abSupp'] = rt.array_new()
    pv_abSupp = rt.state['pv_abSupp']
    if 'pv_idH' not in rt.state:
        rt.state['pv_idH'] = 0
    pv_idH = rt.state['pv_idH']
    if 'pv_idL' not in rt.state:
        rt.state['pv_idL'] = 0
    pv_idL = rt.state['pv_idL']
    if 'pv_lastH' not in rt.state:
        rt.state['pv_lastH'] = None
    pv_lastH = rt.state['pv_lastH']
    if 'pv_lastHB' not in rt.state:
        rt.state['pv_lastHB'] = None
    pv_lastHB = rt.state['pv_lastHB']
    if 'pv_lastHT' not in rt.state:
        rt.state['pv_lastHT'] = None
    pv_lastHT = rt.state['pv_lastHT']
    if 'pv_lastL' not in rt.state:
        rt.state['pv_lastL'] = None
    pv_lastL = rt.state['pv_lastL']
    if 'pv_lastLB' not in rt.state:
        rt.state['pv_lastLB'] = None
    pv_lastLB = rt.state['pv_lastLB']
    if 'pv_lastLT' not in rt.state:
        rt.state['pv_lastLT'] = None
    pv_lastLT = rt.state['pv_lastLT']
    if 'pv_anchorH' not in rt.state:
        rt.state['pv_anchorH'] = None
    pv_anchorH = rt.state['pv_anchorH']
    if 'pv_anchorHB' not in rt.state:
        rt.state['pv_anchorHB'] = None
    pv_anchorHB = rt.state['pv_anchorHB']
    if 'pv_anchorHT' not in rt.state:
        rt.state['pv_anchorHT'] = None
    pv_anchorHT = rt.state['pv_anchorHT']
    if 'pv_anchorL' not in rt.state:
        rt.state['pv_anchorL'] = None
    pv_anchorL = rt.state['pv_anchorL']
    if 'pv_anchorLB' not in rt.state:
        rt.state['pv_anchorLB'] = None
    pv_anchorLB = rt.state['pv_anchorLB']
    if 'pv_anchorLT' not in rt.state:
        rt.state['pv_anchorLT'] = None
    pv_anchorLT = rt.state['pv_anchorLT']
    if 'pv_deepestL' not in rt.state:
        rt.state['pv_deepestL'] = None
    pv_deepestL = rt.state['pv_deepestL']
    if 'pv_highestH' not in rt.state:
        rt.state['pv_highestH'] = None
    pv_highestH = rt.state['pv_highestH']
    if 'pv_pbBoxes' not in rt.state:
        rt.state['pv_pbBoxes'] = rt.array_new()
    pv_pbBoxes = rt.state['pv_pbBoxes']
    if 'pv_pbTops' not in rt.state:
        rt.state['pv_pbTops'] = rt.array_new()
    pv_pbTops = rt.state['pv_pbTops']
    if 'pv_pbBots' not in rt.state:
        rt.state['pv_pbBots'] = rt.array_new()
    pv_pbBots = rt.state['pv_pbBots']

    GRP_BOX = '▸ Box Engine'
    rt.state['GRP_BOX'] = GRP_BOX
    i_bxEnabled = rt.input_bool(True, 'Activar', group=GRP_BOX, tooltip=_add(_add(_add(_add(_add(_add(_add('Motor de cajas de consolidación.\\n\\n', 'Ciclo de vida:\\n'), '1. BUILDING (púrpura): Se detectó un swing y la caja se está formando. '), 'El extremo aún puede expandirse con nuevas velas.\\n\\n'), '2. CONFIRMED (azul): El precio retrocedió lo suficiente (Confirm Ratio). '), 'Zona de consolidación válida, esperamos ruptura.\\n\\n'), '3. BROKEN (gris): Una mecha superó el borde de la caja. '), 'Se congela y se inicia una nueva caja desde el retrace o el extremo.'))
    rt.state['i_bxEnabled'] = i_bxEnabled
    i_bxLookback = rt.input_int(1, 'Swing Lookback', group=GRP_BOX, minval=1, maxval=100, tooltip='Velas a cada lado para detectar swing high/low. 1 = más sensible')
    rt.state['i_bxLookback'] = i_bxLookback
    i_bxConfirmRatio = rt.input_float(0.5, 'Confirm Ratio', group=GRP_BOX, minval=0, maxval=1, step=0.05, tooltip='Proporción del rango que debe retroceder el precio para confirmar (0.50 = 50%)')
    rt.state['i_bxConfirmRatio'] = i_bxConfirmRatio
    GRP_BX_COL = '▸ Colores'
    rt.state['GRP_BX_COL'] = GRP_BX_COL
    BX_BUILD_COLOR = rt.input_color(color.new(color.purple, 75), 'Building', group=GRP_BX_COL, tooltip='Caja en construcción: se detectó un swing anchor y el extremo aún puede expandirse con cada nueva vela')
    rt.state['BX_BUILD_COLOR'] = BX_BUILD_COLOR
    BX_CONFIRM_COLOR = rt.input_color(color.new(color.blue, 70), 'Confirmed', group=GRP_BX_COL, tooltip='Caja confirmada: el precio retrocedió al menos el Confirm Ratio del rango. Zona de consolidación válida, esperando ruptura')
    rt.state['BX_CONFIRM_COLOR'] = BX_CONFIRM_COLOR
    BX_BROKEN_COLOR = rt.input_color(color.new(color.gray, 80), 'Broken', group=GRP_BX_COL, tooltip='Caja rota: una mecha superó el top (break up) o perforó el bottom (break down). La caja se congela')
    rt.state['BX_BROKEN_COLOR'] = BX_BROKEN_COLOR
    BX_50_COLOR = rt.input_color(color.new(color.yellow, 30), 'Línea Confirm Ratio', group=GRP_BX_COL, tooltip='Línea punteada en el nivel de confirmación de la caja. Coincide con el Confirm Ratio configurado')
    rt.state['BX_50_COLOR'] = BX_50_COLOR
    BX_VCONFIRM_COLOR = rt.input_color(color.new('#ffffff', 0), 'Línea Confirm (vertical)', group=GRP_BX_COL, tooltip='Línea vertical que marca la vela exacta donde la caja pasa de BUILDING a CONFIRMED')
    rt.state['BX_VCONFIRM_COLOR'] = BX_VCONFIRM_COLOR
    GRP_BB = '▸ Bubble Engine'
    rt.state['GRP_BB'] = GRP_BB
    i_bbEnabled = rt.input_bool(True, 'Activar', group=GRP_BB, tooltip=_add(_add(_add(_add(_add(_add('Motor de burbujas (BoxEngine con ratio=0).\\n\\n', 'Ciclo de vida:\\n'), '1. BUILDING (púrpura): Se detectó un swing y la burbuja se está formando.\\n\\n'), '2. CONFIRMED (azul): El lock se activó (el precio dejó de empujar). '), 'Con ratio=0, la confirmación es inmediata al lock.\\n\\n'), '3. BROKEN (gris): Una mecha superó el borde. '), 'Se congela y se inicia una nueva burbuja.'))
    rt.state['i_bbEnabled'] = i_bbEnabled
    i_bbLookback = rt.input_int(1, 'Swing Lookback', group=GRP_BB, minval=1, maxval=100, tooltip='Velas a cada lado para detectar swing high/low. 1 = más sensible')
    rt.state['i_bbLookback'] = i_bbLookback
    BB_CONFIRM_RATIO = 0.0
    rt.state['BB_CONFIRM_RATIO'] = BB_CONFIRM_RATIO
    GRP_BB_COL = '▸ Colores'
    rt.state['GRP_BB_COL'] = GRP_BB_COL
    BB_BUILD_COLOR = rt.input_color(color.new(color.purple, 75), 'Building', group=GRP_BB_COL, tooltip='Burbuja en construcción: se detectó un swing anchor y el extremo aún puede expandirse')
    rt.state['BB_BUILD_COLOR'] = BB_BUILD_COLOR
    BB_CONFIRM_COLOR = rt.input_color(color.new(color.blue, 70), 'Confirmed', group=GRP_BB_COL, tooltip='Burbuja confirmada: el lock se activó. Con ratio=0, confirma inmediatamente')
    rt.state['BB_CONFIRM_COLOR'] = BB_CONFIRM_COLOR
    BB_BROKEN_COLOR = rt.input_color(color.new(color.gray, 80), 'Broken', group=GRP_BB_COL, tooltip='Burbuja rota: una mecha superó el top o perforó el bottom. Se congela')
    rt.state['BB_BROKEN_COLOR'] = BB_BROKEN_COLOR
    BB_VCONFIRM_COLOR = rt.input_color(color.new('#ffffff', 0), 'Línea Confirm (vertical)', group=GRP_BB_COL, tooltip='Línea vertical que marca la vela exacta donde la burbuja se confirma (lock activado)')
    rt.state['BB_VCONFIRM_COLOR'] = BB_VCONFIRM_COLOR
    GRP_ST = '▸ General'
    rt.state['GRP_ST'] = GRP_ST
    i_stLookback = rt.input_int(1, 'Swing Lookback', group=GRP_ST, minval=1, maxval=50, tooltip='Velas a cada lado para confirmar pivot')
    rt.state['i_stLookback'] = i_stLookback
    GRP_ST_LK = '▸ Links'
    rt.state['GRP_ST_LK'] = GRP_ST_LK
    i_stShowLK = rt.input_bool(True, 'Mostrar Links', group=GRP_ST_LK)
    rt.state['i_stShowLK'] = i_stShowLK
    i_stLkWidth = rt.input_int(2, 'Grosor', group=GRP_ST_LK, minval=1, maxval=5)
    rt.state['i_stLkWidth'] = i_stLkWidth
    ST_COL_HH = rt.input_color(color.new(color.green, 20), 'HH — Breakout alcista', group=GRP_ST_LK)
    rt.state['ST_COL_HH'] = ST_COL_HH
    ST_COL_HL = rt.input_color(color.new(color.teal, 20), 'HL — Retrace alcista', group=GRP_ST_LK)
    rt.state['ST_COL_HL'] = ST_COL_HL
    ST_COL_LH = rt.input_color(color.new(color.orange, 20), 'LH — Retrace bajista', group=GRP_ST_LK)
    rt.state['ST_COL_LH'] = ST_COL_LH
    ST_COL_LL = rt.input_color(color.new(color.red, 20), 'LL — Breakout bajista', group=GRP_ST_LK)
    rt.state['ST_COL_LL'] = ST_COL_LL
    ST_COL_INIT = rt.input_color(color.new(color.gray, 40), 'Inicial (sin ref)', group=GRP_ST_LK)
    rt.state['ST_COL_INIT'] = ST_COL_INIT
    GRP_ST_LBL = '▸ Labels'
    rt.state['GRP_ST_LBL'] = GRP_ST_LBL
    i_stShowLabels = rt.input_bool(True, 'Mostrar Labels', group=GRP_ST_LBL)
    rt.state['i_stShowLabels'] = i_stShowLabels
    GRP_ST_BX = '▸ Boxes'
    rt.state['GRP_ST_BX'] = GRP_ST_BX
    i_stShowBoxes = rt.input_bool(True, 'Mostrar Boxes', group=GRP_ST_BX)
    rt.state['i_stShowBoxes'] = i_stShowBoxes
    i_stBxWidth = rt.input_int(1, 'Grosor borde', group=GRP_ST_BX, minval=1, maxval=5)
    rt.state['i_stBxWidth'] = i_stBxWidth
    i_stRetMode = rt.input_string('Último', 'Retrace para caja', group=GRP_ST_BX, options=['Último', 'Más profundo'], tooltip="'Último' usa el último LL/HH. 'Más profundo' usa el LL/HH más extremo del tramo.")
    rt.state['i_stRetMode'] = i_stRetMode
    ST_BULL_BRD = rt.input_color(color.new(color.green, 30), 'Bull (LL→HH) Borde', group=GRP_ST_BX)
    rt.state['ST_BULL_BRD'] = ST_BULL_BRD
    ST_BULL_BG = rt.input_color(color.new(color.green, 88), 'Bull (LL→HH) Fondo', group=GRP_ST_BX)
    rt.state['ST_BULL_BG'] = ST_BULL_BG
    ST_BEAR_BRD = rt.input_color(color.new(color.red, 30), 'Bear (HH→LL) Borde', group=GRP_ST_BX)
    rt.state['ST_BEAR_BRD'] = ST_BEAR_BRD
    ST_BEAR_BG = rt.input_color(color.new(color.red, 88), 'Bear (HH→LL) Fondo', group=GRP_ST_BX)
    rt.state['ST_BEAR_BG'] = ST_BEAR_BG
    GRP_PV = '▸ General'
    rt.state['GRP_PV'] = GRP_PV
    i_pvLookback = rt.input_int(1, 'Swing Lookback', group=GRP_PV, minval=1, tooltip='Velas a cada lado para confirmar pivot')
    rt.state['i_pvLookback'] = i_pvLookback
    PV_COL_RAW = rt.input_color(color.new(color.yellow, 20), 'Raw Pivots', group=GRP_PV)
    rt.state['PV_COL_RAW'] = PV_COL_RAW
    GRP_PV_AB = '▸ AB Lines'
    rt.state['GRP_PV_AB'] = GRP_PV_AB
    i_pvShowAB = rt.input_bool(True, 'Mostrar AB Lines', group=GRP_PV_AB, tooltip='Líneas horizontales desde cada pivot hasta que el precio las rompe')
    rt.state['i_pvShowAB'] = i_pvShowAB
    i_pvAbWidth = rt.input_int(1, 'Grosor', group=GRP_PV_AB, minval=1, maxval=5)
    rt.state['i_pvAbWidth'] = i_pvAbWidth
    PV_AB_ACTIVE = rt.input_color(color.new('#ffa600', 60), 'Activa', group=GRP_PV_AB)
    rt.state['PV_AB_ACTIVE'] = PV_AB_ACTIVE
    PV_AB_BROKEN = rt.input_color(color.new(color.gray, 60), 'Rota', group=GRP_PV_AB)
    rt.state['PV_AB_BROKEN'] = PV_AB_BROKEN
    GRP_PV_LK = '▸ Links H↔L'
    rt.state['GRP_PV_LK'] = GRP_PV_LK
    i_pvShowLinks = rt.input_bool(True, 'Mostrar Links', group=GRP_PV_LK, tooltip='Líneas diagonales entre pivots opuestos')
    rt.state['i_pvShowLinks'] = i_pvShowLinks
    i_pvLkWidth = rt.input_int(2, 'Grosor', group=GRP_PV_LK, minval=1, maxval=5)
    rt.state['i_pvLkWidth'] = i_pvLkWidth
    PV_COL_LINK = rt.input_color(color.new('#ffa600', 20), 'Normal (naranja)', group=GRP_PV_LK)
    rt.state['PV_COL_LINK'] = PV_COL_LINK
    PV_COL_LINK_INV_H = rt.input_color(color.new(color.green, 20), 'Invertido H<L (verde)', group=GRP_PV_LK)
    rt.state['PV_COL_LINK_INV_H'] = PV_COL_LINK_INV_H
    PV_COL_LINK_INV_L = rt.input_color(color.new(color.red, 20), 'Invertido L>H (rojo)', group=GRP_PV_LK)
    rt.state['PV_COL_LINK_INV_L'] = PV_COL_LINK_INV_L
    PV_COL_LINK_WHITE = rt.input_color(color.new(color.blue, 20), 'Anchor (azul)', group=GRP_PV_LK)
    rt.state['PV_COL_LINK_WHITE'] = PV_COL_LINK_WHITE
    PV_COL_LINK_GRAY = rt.input_color(color.new(color.gray, 20), 'Sin récord (gris)', group=GRP_PV_LK)
    rt.state['PV_COL_LINK_GRAY'] = PV_COL_LINK_GRAY
    GRP_PV_BX = '▸ Boxes'
    rt.state['GRP_PV_BX'] = GRP_PV_BX
    i_pvShowBoxes = rt.input_bool(True, 'Mostrar Boxes', group=GRP_PV_BX, tooltip='Cajas entre pivots H↔L')
    rt.state['i_pvShowBoxes'] = i_pvShowBoxes
    i_pvBxWidth = rt.input_int(1, 'Grosor borde', group=GRP_PV_BX, minval=1, maxval=5)
    rt.state['i_pvBxWidth'] = i_pvBxWidth
    PV_PB_BRD = rt.input_color(color.new(color.yellow, 30), 'Normal Borde', group=GRP_PV_BX)
    rt.state['PV_PB_BRD'] = PV_PB_BRD
    PV_PB_BG = rt.input_color(color.new(color.yellow, 90), 'Normal Fondo', group=GRP_PV_BX)
    rt.state['PV_PB_BG'] = PV_PB_BG
    PV_PB_BLUE_BRD = rt.input_color(color.new(color.blue, 30), 'Anchor Borde', group=GRP_PV_BX)
    rt.state['PV_PB_BLUE_BRD'] = PV_PB_BLUE_BRD
    PV_PB_BLUE_BG = rt.input_color(color.new(color.blue, 90), 'Anchor Fondo', group=GRP_PV_BX)
    rt.state['PV_PB_BLUE_BG'] = PV_PB_BLUE_BG
    if barstate.isconfirmed:
        if i_bxEnabled:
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
                        rt.box_set_border_color(bx_boxDraw, color.new(color.gray, 40))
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
                            bx_confirmVL = rt.line_new(time, bx_bottom, time, bx_top, color=BX_VCONFIRM_COLOR, style=line_mod.style_dashed, width=2, xloc=rt.xloc.bar_time)
                            if (bx_dir == DIR_UP):
                                bx_retrace = low
                                bx_retraceIdx = time
                            else:
                                bx_retrace = high
                                bx_retraceIdx = time
                if (bx_phase != PHASE_NONE):
                    bxCol = (BX_BUILD_COLOR if (bx_phase == PHASE_BUILDING) else BX_CONFIRM_COLOR)
                    bxBrd = (color.new(color.purple, 30) if (bx_phase == PHASE_BUILDING) else color.new(color.blue, 20))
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
                        bx_midLine = rt.line_new(bx_startIdx, bx_confirmLvl, time, bx_confirmLvl, color=BX_50_COLOR, style=BX_50_STYLE, width=1, xloc=rt.xloc.bar_time)
            elif (bx_phase == PHASE_CONFIRMED):
                if (bx_dir == DIR_UP):
                    if (na(bx_retrace) or _cmp(low, bx_retrace, '<')):
                        bx_retrace = low
                        bx_retraceIdx = time
                else:
                    if (na(bx_retrace) or _cmp(high, bx_retrace, '>')):
                        bx_retrace = high
                        bx_retraceIdx = time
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
                        rt.box_set_border_color(bx_boxDraw, color.new(color.gray, 40))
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
                            bx_bottom = bx_bottom
                            bx_top = high
                            bx_extreme = close
                            bx_extremeIdx = time
                    bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, bx_dir, i_bxConfirmRatio)
                bxCol2 = (BX_BUILD_COLOR if (bx_phase == PHASE_BUILDING) else BX_CONFIRM_COLOR)
                bxBrd2 = (color.new(color.purple, 30) if (bx_phase == PHASE_BUILDING) else color.new(color.blue, 20))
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
                    bx_midLine = rt.line_new(bx_startIdx, bx_confirmLvl, time, bx_confirmLvl, color=BX_50_COLOR, style=BX_50_STYLE, width=1, xloc=rt.xloc.bar_time)
                if (not na(bx_confirmVL)):
                    rt.line_set_y1(bx_confirmVL, bx_bottom)
                    rt.line_set_y2(bx_confirmVL, bx_top)
    if barstate.isconfirmed:
        if i_bbEnabled:
            if (bb_phase == PHASE_NONE):
                bbFoundLow = isSwingLow(rt, i_bbLookback)
                bbFoundHigh = isSwingHigh(rt, i_bbLookback)
                if (bbFoundLow and (not bbFoundHigh)):
                    bb_aP = rt.series_get(low, i_bbLookback)
                    bb_aI = rt.series_get(time, i_bbLookback)
                    bb_phase = PHASE_BUILDING
                    bb_dir = DIR_UP
                    bb_anchor = bb_aP
                    bb_startIdx = bb_aI
                    bb_retrace = None
                    bb_retraceIdx = None
                    bb_bottom = bb_aP
                    bb_top = bb_aP
                    bb_extreme = bb_aP
                    bb_extremeIdx = bb_aI
                    bbLastExp = i_bbLookback
                    for j in range(int(i_bbLookback), int(0) + 1):
                        if _cmp(rt.series_get(high, j), bb_top, '>'):
                            bb_top = rt.series_get(high, j)
                            bbLastExp = j
                        if _cmp(rt.series_get(close, j), bb_extreme, '>'):
                            bb_extreme = rt.series_get(close, j)
                            bb_extremeIdx = rt.series_get(time, j)
                    bb_barsSince = bbLastExp
                    bb_locked = _cmp(bbLastExp, i_bbLookback, '>=')
                    bb_confirmLvl = calcConfirmLevel(rt, bb_top, bb_bottom, DIR_UP, BB_CONFIRM_RATIO)
                elif (bbFoundHigh and (not bbFoundLow)):
                    bb_aP = rt.series_get(high, i_bbLookback)
                    bb_aI = rt.series_get(time, i_bbLookback)
                    bb_phase = PHASE_BUILDING
                    bb_dir = DIR_DOWN
                    bb_anchor = bb_aP
                    bb_startIdx = bb_aI
                    bb_retrace = None
                    bb_retraceIdx = None
                    bb_top = bb_aP
                    bb_bottom = bb_aP
                    bb_extreme = bb_aP
                    bb_extremeIdx = bb_aI
                    bbLastExp = i_bbLookback
                    for j in range(int(i_bbLookback), int(0) + 1):
                        if _cmp(rt.series_get(low, j), bb_bottom, '<'):
                            bb_bottom = rt.series_get(low, j)
                            bbLastExp = j
                        if _cmp(rt.series_get(close, j), bb_extreme, '<'):
                            bb_extreme = rt.series_get(close, j)
                            bb_extremeIdx = rt.series_get(time, j)
                    bb_barsSince = bbLastExp
                    bb_locked = _cmp(bbLastExp, i_bbLookback, '>=')
                    bb_confirmLvl = calcConfirmLevel(rt, bb_top, bb_bottom, DIR_DOWN, BB_CONFIRM_RATIO)
            elif (bb_phase == PHASE_BUILDING):
                bbBorderExp = False
                if (bb_dir == DIR_UP):
                    if _cmp(high, bb_top, '>'):
                        bb_top = high
                        bbBorderExp = True
                else:
                    if _cmp(low, bb_bottom, '<'):
                        bb_bottom = low
                        bbBorderExp = True
                bbNewExt = False
                if (bb_dir == DIR_UP):
                    if _cmp(close, bb_extreme, '>'):
                        bb_extreme = close
                        bb_extremeIdx = time
                        bbNewExt = True
                else:
                    if _cmp(close, bb_extreme, '<'):
                        bb_extreme = close
                        bb_extremeIdx = time
                        bbNewExt = True
                if bbBorderExp:
                    bb_barsSince = 0
                    bb_locked = False
                else:
                    bb_barsSince += 1
                if ((not bb_locked) and _cmp(bb_barsSince, i_bbLookback, '>=')):
                    bb_locked = True
                bbBuildBreak = False
                if ((bb_dir == DIR_UP) and _cmp(low, bb_bottom, '<')):
                    bbBuildBreak = True
                elif ((bb_dir == DIR_DOWN) and _cmp(high, bb_top, '>')):
                    bbBuildBreak = True
                if bbBuildBreak:
                    if (not na(bb_boxDraw)):
                        rt.box_set_right(bb_boxDraw, time)
                        rt.box_set_bgcolor(bb_boxDraw, BB_BROKEN_COLOR)
                        rt.box_set_border_color(bb_boxDraw, color.new(color.gray, 40))
                    if (not na(bb_confirmVL)):
                        rt.line_set_y1(bb_confirmVL, bb_bottom)
                        rt.line_set_y2(bb_confirmVL, bb_top)
                    bb_boxDraw = None
                    bb_confirmVL = None
                    if (bb_dir == DIR_UP):
                        bb_eI = nz(bb_extremeIdx, time)
                        bb_phase = PHASE_BUILDING
                        bb_dir = DIR_DOWN
                        bb_anchor = bb_top
                        bb_startIdx = bb_eI
                        bb_barsSince = 0
                        bb_locked = False
                        bb_retrace = None
                        bb_retraceIdx = None
                        bb_top = bb_top
                        bb_bottom = low
                        bb_extreme = close
                        bb_extremeIdx = time
                    else:
                        bb_eI = nz(bb_extremeIdx, time)
                        bb_phase = PHASE_BUILDING
                        bb_dir = DIR_UP
                        bb_anchor = bb_bottom
                        bb_startIdx = bb_eI
                        bb_barsSince = 0
                        bb_locked = False
                        bb_retrace = None
                        bb_retraceIdx = None
                        bb_bottom = bb_bottom
                        bb_top = high
                        bb_extreme = close
                        bb_extremeIdx = time
                    bb_confirmLvl = calcConfirmLevel(rt, bb_top, bb_bottom, bb_dir, BB_CONFIRM_RATIO)
                else:
                    if bb_locked:
                        bb_confirmLvl = calcConfirmLevel(rt, bb_top, bb_bottom, bb_dir, BB_CONFIRM_RATIO)
                        bbConf = False
                        if (bb_dir == DIR_UP):
                            bbConf = _cmp(low, bb_confirmLvl, '<=')
                        else:
                            bbConf = _cmp(high, bb_confirmLvl, '>=')
                        if bbConf:
                            bb_phase = PHASE_CONFIRMED
                            bb_confirmVL = rt.line_new(time, bb_bottom, time, bb_top, color=BB_VCONFIRM_COLOR, style=line_mod.style_dashed, width=2, xloc=rt.xloc.bar_time)
                            if (bb_dir == DIR_UP):
                                bb_retrace = low
                                bb_retraceIdx = time
                            else:
                                bb_retrace = high
                                bb_retraceIdx = time
                if (bb_phase != PHASE_NONE):
                    bbCol = (BB_BUILD_COLOR if (bb_phase == PHASE_BUILDING) else BB_CONFIRM_COLOR)
                    bbBrd = (color.new(color.purple, 30) if (bb_phase == PHASE_BUILDING) else color.new(color.blue, 20))
                    if (not na(bb_boxDraw)):
                        rt.box_set_right(bb_boxDraw, time)
                        rt.box_set_top(bb_boxDraw, bb_top)
                        rt.box_set_bottom(bb_boxDraw, bb_bottom)
                        rt.box_set_bgcolor(bb_boxDraw, bbCol)
                        rt.box_set_border_color(bb_boxDraw, bbBrd)
                    else:
                        bb_boxDraw = rt.box_new(bb_startIdx, bb_top, time, bb_bottom, border_color=bbBrd, bgcolor=bbCol, border_width=1, xloc=rt.xloc.bar_time)
            elif (bb_phase == PHASE_CONFIRMED):
                if (bb_dir == DIR_UP):
                    if (na(bb_retrace) or _cmp(low, bb_retrace, '<')):
                        bb_retrace = low
                        bb_retraceIdx = time
                else:
                    if (na(bb_retrace) or _cmp(high, bb_retrace, '>')):
                        bb_retrace = high
                        bb_retraceIdx = time
                bbBreak = 0
                if (bb_dir == DIR_UP):
                    if _cmp(high, bb_top, '>'):
                        bbBreak = 1
                    elif _cmp(low, bb_bottom, '<'):
                        bbBreak = _neg(1)
                else:
                    if _cmp(low, bb_bottom, '<'):
                        bbBreak = 1
                    elif _cmp(high, bb_top, '>'):
                        bbBreak = _neg(1)
                if (bbBreak != 0):
                    if (not na(bb_boxDraw)):
                        rt.box_set_right(bb_boxDraw, time)
                        rt.box_set_bgcolor(bb_boxDraw, BB_BROKEN_COLOR)
                        rt.box_set_border_color(bb_boxDraw, color.new(color.gray, 40))
                    if (not na(bb_confirmVL)):
                        rt.line_set_y1(bb_confirmVL, bb_bottom)
                        rt.line_set_y2(bb_confirmVL, bb_top)
                    bb_boxDraw = None
                    bb_confirmVL = None
                    if (bbBreak == 1):
                        if (bb_dir == DIR_UP):
                            bb_rP = nz(bb_retrace, bb_bottom)
                            bb_rI = nz(bb_retraceIdx, time)
                            bb_phase = PHASE_BUILDING
                            bb_dir = DIR_UP
                            bb_anchor = bb_rP
                            bb_startIdx = bb_rI
                            bb_barsSince = 0
                            bb_locked = False
                            bb_retrace = None
                            bb_retraceIdx = None
                            bb_bottom = bb_rP
                            bb_top = high
                            bb_extreme = close
                            bb_extremeIdx = time
                        else:
                            bb_rP = nz(bb_retrace, bb_top)
                            bb_rI = nz(bb_retraceIdx, time)
                            bb_phase = PHASE_BUILDING
                            bb_dir = DIR_DOWN
                            bb_anchor = bb_rP
                            bb_startIdx = bb_rI
                            bb_barsSince = 0
                            bb_locked = False
                            bb_retrace = None
                            bb_retraceIdx = None
                            bb_top = bb_rP
                            bb_bottom = low
                            bb_extreme = close
                            bb_extremeIdx = time
                    else:
                        if (bb_dir == DIR_UP):
                            bb_eI = nz(bb_extremeIdx, time)
                            bb_phase = PHASE_BUILDING
                            bb_dir = DIR_DOWN
                            bb_anchor = bb_top
                            bb_startIdx = bb_eI
                            bb_barsSince = 0
                            bb_locked = False
                            bb_retrace = None
                            bb_retraceIdx = None
                            bb_top = bb_top
                            bb_bottom = low
                            bb_extreme = close
                            bb_extremeIdx = time
                        else:
                            bb_eI = nz(bb_extremeIdx, time)
                            bb_phase = PHASE_BUILDING
                            bb_dir = DIR_UP
                            bb_anchor = bb_bottom
                            bb_startIdx = bb_eI
                            bb_barsSince = 0
                            bb_locked = False
                            bb_retrace = None
                            bb_retraceIdx = None
                            bb_bottom = bb_bottom
                            bb_top = high
                            bb_extreme = close
                            bb_extremeIdx = time
                    bb_confirmLvl = calcConfirmLevel(rt, bb_top, bb_bottom, bb_dir, BB_CONFIRM_RATIO)
                bbCol2 = (BB_BUILD_COLOR if (bb_phase == PHASE_BUILDING) else BB_CONFIRM_COLOR)
                bbBrd2 = (color.new(color.purple, 30) if (bb_phase == PHASE_BUILDING) else color.new(color.blue, 20))
                if (not na(bb_boxDraw)):
                    rt.box_set_right(bb_boxDraw, time)
                    rt.box_set_top(bb_boxDraw, bb_top)
                    rt.box_set_bottom(bb_boxDraw, bb_bottom)
                    rt.box_set_bgcolor(bb_boxDraw, bbCol2)
                    rt.box_set_border_color(bb_boxDraw, bbBrd2)
                else:
                    bb_boxDraw = rt.box_new(bb_startIdx, bb_top, time, bb_bottom, border_color=bbBrd2, bgcolor=bbCol2, border_width=1, xloc=rt.xloc.bar_time)
                if (not na(bb_confirmVL)):
                    rt.line_set_y1(bb_confirmVL, bb_bottom)
                    rt.line_set_y2(bb_confirmVL, bb_top)
    st_ph = ta.pivothigh(high, i_stLookback, i_stLookback)
    rt.state['st_ph'] = st_ph
    st_pl = ta.pivotlow(low, i_stLookback, i_stLookback)
    rt.state['st_pl'] = st_pl
    st_pivBI = rt.series_get(bar_index, i_stLookback)
    rt.state['st_pivBI'] = st_pivBI
    st_pivT = rt.series_get(time, i_stLookback)
    rt.state['st_pivT'] = st_pivT
    if (barstate.isconfirmed and (not na(st_ph))):
        if (st_dir == 0):
            st_swH = st_ph
            st_swHt = st_pivT
            st_swHbi = st_pivBI
            st_dir = 1
            rt.label_delete(st_pLbl)
            rt.line_delete(st_pLK)
            st_pLbl = st_labelH(rt, st_pivBI, st_ph, 'High', 0)
            st_pCls = None
            st_clsH = None
            st_pLK = None
            st_pBoxTop = None
            st_pBoxBot = None
            st_pBox = None
        elif (st_dir == _neg(1)):
            _cls = st_clsHigh(rt, st_ph, st_swH)
            _id = st_incCls(rt, _cls)
            st_pLbl = st_labelH(rt, st_pivBI, st_ph, _cls, _id)
            st_pLK = st_drawLink(rt, st_swLt, st_swL, st_pivT, st_ph, _cls)
            st_pCls = _cls
            st_clsH = _cls
            st_pBoxTop = None
            st_pBoxBot = None
            st_pBox = None
            if (na(st_deepH) or _cmp(st_ph, st_deepH, '>')):
                st_deepH = st_ph
                st_deepHt = st_pivT
            if (((_cls == 'HH') and ((st_clsL == 'LL') or (st_clsL == 'HL'))) and i_stShowBoxes):
                _boxBot = (st_deepL if ((i_stRetMode == 'Más profundo') and (not na(st_deepL))) else st_swL)
                _boxBotT = (st_deepLt if ((i_stRetMode == 'Más profundo') and (not na(st_deepLt))) else st_swLt)
                if (not st_isContained(rt, st_ph, _boxBot)):
                    st_addBox(rt, pine_math.min(_boxBotT, st_pivT), st_ph, _boxBot, ST_BULL_BRD, ST_BULL_BG)
                    st_pBoxTop = st_ph
                    st_pBoxBot = _boxBot
                    st_pBox = rt.array_last(st_boxes)
                    st_deepL = None
                    st_deepLt = None
            st_swHprev = st_swH
            st_swH = st_ph
            st_swHt = st_pivT
            st_swHbi = st_pivBI
            st_dir = 1
        else:
            if _cmp(st_ph, st_swH, '>='):
                if (not na(st_pCls)):
                    st_decCls(rt, st_pCls)
                _cls = st_clsHigh(rt, st_ph, st_swHprev)
                _id = st_incCls(rt, _cls)
                if ((st_pCls == 'HH') and (not na(st_pBoxTop))):
                    if (not na(st_pBox)):
                        rt.box_delete(st_pBox)
                    if _cmp(rt.array_size(st_tops), 0, '>'):
                        for _k in range(int(0), int(_sub(rt.array_size(st_tops), 1)) + 1):
                            if ((rt.array_get(st_tops, _k) == st_pBoxTop) and (rt.array_get(st_bots, _k) == st_pBoxBot)):
                                rt.array_remove(st_boxes, _k)
                                rt.array_remove(st_tops, _k)
                                rt.array_remove(st_bots, _k)
                                break
                st_pBoxTop = None
                st_pBoxBot = None
                st_pBox = None
                rt.label_delete(st_pLbl)
                rt.line_delete(st_pLK)
                st_pLbl = st_labelH(rt, st_pivBI, st_ph, _cls, _id)
                st_pLK = st_drawLink(rt, st_swLt, st_swL, st_pivT, st_ph, _cls)
                st_pCls = _cls
                st_clsH = _cls
                if (na(st_deepH) or _cmp(st_ph, st_deepH, '>')):
                    st_deepH = st_ph
                    st_deepHt = st_pivT
                if (((_cls == 'HH') and ((st_clsL == 'LL') or (st_clsL == 'HL'))) and i_stShowBoxes):
                    _boxBot = (st_deepL if ((i_stRetMode == 'Más profundo') and (not na(st_deepL))) else st_swL)
                    _boxBotT = (st_deepLt if ((i_stRetMode == 'Más profundo') and (not na(st_deepLt))) else st_swLt)
                    if (not st_isContained(rt, st_ph, _boxBot)):
                        st_addBox(rt, pine_math.min(_boxBotT, st_pivT), st_ph, _boxBot, ST_BULL_BRD, ST_BULL_BG)
                        st_pBoxTop = st_ph
                        st_pBoxBot = _boxBot
                        st_pBox = rt.array_last(st_boxes)
                        st_deepL = None
                        st_deepLt = None
                st_swH = st_ph
                st_swHt = st_pivT
                st_swHbi = st_pivBI
    if (barstate.isconfirmed and (not na(st_pl))):
        if (st_dir == 0):
            st_swL = st_pl
            st_swLt = st_pivT
            st_swLbi = st_pivBI
            st_dir = _neg(1)
            rt.label_delete(st_pLbl)
            rt.line_delete(st_pLK)
            st_pLbl = st_labelL(rt, st_pivBI, st_pl, 'Low', 0)
            st_pCls = None
            st_clsL = None
            st_pLK = None
            st_pBoxTop = None
            st_pBoxBot = None
            st_pBox = None
        elif (st_dir == 1):
            _cls = st_clsLow(rt, st_pl, st_swL)
            _id = st_incCls(rt, _cls)
            st_pLbl = st_labelL(rt, st_pivBI, st_pl, _cls, _id)
            st_pLK = st_drawLink(rt, st_swHt, st_swH, st_pivT, st_pl, _cls)
            st_pCls = _cls
            st_clsL = _cls
            st_pBoxTop = None
            st_pBoxBot = None
            st_pBox = None
            if (na(st_deepL) or _cmp(st_pl, st_deepL, '<')):
                st_deepL = st_pl
                st_deepLt = st_pivT
            if (((_cls == 'LL') and ((st_clsH == 'HH') or (st_clsH == 'LH'))) and i_stShowBoxes):
                _boxTop = (st_deepH if ((i_stRetMode == 'Más profundo') and (not na(st_deepH))) else st_swH)
                _boxTopT = (st_deepHt if ((i_stRetMode == 'Más profundo') and (not na(st_deepHt))) else st_swHt)
                if (not st_isContained(rt, _boxTop, st_pl)):
                    st_addBox(rt, pine_math.min(_boxTopT, st_pivT), _boxTop, st_pl, ST_BEAR_BRD, ST_BEAR_BG)
                    st_pBoxTop = _boxTop
                    st_pBoxBot = st_pl
                    st_pBox = rt.array_last(st_boxes)
                    st_deepH = None
                    st_deepHt = None
            st_swLprev = st_swL
            st_swL = st_pl
            st_swLt = st_pivT
            st_swLbi = st_pivBI
            st_dir = _neg(1)
        else:
            if _cmp(st_pl, st_swL, '<='):
                if (not na(st_pCls)):
                    st_decCls(rt, st_pCls)
                _cls = st_clsLow(rt, st_pl, st_swLprev)
                _id = st_incCls(rt, _cls)
                if ((st_pCls == 'LL') and (not na(st_pBoxTop))):
                    if (not na(st_pBox)):
                        rt.box_delete(st_pBox)
                    if _cmp(rt.array_size(st_tops), 0, '>'):
                        for _k in range(int(0), int(_sub(rt.array_size(st_tops), 1)) + 1):
                            if ((rt.array_get(st_tops, _k) == st_pBoxTop) and (rt.array_get(st_bots, _k) == st_pBoxBot)):
                                rt.array_remove(st_boxes, _k)
                                rt.array_remove(st_tops, _k)
                                rt.array_remove(st_bots, _k)
                                break
                st_pBoxTop = None
                st_pBoxBot = None
                st_pBox = None
                rt.label_delete(st_pLbl)
                rt.line_delete(st_pLK)
                st_pLbl = st_labelL(rt, st_pivBI, st_pl, _cls, _id)
                st_pLK = st_drawLink(rt, st_swHt, st_swH, st_pivT, st_pl, _cls)
                st_pCls = _cls
                st_clsL = _cls
                if (na(st_deepL) or _cmp(st_pl, st_deepL, '<')):
                    st_deepL = st_pl
                    st_deepLt = st_pivT
                if (((_cls == 'LL') and ((st_clsH == 'HH') or (st_clsH == 'LH'))) and i_stShowBoxes):
                    _boxTop = (st_deepH if ((i_stRetMode == 'Más profundo') and (not na(st_deepH))) else st_swH)
                    _boxTopT = (st_deepHt if ((i_stRetMode == 'Más profundo') and (not na(st_deepHt))) else st_swHt)
                    if (not st_isContained(rt, _boxTop, st_pl)):
                        st_addBox(rt, pine_math.min(_boxTopT, st_pivT), _boxTop, st_pl, ST_BEAR_BRD, ST_BEAR_BG)
                        st_pBoxTop = _boxTop
                        st_pBoxBot = st_pl
                        st_pBox = rt.array_last(st_boxes)
                        st_deepH = None
                        st_deepHt = None
                st_swL = st_pl
                st_swLt = st_pivT
                st_swLbi = st_pivBI
    if barstate.isconfirmed:
        st__j = _sub(rt.array_size(st_boxes), 1)
        while _cmp(st__j, 0, '>='):
            st__bx = rt.array_get(st_boxes, st__j)
            st__top = rt.array_get(st_tops, st__j)
            st__bot = rt.array_get(st_bots, st__j)
            rt.box_set_right(st__bx, time)
            if (_cmp(high, st__top, '>') or _cmp(low, st__bot, '<')):
                rt.array_remove(st_boxes, st__j)
                rt.array_remove(st_tops, st__j)
                rt.array_remove(st_bots, st__j)
            st__j -= 1
    pv_ph = ta.pivothigh(high, i_pvLookback, i_pvLookback)
    rt.state['pv_ph'] = pv_ph
    pv_pl = ta.pivotlow(low, i_pvLookback, i_pvLookback)
    rt.state['pv_pl'] = pv_pl
    pv_pivBI = rt.series_get(bar_index, i_pvLookback)
    rt.state['pv_pivBI'] = pv_pivBI
    pv_pivT = rt.series_get(time, i_pvLookback)
    rt.state['pv_pivT'] = pv_pivT
    if (barstate.isconfirmed and (not na(pv_ph))):
        if (not na(pv_lastL)):
            _inverted = _cmp(pv_ph, pv_lastL, '<')
            _beatsRecord = (na(pv_highestH) or _cmp(pv_ph, pv_highestH, '>'))
            if i_pvShowLinks:
                _col = (PV_COL_LINK_INV_H if _inverted else (PV_COL_LINK if _beatsRecord else PV_COL_LINK_GRAY))
                pv_drawLink(rt, pv_lastLB, pv_lastL, pv_pivBI, pv_ph, _col)
            if ((i_pvShowBoxes and (not _inverted)) and _beatsRecord):
                pv_addBox(rt, pine_math.min(pv_lastLT, pv_pivT), pv_ph, pv_lastL, PV_PB_BRD, PV_PB_BG)
        if (na(pv_highestH) or _cmp(pv_ph, pv_highestH, '>')):
            pv_highestH = pv_ph
        if (na(pv_lastL) or _cmp(pv_ph, pv_lastL, '>')):
            pv_deepestL = None
        if ((not na(pv_anchorL)) and (pv_anchorLB != pv_lastLB)):
            if i_pvShowLinks:
                pv_drawLink(rt, pv_anchorLB, pv_anchorL, pv_pivBI, pv_ph, PV_COL_LINK_WHITE)
            if (i_pvShowBoxes and _cmp(pv_ph, pv_anchorL, '>')):
                pv_addBox(rt, pine_math.min(pv_anchorLT, pv_pivT), pv_ph, pv_anchorL, PV_PB_BLUE_BRD, PV_PB_BLUE_BG)
        pv_lastH = pv_ph
        pv_lastHB = pv_pivBI
        pv_lastHT = pv_pivT
        if (na(pv_lastL) or _cmp(pv_ph, pv_lastL, '>')):
            pv_anchorH = pv_ph
            pv_anchorHB = pv_pivBI
            pv_anchorHT = pv_pivT
            pv_anchorL = pv_lastL
            pv_anchorLB = pv_lastLB
            pv_anchorLT = pv_lastLT
    if (barstate.isconfirmed and (not na(pv_pl))):
        if (not na(pv_lastH)):
            _inverted = _cmp(pv_pl, pv_lastH, '>')
            _beatsRecord = (na(pv_deepestL) or _cmp(pv_pl, pv_deepestL, '<'))
            if i_pvShowLinks:
                _col = (PV_COL_LINK_INV_L if _inverted else (PV_COL_LINK if _beatsRecord else PV_COL_LINK_GRAY))
                pv_drawLink(rt, pv_lastHB, pv_lastH, pv_pivBI, pv_pl, _col)
            if ((i_pvShowBoxes and (not _inverted)) and _beatsRecord):
                pv_addBox(rt, pine_math.min(pv_lastHT, pv_pivT), pv_lastH, pv_pl, PV_PB_BRD, PV_PB_BG)
        if (na(pv_deepestL) or _cmp(pv_pl, pv_deepestL, '<')):
            pv_deepestL = pv_pl
        if (na(pv_lastH) or _cmp(pv_lastH, pv_pl, '>')):
            pv_highestH = None
        if ((not na(pv_anchorH)) and (pv_anchorHB != pv_lastHB)):
            if i_pvShowLinks:
                pv_drawLink(rt, pv_anchorHB, pv_anchorH, pv_pivBI, pv_pl, PV_COL_LINK_WHITE)
            if (i_pvShowBoxes and _cmp(pv_anchorH, pv_pl, '>')):
                pv_addBox(rt, pine_math.min(pv_anchorHT, pv_pivT), pv_anchorH, pv_pl, PV_PB_BLUE_BRD, PV_PB_BLUE_BG)
        pv_lastL = pv_pl
        pv_lastLB = pv_pivBI
        pv_lastLT = pv_pivT
        if (na(pv_lastH) or _cmp(pv_lastH, pv_pl, '>')):
            pv_anchorL = pv_pl
            pv_anchorLB = pv_pivBI
            pv_anchorLT = pv_pivT
            pv_anchorH = pv_lastH
            pv_anchorHB = pv_lastHB
            pv_anchorHT = pv_lastHT
    _atr = rt.ta_atr(14)
    rt.state['_atr'] = _atr
    _off = _mul(nz(_atr), 0.1)
    rt.state['_off'] = _off
    if (barstate.isconfirmed and (not na(pv_ph))):
        pv_idH += 1
        rt.label_new(rt.series_get(bar_index, i_pvLookback), _add(pv_ph, _off), _add('H', str_tostring(pv_idH)), style=label_mod.style_label_down, textcolor=PV_COL_RAW, color=color.new(color.black, 100), size=rt.size.normal)
    if (barstate.isconfirmed and (not na(pv_pl))):
        pv_idL += 1
        rt.label_new(rt.series_get(bar_index, i_pvLookback), _sub(pv_pl, _off), _add('L', str_tostring(pv_idL)), style=label_mod.style_label_up, textcolor=PV_COL_RAW, color=color.new(color.black, 100), size=rt.size.normal)
    if (barstate.isconfirmed and i_pvShowAB):
        if (not na(pv_ph)):
            pv_addAB(rt, pv_ph, False)
        if (not na(pv_pl)):
            pv_addAB(rt, pv_pl, True)
    if (barstate.isconfirmed and i_pvShowAB):
        _i = _sub(rt.array_size(pv_abLines), 1)
        while _cmp(_i, 0, '>='):
            _ln = rt.array_get(pv_abLines, _i)
            _lv = rt.array_get(pv_abLevels, _i)
            _sp = rt.array_get(pv_abSupp, _i)
            rt.line_set_x2(_ln, time)
            _broken = (_cmp(low, _lv, '<') if _sp else _cmp(high, _lv, '>'))
            if _broken:
                rt.line_set_color(_ln, PV_AB_BROKEN)
                rt.array_remove(pv_abLines, _i)
                rt.array_remove(pv_abLevels, _i)
                rt.array_remove(pv_abSupp, _i)
            _i -= 1
    if barstate.isconfirmed:
        pv__j = _sub(rt.array_size(pv_pbBoxes), 1)
        while _cmp(pv__j, 0, '>='):
            pv__bx = rt.array_get(pv_pbBoxes, pv__j)
            pv__top = rt.array_get(pv_pbTops, pv__j)
            pv__bot = rt.array_get(pv_pbBots, pv__j)
            rt.box_set_right(pv__bx, time)
            if (_cmp(high, pv__top, '>') or _cmp(low, pv__bot, '<')):
                rt.array_remove(pv_pbBoxes, pv__j)
                rt.array_remove(pv_pbTops, pv__j)
                rt.array_remove(pv_pbBots, pv__j)
            pv__j -= 1
    rt.plotshape((not na(pv_ph)), title='PH', location=rt.location.abovebar, style=rt.shape.triangledown, color=PV_COL_RAW, size=rt.size.tiny, offset=_neg(i_pvLookback))
    rt.plotshape((not na(pv_pl)), title='PL', location=rt.location.belowbar, style=rt.shape.triangleup, color=PV_COL_RAW, size=rt.size.tiny, offset=_neg(i_pvLookback))
    if ((i_bxEnabled and (bx_phase != PHASE_NONE)) and (not na(bx_boxDraw))):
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
    if ((i_bbEnabled and (bb_phase != PHASE_NONE)) and (not na(bb_boxDraw))):
        bbLiveTop = (pine_math.max(bb_top, high) if ((bb_phase == PHASE_BUILDING) and (bb_dir == DIR_UP)) else bb_top)
        bbLiveBottom = (pine_math.min(bb_bottom, low) if ((bb_phase == PHASE_BUILDING) and (bb_dir == DIR_DOWN)) else bb_bottom)
        rt.box_set_right(bb_boxDraw, time)
        rt.box_set_top(bb_boxDraw, bbLiveTop)
        rt.box_set_bottom(bb_boxDraw, bbLiveBottom)
        if (not na(bb_confirmVL)):
            rt.line_set_y1(bb_confirmVL, bbLiveBottom)
            rt.line_set_y2(bb_confirmVL, bbLiveTop)
    ma500 = ta.sma(close, 500)
    rt.state['ma500'] = ma500
    rt.plot(ma500, 'MA500', color=color.new('#ffffff', 0), linewidth=4)

    rt.state['BX_50_STYLE'] = BX_50_STYLE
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
    rt.state['bb_phase'] = bb_phase
    rt.state['bb_dir'] = bb_dir
    rt.state['bb_top'] = bb_top
    rt.state['bb_bottom'] = bb_bottom
    rt.state['bb_anchor'] = bb_anchor
    rt.state['bb_extreme'] = bb_extreme
    rt.state['bb_extremeIdx'] = bb_extremeIdx
    rt.state['bb_confirmLvl'] = bb_confirmLvl
    rt.state['bb_retrace'] = bb_retrace
    rt.state['bb_retraceIdx'] = bb_retraceIdx
    rt.state['bb_startIdx'] = bb_startIdx
    rt.state['bb_barsSince'] = bb_barsSince
    rt.state['bb_locked'] = bb_locked
    rt.state['bb_boxDraw'] = bb_boxDraw
    rt.state['bb_confirmVL'] = bb_confirmVL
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
    rt.state['st_ids'] = st_ids
    rt.state['st_clsH'] = st_clsH
    rt.state['st_clsL'] = st_clsL
    rt.state['st_deepL'] = st_deepL
    rt.state['st_deepLt'] = st_deepLt
    rt.state['st_deepH'] = st_deepH
    rt.state['st_deepHt'] = st_deepHt
    rt.state['st_boxes'] = st_boxes
    rt.state['st_tops'] = st_tops
    rt.state['st_bots'] = st_bots
    rt.state['st_pBoxTop'] = st_pBoxTop
    rt.state['st_pBoxBot'] = st_pBoxBot
    rt.state['st_pBox'] = st_pBox
    rt.state['pv_abLines'] = pv_abLines
    rt.state['pv_abLevels'] = pv_abLevels
    rt.state['pv_abSupp'] = pv_abSupp
    rt.state['pv_idH'] = pv_idH
    rt.state['pv_idL'] = pv_idL
    rt.state['pv_lastH'] = pv_lastH
    rt.state['pv_lastHB'] = pv_lastHB
    rt.state['pv_lastHT'] = pv_lastHT
    rt.state['pv_lastL'] = pv_lastL
    rt.state['pv_lastLB'] = pv_lastLB
    rt.state['pv_lastLT'] = pv_lastLT
    rt.state['pv_anchorH'] = pv_anchorH
    rt.state['pv_anchorHB'] = pv_anchorHB
    rt.state['pv_anchorHT'] = pv_anchorHT
    rt.state['pv_anchorL'] = pv_anchorL
    rt.state['pv_anchorLB'] = pv_anchorLB
    rt.state['pv_anchorLT'] = pv_anchorLT
    rt.state['pv_deepestL'] = pv_deepestL
    rt.state['pv_highestH'] = pv_highestH
    rt.state['pv_pbBoxes'] = pv_pbBoxes
    rt.state['pv_pbTops'] = pv_pbTops
    rt.state['pv_pbBots'] = pv_pbBots

PINE_SETTINGS = {'indicator': 'Arpa Box Indicator v5', 'inputs': [{'key': '▸ Box Engine::Activar', 'var': 'i_bxEnabled', 'group': '▸ Box Engine', 'title': 'Activar', 'type': 'bool', 'value': True, 'default': True, 'tooltip': ''}, {'key': '▸ Box Engine::Swing Lookback', 'var': 'i_bxLookback', 'group': '▸ Box Engine', 'title': 'Swing Lookback', 'type': 'int', 'value': 1, 'default': 1, 'min': 1, 'max': 100, 'tooltip': 'Velas a cada lado para detectar swing high/low. 1 = más sensible'}, {'key': '▸ Box Engine::Confirm Ratio', 'var': 'i_bxConfirmRatio', 'group': '▸ Box Engine', 'title': 'Confirm Ratio', 'type': 'float', 'value': 0.5, 'default': 0.5, 'min': 0, 'max': 1, 'step': 0.05, 'tooltip': 'Proporción del rango que debe retroceder el precio para confirmar (0.50 = 50%)'}, {'key': '▸ Colores::Building', 'var': 'BX_BUILD_COLOR', 'group': '▸ Colores', 'title': 'Building', 'type': 'color', 'value': '#8000803F', 'default': '#8000803F', 'tooltip': 'Caja en construcción: se detectó un swing anchor y el extremo aún puede expandirse con cada nueva vela'}, {'key': '▸ Colores::Confirmed', 'var': 'BX_CONFIRM_COLOR', 'group': '▸ Colores', 'title': 'Confirmed', 'type': 'color', 'value': '#0000FF4C', 'default': '#0000FF4C', 'tooltip': 'Caja confirmada: el precio retrocedió al menos el Confirm Ratio del rango. Zona de consolidación válida, esperando ruptura'}, {'key': '▸ Colores::Broken', 'var': 'BX_BROKEN_COLOR', 'group': '▸ Colores', 'title': 'Broken', 'type': 'color', 'value': '#80808033', 'default': '#80808033', 'tooltip': 'Caja rota: una mecha superó el top (break up) o perforó el bottom (break down). La caja se congela'}, {'key': '▸ Colores::Línea Confirm Ratio', 'var': 'BX_50_COLOR', 'group': '▸ Colores', 'title': 'Línea Confirm Ratio', 'type': 'color', 'value': '#FFFF00B2', 'default': '#FFFF00B2', 'tooltip': 'Línea punteada en el nivel de confirmación de la caja. Coincide con el Confirm Ratio configurado'}, {'key': '▸ Colores::Línea Confirm (vertical)', 'var': 'BX_VCONFIRM_COLOR', 'group': '▸ Colores', 'title': 'Línea Confirm (vertical)', 'type': 'color', 'value': '#FFFFFFFF', 'default': '#FFFFFFFF', 'tooltip': 'Línea vertical que marca la vela exacta donde la caja pasa de BUILDING a CONFIRMED'}, {'key': '▸ Bubble Engine::Activar', 'var': 'i_bbEnabled', 'group': '▸ Bubble Engine', 'title': 'Activar', 'type': 'bool', 'value': True, 'default': True, 'tooltip': ''}, {'key': '▸ Bubble Engine::Swing Lookback', 'var': 'i_bbLookback', 'group': '▸ Bubble Engine', 'title': 'Swing Lookback', 'type': 'int', 'value': 1, 'default': 1, 'min': 1, 'max': 100, 'tooltip': 'Velas a cada lado para detectar swing high/low. 1 = más sensible'}, {'key': '▸ Colores::Building', 'var': 'BB_BUILD_COLOR', 'group': '▸ Colores', 'title': 'Building', 'type': 'color', 'value': '#8000803F', 'default': '#8000803F', 'tooltip': 'Burbuja en construcción: se detectó un swing anchor y el extremo aún puede expandirse'}, {'key': '▸ Colores::Confirmed', 'var': 'BB_CONFIRM_COLOR', 'group': '▸ Colores', 'title': 'Confirmed', 'type': 'color', 'value': '#0000FF4C', 'default': '#0000FF4C', 'tooltip': 'Burbuja confirmada: el lock se activó. Con ratio=0, confirma inmediatamente'}, {'key': '▸ Colores::Broken', 'var': 'BB_BROKEN_COLOR', 'group': '▸ Colores', 'title': 'Broken', 'type': 'color', 'value': '#80808033', 'default': '#80808033', 'tooltip': 'Burbuja rota: una mecha superó el top o perforó el bottom. Se congela'}, {'key': '▸ Colores::Línea Confirm (vertical)', 'var': 'BB_VCONFIRM_COLOR', 'group': '▸ Colores', 'title': 'Línea Confirm (vertical)', 'type': 'color', 'value': '#FFFFFFFF', 'default': '#FFFFFFFF', 'tooltip': 'Línea vertical que marca la vela exacta donde la burbuja se confirma (lock activado)'}, {'key': '▸ General::Swing Lookback', 'var': 'i_stLookback', 'group': '▸ General', 'title': 'Swing Lookback', 'type': 'int', 'value': 1, 'default': 1, 'min': 1, 'max': 50, 'tooltip': 'Velas a cada lado para confirmar pivot'}, {'key': '▸ Links::Mostrar Links', 'var': 'i_stShowLK', 'group': '▸ Links', 'title': 'Mostrar Links', 'type': 'bool', 'value': True, 'default': True}, {'key': '▸ Links::Grosor', 'var': 'i_stLkWidth', 'group': '▸ Links', 'title': 'Grosor', 'type': 'int', 'value': 2, 'default': 2, 'min': 1, 'max': 5}, {'key': '▸ Links::HH — Breakout alcista', 'var': 'ST_COL_HH', 'group': '▸ Links', 'title': 'HH — Breakout alcista', 'type': 'color', 'value': '#00FF00CC', 'default': '#00FF00CC'}, {'key': '▸ Links::HL — Retrace alcista', 'var': 'ST_COL_HL', 'group': '▸ Links', 'title': 'HL — Retrace alcista', 'type': 'color', 'value': '#008080CC', 'default': '#008080CC'}, {'key': '▸ Links::LH — Retrace bajista', 'var': 'ST_COL_LH', 'group': '▸ Links', 'title': 'LH — Retrace bajista', 'type': 'color', 'value': '#FFA500CC', 'default': '#FFA500CC'}, {'key': '▸ Links::LL — Breakout bajista', 'var': 'ST_COL_LL', 'group': '▸ Links', 'title': 'LL — Breakout bajista', 'type': 'color', 'value': '#FF0000CC', 'default': '#FF0000CC'}, {'key': '▸ Links::Inicial (sin ref)', 'var': 'ST_COL_INIT', 'group': '▸ Links', 'title': 'Inicial (sin ref)', 'type': 'color', 'value': '#80808099', 'default': '#80808099'}, {'key': '▸ Labels::Mostrar Labels', 'var': 'i_stShowLabels', 'group': '▸ Labels', 'title': 'Mostrar Labels', 'type': 'bool', 'value': True, 'default': True}, {'key': '▸ Boxes::Mostrar Boxes', 'var': 'i_stShowBoxes', 'group': '▸ Boxes', 'title': 'Mostrar Boxes', 'type': 'bool', 'value': True, 'default': True}, {'key': '▸ Boxes::Grosor borde', 'var': 'i_stBxWidth', 'group': '▸ Boxes', 'title': 'Grosor borde', 'type': 'int', 'value': 1, 'default': 1, 'min': 1, 'max': 5}, {'key': '▸ Boxes::Retrace para caja', 'var': 'i_stRetMode', 'group': '▸ Boxes', 'title': 'Retrace para caja', 'type': 'string', 'value': 'Último', 'default': 'Último', 'options': ['Último', 'Más profundo'], 'tooltip': "'Último' usa el último LL/HH. 'Más profundo' usa el LL/HH más extremo del tramo."}, {'key': '▸ Boxes::Bull (LL→HH) Borde', 'var': 'ST_BULL_BRD', 'group': '▸ Boxes', 'title': 'Bull (LL→HH) Borde', 'type': 'color', 'value': '#00FF00B2', 'default': '#00FF00B2'}, {'key': '▸ Boxes::Bull (LL→HH) Fondo', 'var': 'ST_BULL_BG', 'group': '▸ Boxes', 'title': 'Bull (LL→HH) Fondo', 'type': 'color', 'value': '#00FF001E', 'default': '#00FF001E'}, {'key': '▸ Boxes::Bear (HH→LL) Borde', 'var': 'ST_BEAR_BRD', 'group': '▸ Boxes', 'title': 'Bear (HH→LL) Borde', 'type': 'color', 'value': '#FF0000B2', 'default': '#FF0000B2'}, {'key': '▸ Boxes::Bear (HH→LL) Fondo', 'var': 'ST_BEAR_BG', 'group': '▸ Boxes', 'title': 'Bear (HH→LL) Fondo', 'type': 'color', 'value': '#FF00001E', 'default': '#FF00001E'}, {'key': '▸ General::Swing Lookback', 'var': 'i_pvLookback', 'group': '▸ General', 'title': 'Swing Lookback', 'type': 'int', 'value': 1, 'default': 1, 'min': 1, 'tooltip': 'Velas a cada lado para confirmar pivot'}, {'key': '▸ General::Raw Pivots', 'var': 'PV_COL_RAW', 'group': '▸ General', 'title': 'Raw Pivots', 'type': 'color', 'value': '#FFFF00CC', 'default': '#FFFF00CC'}, {'key': '▸ AB Lines::Mostrar AB Lines', 'var': 'i_pvShowAB', 'group': '▸ AB Lines', 'title': 'Mostrar AB Lines', 'type': 'bool', 'value': True, 'default': True, 'tooltip': 'Líneas horizontales desde cada pivot hasta que el precio las rompe'}, {'key': '▸ AB Lines::Grosor', 'var': 'i_pvAbWidth', 'group': '▸ AB Lines', 'title': 'Grosor', 'type': 'int', 'value': 1, 'default': 1, 'min': 1, 'max': 5}, {'key': '▸ AB Lines::Activa', 'var': 'PV_AB_ACTIVE', 'group': '▸ AB Lines', 'title': 'Activa', 'type': 'color', 'value': '#FFA60066', 'default': '#FFA60066'}, {'key': '▸ AB Lines::Rota', 'var': 'PV_AB_BROKEN', 'group': '▸ AB Lines', 'title': 'Rota', 'type': 'color', 'value': '#80808066', 'default': '#80808066'}, {'key': '▸ Links H↔L::Mostrar Links', 'var': 'i_pvShowLinks', 'group': '▸ Links H↔L', 'title': 'Mostrar Links', 'type': 'bool', 'value': True, 'default': True, 'tooltip': 'Líneas diagonales entre pivots opuestos'}, {'key': '▸ Links H↔L::Grosor', 'var': 'i_pvLkWidth', 'group': '▸ Links H↔L', 'title': 'Grosor', 'type': 'int', 'value': 2, 'default': 2, 'min': 1, 'max': 5}, {'key': '▸ Links H↔L::Normal (naranja)', 'var': 'PV_COL_LINK', 'group': '▸ Links H↔L', 'title': 'Normal (naranja)', 'type': 'color', 'value': '#FFA600CC', 'default': '#FFA600CC'}, {'key': '▸ Links H↔L::Invertido H<L (verde)', 'var': 'PV_COL_LINK_INV_H', 'group': '▸ Links H↔L', 'title': 'Invertido H<L (verde)', 'type': 'color', 'value': '#00FF00CC', 'default': '#00FF00CC'}, {'key': '▸ Links H↔L::Invertido L>H (rojo)', 'var': 'PV_COL_LINK_INV_L', 'group': '▸ Links H↔L', 'title': 'Invertido L>H (rojo)', 'type': 'color', 'value': '#FF0000CC', 'default': '#FF0000CC'}, {'key': '▸ Links H↔L::Anchor (azul)', 'var': 'PV_COL_LINK_WHITE', 'group': '▸ Links H↔L', 'title': 'Anchor (azul)', 'type': 'color', 'value': '#0000FFCC', 'default': '#0000FFCC'}, {'key': '▸ Links H↔L::Sin récord (gris)', 'var': 'PV_COL_LINK_GRAY', 'group': '▸ Links H↔L', 'title': 'Sin récord (gris)', 'type': 'color', 'value': '#808080CC', 'default': '#808080CC'}, {'key': '▸ Boxes::Mostrar Boxes', 'var': 'i_pvShowBoxes', 'group': '▸ Boxes', 'title': 'Mostrar Boxes', 'type': 'bool', 'value': True, 'default': True, 'tooltip': 'Cajas entre pivots H↔L'}, {'key': '▸ Boxes::Grosor borde', 'var': 'i_pvBxWidth', 'group': '▸ Boxes', 'title': 'Grosor borde', 'type': 'int', 'value': 1, 'default': 1, 'min': 1, 'max': 5}, {'key': '▸ Boxes::Normal Borde', 'var': 'PV_PB_BRD', 'group': '▸ Boxes', 'title': 'Normal Borde', 'type': 'color', 'value': '#FFFF00B2', 'default': '#FFFF00B2'}, {'key': '▸ Boxes::Normal Fondo', 'var': 'PV_PB_BG', 'group': '▸ Boxes', 'title': 'Normal Fondo', 'type': 'color', 'value': '#FFFF0019', 'default': '#FFFF0019'}, {'key': '▸ Boxes::Anchor Borde', 'var': 'PV_PB_BLUE_BRD', 'group': '▸ Boxes', 'title': 'Anchor Borde', 'type': 'color', 'value': '#0000FFB2', 'default': '#0000FFB2'}, {'key': '▸ Boxes::Anchor Fondo', 'var': 'PV_PB_BLUE_BG', 'group': '▸ Boxes', 'title': 'Anchor Fondo', 'type': 'color', 'value': '#0000FF19', 'default': '#0000FF19'}], 'styles': [{'key': 'BX_50_STYLE', 'name': 'Box 50 Style', 'type': 'string', 'value': 'dashed', 'default': 'dashed'}]}

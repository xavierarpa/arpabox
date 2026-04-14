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


def f_clsHigh(rt: PineRuntime, _ph: float | None, _ref: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    return ('High' if na(_ref) else ('HH' if _cmp(_ph, _ref, '>') else 'LH'))


def f_clsLow(rt: PineRuntime, _pl: float | None, _ref: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    return ('Low' if na(_ref) else ('HL' if _cmp(_pl, _ref, '>') else 'LL'))


def f_colForCls(rt: PineRuntime, _cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    COL_HH = rt.state.get('COL_HH')
    COL_HL = rt.state.get('COL_HL')
    COL_INIT = rt.state.get('COL_INIT')
    COL_LH = rt.state.get('COL_LH')
    COL_LL = rt.state.get('COL_LL')
    _sw_val = _cls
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


def f_idxCls(rt: PineRuntime, _cls: str | None):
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


def f_incCls(rt: PineRuntime, _cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    ids = rt.state.get('ids')
    _i = f_idxCls(rt, _cls)
    _v = _add(rt.array_get(ids, _i), 1)
    rt.array_set(ids, _i, _v)
    return _v


def f_decCls(rt: PineRuntime, _cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    ids = rt.state.get('ids')
    _i = f_idxCls(rt, _cls)
    return rt.array_set(ids, _i, _sub(rt.array_get(ids, _i), 1))


def f_drawLink(rt: PineRuntime, _fromT: int | None, _fromV: float | None, _toT: int | None, _toV: float | None, _cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    i_showLK = rt.state.get('i_showLK')
    _ln = None
    if (i_showLK and (not na(_fromT))):
        _ln = rt.line_new(_fromT, _fromV, _toT, _toV, color=f_colForCls(rt, _cls), width=2, xloc=rt.xloc.bar_time)
    return _ln


def f_labelH(rt: PineRuntime, _bi: int | None, _price: float | None, _cls: str | None, _id: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    i_showLabels = rt.state.get('i_showLabels')
    _lbl = None
    if i_showLabels:
        _txt = (_add(_add(_cls, '\\n'), str_tostring(_id)) if _cmp(_id, 0, '>') else _cls)
        _lbl = rt.label_new(_bi, _price, _txt, color=color.new(f_colForCls(rt, _cls), 60), textcolor=color.white, size=rt.size.small, style=label_mod.style_label_down)
    return _lbl


def f_labelL(rt: PineRuntime, _bi: int | None, _price: float | None, _cls: str | None, _id: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    i_showLabels = rt.state.get('i_showLabels')
    _lbl = None
    if i_showLabels:
        _txt = (_add(_add(_cls, '\\n'), str_tostring(_id)) if _cmp(_id, 0, '>') else _cls)
        _lbl = rt.label_new(_bi, _price, _txt, color=color.new(f_colForCls(rt, _cls), 60), textcolor=color.white, size=rt.size.small, style=label_mod.style_label_up)
    return _lbl


def f_addBox(rt: PineRuntime, _leftT: int | None, _top: float | None, _bot: float | None, _brd: str | None, _bg: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    sb_bots = rt.state.get('sb_bots')
    sb_boxes = rt.state.get('sb_boxes')
    sb_tops = rt.state.get('sb_tops')
    _bx = rt.box_new(_leftT, _top, time, _bot, border_color=_brd, bgcolor=_bg, border_width=1, border_style=line_mod.style_solid, xloc=rt.xloc.bar_time)
    _k = _sub(rt.array_size(sb_boxes), 1)
    while _cmp(_k, 0, '>='):
        if (_cmp(rt.array_get(sb_tops, _k), _top, '<=') and _cmp(rt.array_get(sb_bots, _k), _bot, '>=')):
            rt.box_delete(rt.array_get(sb_boxes, _k))
            rt.array_remove(sb_boxes, _k)
            rt.array_remove(sb_tops, _k)
            rt.array_remove(sb_bots, _k)
        _k -= 1
    rt.array_push(sb_boxes, _bx)
    rt.array_push(sb_tops, _top)
    return rt.array_push(sb_bots, _bot)


def f_isContained(rt: PineRuntime, _top: float | None, _bot: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    sb_bots = rt.state.get('sb_bots')
    sb_tops = rt.state.get('sb_tops')
    _hit = False
    if _cmp(rt.array_size(sb_tops), 0, '>'):
        for _k in range(int(0), int(_sub(rt.array_size(sb_tops), 1)) + 1):
            if (_cmp(rt.array_get(sb_tops, _k), _top, '>=') and _cmp(rt.array_get(sb_bots, _k), _bot, '<=')):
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

    rt.plot(None, display=display.none)
    GRP = '▸ Structure Engine'
    rt.state['GRP'] = GRP
    i_lookback = rt.input_int(1, 'Swing Lookback', group=GRP, minval=1, maxval=50, tooltip='Bars on each side to confirm pivot')
    rt.state['i_lookback'] = i_lookback
    i_showLK = rt.input_bool(False, 'Show Links', group=GRP)
    rt.state['i_showLK'] = i_showLK
    COL_HH = rt.input_color(color.new(color.green, 20), 'HH — Bullish breakout', group=GRP)
    rt.state['COL_HH'] = COL_HH
    COL_HL = rt.input_color(color.new(color.teal, 20), 'HL — Bullish retrace', group=GRP)
    rt.state['COL_HL'] = COL_HL
    COL_LH = rt.input_color(color.new(color.orange, 20), 'LH — Bearish retrace', group=GRP)
    rt.state['COL_LH'] = COL_LH
    COL_LL = rt.input_color(color.new(color.red, 20), 'LL — Bearish breakout', group=GRP)
    rt.state['COL_LL'] = COL_LL
    COL_INIT = rt.input_color(color.new(color.gray, 40), 'Initial (no ref)', group=GRP)
    rt.state['COL_INIT'] = COL_INIT
    i_showLabels = rt.input_bool(False, 'Show Labels', group=GRP)
    rt.state['i_showLabels'] = i_showLabels
    i_showBoxes = rt.input_bool(False, 'Show Boxes', group=GRP)
    rt.state['i_showBoxes'] = i_showBoxes
    i_bxRetrace = rt.input_string('Latest', 'Box retrace mode', group=GRP, options=['Latest', 'Deepest'], tooltip="'Latest' uses the last LL/HH. 'Deepest' uses the most extreme LL/HH of the leg.")
    rt.state['i_bxRetrace'] = i_bxRetrace
    COL_BULL_BRD = rt.input_color(color.new(color.green, 30), 'Bull (LL→HH) Border', group=GRP)
    rt.state['COL_BULL_BRD'] = COL_BULL_BRD
    COL_BULL_BG = rt.input_color(color.new(color.green, 88), 'Bull (LL→HH) Fill', group=GRP)
    rt.state['COL_BULL_BG'] = COL_BULL_BG
    COL_BEAR_BRD = rt.input_color(color.new(color.red, 30), 'Bear (HH→LL) Border', group=GRP)
    rt.state['COL_BEAR_BRD'] = COL_BEAR_BRD
    COL_BEAR_BG = rt.input_color(color.new(color.red, 88), 'Bear (HH→LL) Fill', group=GRP)
    rt.state['COL_BEAR_BG'] = COL_BEAR_BG
    ph = ta.pivothigh(high, i_lookback, i_lookback)
    rt.state['ph'] = ph
    pl = ta.pivotlow(low, i_lookback, i_lookback)
    rt.state['pl'] = pl
    _pivBI = rt.series_get(bar_index, i_lookback)
    rt.state['_pivBI'] = _pivBI
    _pivT = rt.series_get(time, i_lookback)
    rt.state['_pivT'] = _pivT
    if (barstate.isconfirmed and (not na(ph))):
        if (st_dir == 0):
            st_swH = ph
            st_swHt = _pivT
            st_swHbi = _pivBI
            st_dir = 1
            rt.label_delete(st_pLbl)
            rt.line_delete(st_pLK)
            st_pLbl = f_labelH(rt, _pivBI, ph, 'High', 0)
            st_pCls = None
            st_clsH = None
            st_pLK = None
            st_pBoxTop = None
            st_pBoxBot = None
            st_pBox = None
        elif (st_dir == _neg(1)):
            _cls = f_clsHigh(rt, ph, st_swH)
            _id = f_incCls(rt, _cls)
            st_pLbl = f_labelH(rt, _pivBI, ph, _cls, _id)
            st_pLK = f_drawLink(rt, st_swLt, st_swL, _pivT, ph, _cls)
            st_pCls = _cls
            st_clsH = _cls
            st_pBoxTop = None
            st_pBoxBot = None
            st_pBox = None
            if (na(st_deepH) or _cmp(ph, st_deepH, '>')):
                st_deepH = ph
                st_deepHt = _pivT
            if (((_cls == 'HH') and ((st_clsL == 'LL') or (st_clsL == 'HL'))) and i_showBoxes):
                _boxBot = (st_deepL if ((i_bxRetrace == 'Deepest') and (not na(st_deepL))) else st_swL)
                _boxBotT = (st_deepLt if ((i_bxRetrace == 'Deepest') and (not na(st_deepLt))) else st_swLt)
                if (not f_isContained(rt, ph, _boxBot)):
                    f_addBox(rt, pine_math.min(_boxBotT, _pivT), ph, _boxBot, COL_BULL_BRD, COL_BULL_BG)
                    st_pBoxTop = ph
                    st_pBoxBot = _boxBot
                    st_pBox = rt.array_last(sb_boxes)
                    st_deepL = None
                    st_deepLt = None
            st_swHprev = st_swH
            st_swH = ph
            st_swHt = _pivT
            st_swHbi = _pivBI
            st_dir = 1
        else:
            if _cmp(ph, st_swH, '>='):
                if (not na(st_pCls)):
                    f_decCls(rt, st_pCls)
                _cls = f_clsHigh(rt, ph, st_swHprev)
                _id = f_incCls(rt, _cls)
                if ((st_pCls == 'HH') and (not na(st_pBoxTop))):
                    if (not na(st_pBox)):
                        rt.box_delete(st_pBox)
                    if _cmp(rt.array_size(sb_tops), 0, '>'):
                        for _k in range(int(0), int(_sub(rt.array_size(sb_tops), 1)) + 1):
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
                st_pLbl = f_labelH(rt, _pivBI, ph, _cls, _id)
                st_pLK = f_drawLink(rt, st_swLt, st_swL, _pivT, ph, _cls)
                st_pCls = _cls
                st_clsH = _cls
                if (na(st_deepH) or _cmp(ph, st_deepH, '>')):
                    st_deepH = ph
                    st_deepHt = _pivT
                if (((_cls == 'HH') and ((st_clsL == 'LL') or (st_clsL == 'HL'))) and i_showBoxes):
                    _boxBot = (st_deepL if ((i_bxRetrace == 'Deepest') and (not na(st_deepL))) else st_swL)
                    _boxBotT = (st_deepLt if ((i_bxRetrace == 'Deepest') and (not na(st_deepLt))) else st_swLt)
                    if (not f_isContained(rt, ph, _boxBot)):
                        f_addBox(rt, pine_math.min(_boxBotT, _pivT), ph, _boxBot, COL_BULL_BRD, COL_BULL_BG)
                        st_pBoxTop = ph
                        st_pBoxBot = _boxBot
                        st_pBox = rt.array_last(sb_boxes)
                        st_deepL = None
                        st_deepLt = None
                st_swH = ph
                st_swHt = _pivT
                st_swHbi = _pivBI
    if (barstate.isconfirmed and (not na(pl))):
        if (st_dir == 0):
            st_swL = pl
            st_swLt = _pivT
            st_swLbi = _pivBI
            st_dir = _neg(1)
            rt.label_delete(st_pLbl)
            rt.line_delete(st_pLK)
            st_pLbl = f_labelL(rt, _pivBI, pl, 'Low', 0)
            st_pCls = None
            st_clsL = None
            st_pLK = None
            st_pBoxTop = None
            st_pBoxBot = None
            st_pBox = None
        elif (st_dir == 1):
            _cls = f_clsLow(rt, pl, st_swL)
            _id = f_incCls(rt, _cls)
            st_pLbl = f_labelL(rt, _pivBI, pl, _cls, _id)
            st_pLK = f_drawLink(rt, st_swHt, st_swH, _pivT, pl, _cls)
            st_pCls = _cls
            st_clsL = _cls
            st_pBoxTop = None
            st_pBoxBot = None
            st_pBox = None
            if (na(st_deepL) or _cmp(pl, st_deepL, '<')):
                st_deepL = pl
                st_deepLt = _pivT
            if (((_cls == 'LL') and ((st_clsH == 'HH') or (st_clsH == 'LH'))) and i_showBoxes):
                _boxTop = (st_deepH if ((i_bxRetrace == 'Deepest') and (not na(st_deepH))) else st_swH)
                _boxTopT = (st_deepHt if ((i_bxRetrace == 'Deepest') and (not na(st_deepHt))) else st_swHt)
                if (not f_isContained(rt, _boxTop, pl)):
                    f_addBox(rt, pine_math.min(_boxTopT, _pivT), _boxTop, pl, COL_BEAR_BRD, COL_BEAR_BG)
                    st_pBoxTop = _boxTop
                    st_pBoxBot = pl
                    st_pBox = rt.array_last(sb_boxes)
                    st_deepH = None
                    st_deepHt = None
            st_swLprev = st_swL
            st_swL = pl
            st_swLt = _pivT
            st_swLbi = _pivBI
            st_dir = _neg(1)
        else:
            if _cmp(pl, st_swL, '<='):
                if (not na(st_pCls)):
                    f_decCls(rt, st_pCls)
                _cls = f_clsLow(rt, pl, st_swLprev)
                _id = f_incCls(rt, _cls)
                if ((st_pCls == 'LL') and (not na(st_pBoxTop))):
                    if (not na(st_pBox)):
                        rt.box_delete(st_pBox)
                    if _cmp(rt.array_size(sb_tops), 0, '>'):
                        for _k in range(int(0), int(_sub(rt.array_size(sb_tops), 1)) + 1):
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
                st_pLbl = f_labelL(rt, _pivBI, pl, _cls, _id)
                st_pLK = f_drawLink(rt, st_swHt, st_swH, _pivT, pl, _cls)
                st_pCls = _cls
                st_clsL = _cls
                if (na(st_deepL) or _cmp(pl, st_deepL, '<')):
                    st_deepL = pl
                    st_deepLt = _pivT
                if (((_cls == 'LL') and ((st_clsH == 'HH') or (st_clsH == 'LH'))) and i_showBoxes):
                    _boxTop = (st_deepH if ((i_bxRetrace == 'Deepest') and (not na(st_deepH))) else st_swH)
                    _boxTopT = (st_deepHt if ((i_bxRetrace == 'Deepest') and (not na(st_deepHt))) else st_swHt)
                    if (not f_isContained(rt, _boxTop, pl)):
                        f_addBox(rt, pine_math.min(_boxTopT, _pivT), _boxTop, pl, COL_BEAR_BRD, COL_BEAR_BG)
                        st_pBoxTop = _boxTop
                        st_pBoxBot = pl
                        st_pBox = rt.array_last(sb_boxes)
                        st_deepH = None
                        st_deepHt = None
                st_swL = pl
                st_swLt = _pivT
                st_swLbi = _pivBI
    if barstate.isconfirmed:
        _j = _sub(rt.array_size(sb_boxes), 1)
        while _cmp(_j, 0, '>='):
            _bx = rt.array_get(sb_boxes, _j)
            _top = rt.array_get(sb_tops, _j)
            _bot = rt.array_get(sb_bots, _j)
            rt.box_set_right(_bx, time)
            if (_cmp(high, _top, '>') or _cmp(low, _bot, '<')):
                rt.array_remove(sb_boxes, _j)
                rt.array_remove(sb_tops, _j)
                rt.array_remove(sb_bots, _j)
            _j -= 1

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

PINE_SETTINGS = {'indicator': 'ArpaBox — Structure Engine', 'inputs': [{'key': '▸ Structure Engine::Swing Lookback', 'var': 'i_lookback', 'group': '▸ Structure Engine', 'title': 'Swing Lookback', 'type': 'int', 'value': 1, 'default': 1, 'min': 1, 'max': 50, 'tooltip': 'Bars on each side to confirm pivot'}, {'key': '▸ Structure Engine::Show Links', 'var': 'i_showLK', 'group': '▸ Structure Engine', 'title': 'Show Links', 'type': 'bool', 'value': False, 'default': False}, {'key': '▸ Structure Engine::HH — Bullish breakout', 'var': 'COL_HH', 'group': '▸ Structure Engine', 'title': 'HH — Bullish breakout', 'type': 'color', 'value': '#00FF00CC', 'default': '#00FF00CC'}, {'key': '▸ Structure Engine::HL — Bullish retrace', 'var': 'COL_HL', 'group': '▸ Structure Engine', 'title': 'HL — Bullish retrace', 'type': 'color', 'value': '#008080CC', 'default': '#008080CC'}, {'key': '▸ Structure Engine::LH — Bearish retrace', 'var': 'COL_LH', 'group': '▸ Structure Engine', 'title': 'LH — Bearish retrace', 'type': 'color', 'value': '#FFA500CC', 'default': '#FFA500CC'}, {'key': '▸ Structure Engine::LL — Bearish breakout', 'var': 'COL_LL', 'group': '▸ Structure Engine', 'title': 'LL — Bearish breakout', 'type': 'color', 'value': '#FF0000CC', 'default': '#FF0000CC'}, {'key': '▸ Structure Engine::Initial (no ref)', 'var': 'COL_INIT', 'group': '▸ Structure Engine', 'title': 'Initial (no ref)', 'type': 'color', 'value': '#80808099', 'default': '#80808099'}, {'key': '▸ Structure Engine::Show Labels', 'var': 'i_showLabels', 'group': '▸ Structure Engine', 'title': 'Show Labels', 'type': 'bool', 'value': False, 'default': False}, {'key': '▸ Structure Engine::Show Boxes', 'var': 'i_showBoxes', 'group': '▸ Structure Engine', 'title': 'Show Boxes', 'type': 'bool', 'value': False, 'default': False}, {'key': '▸ Structure Engine::Box retrace mode', 'var': 'i_bxRetrace', 'group': '▸ Structure Engine', 'title': 'Box retrace mode', 'type': 'string', 'value': 'Latest', 'default': 'Latest', 'options': ['Latest', 'Deepest'], 'tooltip': "'Latest' uses the last LL/HH. 'Deepest' uses the most extreme LL/HH of the leg."}, {'key': '▸ Structure Engine::Bull (LL→HH) Border', 'var': 'COL_BULL_BRD', 'group': '▸ Structure Engine', 'title': 'Bull (LL→HH) Border', 'type': 'color', 'value': '#00FF00B2', 'default': '#00FF00B2'}, {'key': '▸ Structure Engine::Bull (LL→HH) Fill', 'var': 'COL_BULL_BG', 'group': '▸ Structure Engine', 'title': 'Bull (LL→HH) Fill', 'type': 'color', 'value': '#00FF001E', 'default': '#00FF001E'}, {'key': '▸ Structure Engine::Bear (HH→LL) Border', 'var': 'COL_BEAR_BRD', 'group': '▸ Structure Engine', 'title': 'Bear (HH→LL) Border', 'type': 'color', 'value': '#FF0000B2', 'default': '#FF0000B2'}, {'key': '▸ Structure Engine::Bear (HH→LL) Fill', 'var': 'COL_BEAR_BG', 'group': '▸ Structure Engine', 'title': 'Bear (HH→LL) Fill', 'type': 'color', 'value': '#FF00001E', 'default': '#FF00001E'}], 'styles': []}

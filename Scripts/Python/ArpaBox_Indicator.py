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


@dataclass
class RetState:
    firstVal: float | None = None
    firstT: int | None = None
    deepVal: float | None = None
    deepT: int | None = None
    lastVal: float | None = None
    lastT: int | None = None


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


def f_clsHigh(rt: PineRuntime, _ph: float | None, _ref: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    return ('High' if na(_ref) else ('HH' if _cmp(_ph, _ref, '>') else 'LH'))


def f_clsLow(rt: PineRuntime, _pl: float | None, _ref: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    return ('Low' if na(_ref) else ('HL' if _cmp(_pl, _ref, '>') else 'LL'))


def f_isHH(rt: PineRuntime, _cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    return ((_cls == 'HH') or (_cls == 'High'))


def f_isLL(rt: PineRuntime, _cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    return ((_cls == 'LL') or (_cls == 'Low'))


def f_trackLow(rt: PineRuntime, _ret: Any, _val: float | None, _t: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    if na(_ret.firstVal):
        _ret.firstVal = _val
        _ret.firstT = _t
    if (na(_ret.deepVal) or _cmp(_val, _ret.deepVal, '<')):
        _ret.deepVal = _val
        _ret.deepT = _t
    _ret.lastVal = _val
    _ret.lastT = _t


def f_trackHigh(rt: PineRuntime, _ret: Any, _val: float | None, _t: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    if na(_ret.firstVal):
        _ret.firstVal = _val
        _ret.firstT = _t
    if (na(_ret.deepVal) or _cmp(_val, _ret.deepVal, '>')):
        _ret.deepVal = _val
        _ret.deepT = _t
    _ret.lastVal = _val
    _ret.lastT = _t


def f_resetRet(rt: PineRuntime, _ret: Any):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    _ret.firstVal = None
    _ret.firstT = None
    _ret.deepVal = None
    _ret.deepT = None
    _ret.lastVal = None
    _ret.lastT = None


def f_selectRet(rt: PineRuntime, _mode: str | None, _ret: Any, _fallback: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    _v = (_ret.firstVal if _mode == 'Primero' else (_ret.lastVal if _mode == 'Último' else (_ret.deepVal if _mode == 'Más profundo' else None)))
    return (_fallback if na(_v) else _v)


def f_selectRetT(rt: PineRuntime, _mode: str | None, _ret: Any, _fallback: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    _t = (_ret.firstT if _mode == 'Primero' else (_ret.lastT if _mode == 'Último' else (_ret.deepT if _mode == 'Más profundo' else None)))
    return (_fallback if na(_t) else _t)


def f_clampBull(rt: PineRuntime, _val: float | None, _floor: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    return (_val if na(_floor) else pine_math.max(_val, _floor))


def f_clampBear(rt: PineRuntime, _val: float | None, _ceil: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    return (_val if na(_ceil) else pine_math.min(_val, _ceil))


def f_highLabel(rt: PineRuntime, _bi: int | None, _price: float | None, _cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    ST_BEAR_LBL_COL = rt.state.get('ST_BEAR_LBL_COL')
    ST_BULL_LBL_COL = rt.state.get('ST_BULL_LBL_COL')
    i_stShowLabels = rt.state.get('i_stShowLabels')
    _lbl = None
    if i_stShowLabels:
        _bull = ((_cls == 'HH') or (_cls == 'High'))
        _col = (ST_BULL_LBL_COL if _bull else ST_BEAR_LBL_COL)
        _lbl = rt.label_new(_bi, _price, _cls, color=color.new(_col, 60), textcolor=color.white, size=rt.size.tiny, style=label_mod.style_label_down)
    return _lbl


def f_lowLabel(rt: PineRuntime, _bi: int | None, _price: float | None, _cls: str | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    ST_BEAR_LBL_COL = rt.state.get('ST_BEAR_LBL_COL')
    ST_BULL_LBL_COL = rt.state.get('ST_BULL_LBL_COL')
    i_stShowLabels = rt.state.get('i_stShowLabels')
    _lbl = None
    if i_stShowLabels:
        _bull = (_cls == 'HL')
        _col = (ST_BULL_LBL_COL if _bull else ST_BEAR_LBL_COL)
        _lbl = rt.label_new(_bi, _price, _cls, color=color.new(_col, 60), textcolor=color.white, size=rt.size.tiny, style=label_mod.style_label_up)
    return _lbl


def f_zzLine(rt: PineRuntime, _fromT: int | None, _fromV: float | None, _toT: int | None, _toV: float | None, _isUp: bool):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    ST_ZZ_DN_COL = rt.state.get('ST_ZZ_DN_COL')
    ST_ZZ_UP_COL = rt.state.get('ST_ZZ_UP_COL')
    i_stShowZZ = rt.state.get('i_stShowZZ')
    _result = None
    if (i_stShowZZ and (not na(_fromT))):
        _col = (ST_ZZ_UP_COL if _isUp else ST_ZZ_DN_COL)
        _result = rt.line_new(_fromT, _fromV, _toT, _toV, color=_col, width=2, xloc=rt.xloc.bar_time)
    return _result


def f_canBreakUp(rt: PineRuntime, _ph: float | None, _frozen: bool, _bx: int | None, _top: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    return ((_frozen or na(_bx)) or _cmp(_ph, _top, '>'))


def f_canBreakDown(rt: PineRuntime, _pl: float | None, _frozen: bool, _bx: int | None, _bot: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    return ((_frozen or na(_bx)) or _cmp(_pl, _bot, '<'))


def f_bullRetrace(rt: PineRuntime, _mode: str | None, _ret: Any, _aBot: float | None, _swL: float | None, _swLt: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    if na(_ret.firstVal):
        return [None, None]
    else:
        _fb = (_swL if na(_aBot) else _aBot)
        _val = f_clampBull(rt, f_selectRet(rt, _mode, _ret, _fb), _aBot)
        _t = f_selectRetT(rt, _mode, _ret, _swLt)
        return [_val, _t]


def f_bearRetrace(rt: PineRuntime, _mode: str | None, _ret: Any, _aTop: float | None, _swH: float | None, _swHt: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    if na(_ret.firstVal):
        return [None, None]
    else:
        _fb = (_swH if na(_aTop) else _aTop)
        _val = f_clampBear(rt, f_selectRet(rt, _mode, _ret, _fb), _aTop)
        _t = f_selectRetT(rt, _mode, _ret, _swHt)
        return [_val, _t]


def f_stNewBox(rt: PineRuntime, _left: int | None, _top: float | None, _right: int | None, _bot: float | None, _isBull: bool):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    ST_50_COL = rt.state.get('ST_50_COL')
    ST_50_STYLE = rt.state.get('ST_50_STYLE')
    ST_DN_BOX_COL = rt.state.get('ST_DN_BOX_COL')
    ST_DN_BRD_COL = rt.state.get('ST_DN_BRD_COL')
    ST_UP_BOX_COL = rt.state.get('ST_UP_BOX_COL')
    ST_UP_BRD_COL = rt.state.get('ST_UP_BRD_COL')
    i_stShow50 = rt.state.get('i_stShow50')
    _brdCol = (ST_UP_BRD_COL if _isBull else ST_DN_BRD_COL)
    _bgCol = (ST_UP_BOX_COL if _isBull else ST_DN_BOX_COL)
    _bx = rt.box_new(_left, _top, _right, _bot, border_color=_brdCol, bgcolor=_bgCol, border_width=1, xloc=rt.xloc.bar_time)
    _mid = None
    if i_stShow50:
        _midV = _add(_bot, _mul(_sub(_top, _bot), 0.5))
        _mid = rt.line_new(_left, _midV, _right, _midV, color=ST_50_COL, style=ST_50_STYLE, width=1, xloc=rt.xloc.bar_time)
    return [_bx, _mid]


def f_stFreezeBox(rt: PineRuntime, _bx: int | None, _mid: int | None, _rightT: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    rt.box_set_right(_bx, _rightT)
    if (not na(_mid)):
        return rt.line_set_x2(_mid, _rightT)


def f_stExtendBox(rt: PineRuntime, _bx: int | None, _mid: int | None, _rightT: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    rt.box_set_right(_bx, _rightT)
    if (not na(_mid)):
        return rt.line_set_x2(_mid, _rightT)


def f_stDeleteBox(rt: PineRuntime, _bx: int | None, _mid: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    rt.box_delete(_bx)
    return rt.line_delete(_mid)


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
    if 'BB_50_STYLE' not in rt.state:
        rt.state['BB_50_STYLE'] = line_mod.style_dotted
    BB_50_STYLE = rt.state['BB_50_STYLE']
    if 'ST_50_STYLE' not in rt.state:
        rt.state['ST_50_STYLE'] = line_mod.style_dashed
    ST_50_STYLE = rt.state['ST_50_STYLE']
    if 'PV_AB_ACTIVE_STYLE' not in rt.state:
        rt.state['PV_AB_ACTIVE_STYLE'] = line_mod.style_solid
    PV_AB_ACTIVE_STYLE = rt.state['PV_AB_ACTIVE_STYLE']
    if 'PV_AB_BROKEN_STYLE' not in rt.state:
        rt.state['PV_AB_BROKEN_STYLE'] = line_mod.style_solid
    PV_AB_BROKEN_STYLE = rt.state['PV_AB_BROKEN_STYLE']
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
    if 'bb_deepRetrace' not in rt.state:
        rt.state['bb_deepRetrace'] = None
    bb_deepRetrace = rt.state['bb_deepRetrace']
    if 'bb_deepRetraceIdx' not in rt.state:
        rt.state['bb_deepRetraceIdx'] = None
    bb_deepRetraceIdx = rt.state['bb_deepRetraceIdx']
    if 'bb_boxDraw' not in rt.state:
        rt.state['bb_boxDraw'] = None
    bb_boxDraw = rt.state['bb_boxDraw']
    if 'bb_midLine' not in rt.state:
        rt.state['bb_midLine'] = None
    bb_midLine = rt.state['bb_midLine']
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
    if 'st_pZZ' not in rt.state:
        rt.state['st_pZZ'] = None
    st_pZZ = rt.state['st_pZZ']
    if 'st_activeBox' not in rt.state:
        rt.state['st_activeBox'] = None
    st_activeBox = rt.state['st_activeBox']
    if 'st_activeMid' not in rt.state:
        rt.state['st_activeMid'] = None
    st_activeMid = rt.state['st_activeMid']
    if 'st_activeTop' not in rt.state:
        rt.state['st_activeTop'] = None
    st_activeTop = rt.state['st_activeTop']
    if 'st_activeBot' not in rt.state:
        rt.state['st_activeBot'] = None
    st_activeBot = rt.state['st_activeBot']
    if 'st_boxFrozen' not in rt.state:
        rt.state['st_boxFrozen'] = True
    st_boxFrozen = rt.state['st_boxFrozen']
    if 'st_boxBaseVal' not in rt.state:
        rt.state['st_boxBaseVal'] = None
    st_boxBaseVal = rt.state['st_boxBaseVal']
    if 'st_boxBaseT' not in rt.state:
        rt.state['st_boxBaseT'] = None
    st_boxBaseT = rt.state['st_boxBaseT']
    if 'st_prevHH' not in rt.state:
        rt.state['st_prevHH'] = None
    st_prevHH = rt.state['st_prevHH']
    if 'st_prevHHt' not in rt.state:
        rt.state['st_prevHHt'] = None
    st_prevHHt = rt.state['st_prevHHt']
    if 'st_prevLL' not in rt.state:
        rt.state['st_prevLL'] = None
    st_prevLL = rt.state['st_prevLL']
    if 'st_prevLLt' not in rt.state:
        rt.state['st_prevLLt'] = None
    st_prevLLt = rt.state['st_prevLLt']
    if 'st_retHL' not in rt.state:
        rt.state['st_retHL'] = RetState()
    st_retHL = rt.state['st_retHL']
    if 'st_retLH' not in rt.state:
        rt.state['st_retLH'] = RetState()
    st_retLH = rt.state['st_retLH']
    if 'pv_abLines' not in rt.state:
        rt.state['pv_abLines'] = rt.array_new()
    pv_abLines = rt.state['pv_abLines']
    if 'pv_abLevels' not in rt.state:
        rt.state['pv_abLevels'] = rt.array_new()
    pv_abLevels = rt.state['pv_abLevels']
    if 'pv_abSupp' not in rt.state:
        rt.state['pv_abSupp'] = rt.array_new()
    pv_abSupp = rt.state['pv_abSupp']
    if 'pv_pbStep' not in rt.state:
        rt.state['pv_pbStep'] = 0
    pv_pbStep = rt.state['pv_pbStep']
    if 'pv_pbIsHigh' not in rt.state:
        rt.state['pv_pbIsHigh'] = False
    pv_pbIsHigh = rt.state['pv_pbIsHigh']
    if 'pv_pbVal1' not in rt.state:
        rt.state['pv_pbVal1'] = None
    pv_pbVal1 = rt.state['pv_pbVal1']
    if 'pv_pbT1' not in rt.state:
        rt.state['pv_pbT1'] = None
    pv_pbT1 = rt.state['pv_pbT1']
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
    i_bxEnabled = rt.input_bool(True, 'Activar', group=GRP_BOX, tooltip='Activa/desactiva toda la detección de cajas de consolidación')
    rt.state['i_bxEnabled'] = i_bxEnabled
    i_bxLookback = rt.input_int(1, 'Swing Lookback', group=GRP_BOX, minval=1, maxval=100, tooltip='Velas a cada lado para detectar swing high/low. 1 = más sensible, más cajas')
    rt.state['i_bxLookback'] = i_bxLookback
    i_bxConfirmRatio = rt.input_float(0.5, 'Confirm Ratio', group=GRP_BOX, minval=0.01, maxval=0.99, step=0.05, tooltip='Proporción del rango que debe retroceder el precio para confirmar la caja (0.50 = 50%)')
    rt.state['i_bxConfirmRatio'] = i_bxConfirmRatio
    GRP_BUB = '▸ Bubble Engine'
    rt.state['GRP_BUB'] = GRP_BUB
    i_bbEnabled = rt.input_bool(False, 'Activar', group=GRP_BUB, tooltip='Activa/desactiva las micro-cajas burbuja con mecánica lock-break')
    rt.state['i_bbEnabled'] = i_bbEnabled
    i_bbLookback = rt.input_int(1, 'Swing Lookback', group=GRP_BUB, minval=1, maxval=100, tooltip='1 = máxima sensibilidad, burbujas micro')
    rt.state['i_bbLookback'] = i_bbLookback
    i_bbConfirmRatio = rt.input_float(0.5, 'Confirm Ratio', group=GRP_BUB, minval=0.01, maxval=0.99, step=0.01, tooltip='0.50 = clásico, 0.382 = Fib 38.2%')
    rt.state['i_bbConfirmRatio'] = i_bbConfirmRatio
    GRP_STR = '▸ Structure Engine'
    rt.state['GRP_STR'] = GRP_STR
    i_stEnabled = rt.input_bool(True, 'Activar', group=GRP_STR, tooltip='Activa/desactiva el análisis de estructura HH/HL/LH/LL y cajas por breakout')
    rt.state['i_stEnabled'] = i_stEnabled
    i_stLookback = rt.input_int(1, 'Swing Lookback', group=GRP_STR, minval=1, maxval=50, tooltip='Velas a cada lado para confirmar pivote. Compartido con Pivot Engine.')
    rt.state['i_stLookback'] = i_stLookback
    i_stRetMode = rt.input_string('Último', 'Retrace para caja', group=GRP_STR, options=['Primero', 'Último', 'Más profundo'], tooltip='Qué retroceso usar como base de la caja:\\n· Primero = primer retrace tras estructura\\n· Último = último retrace antes del breakout\\n· Más profundo = retrace más extremo')
    rt.state['i_stRetMode'] = i_stRetMode
    GRP_PIV = '▸ Pivot Engine'
    rt.state['GRP_PIV'] = GRP_PIV
    i_pvEnabled = rt.input_bool(True, 'Activar', group=GRP_PIV, tooltip='Usa el Swing Lookback del Structure Engine')
    rt.state['i_pvEnabled'] = i_pvEnabled
    GRP_VIS = '▸ Visual'
    rt.state['GRP_VIS'] = GRP_VIS
    i_stShowZZ = rt.input_bool(False, 'Structure — ZigZag', group=GRP_VIS, tooltip='Dibuja líneas ZigZag conectando los pivots de estructura')
    rt.state['i_stShowZZ'] = i_stShowZZ
    i_stShowBoxes = rt.input_bool(True, 'Structure — Boxes', group=GRP_VIS, tooltip='Dibuja cajas de consolidación generadas por breakouts estructurales')
    rt.state['i_stShowBoxes'] = i_stShowBoxes
    i_stShow50 = rt.input_bool(False, 'Structure — Línea 50%', group=GRP_VIS, tooltip='Línea punteada en el 50% de cada caja de estructura')
    rt.state['i_stShow50'] = i_stShow50
    i_stShowLabels = rt.input_bool(False, 'Structure — Labels HH/HL', group=GRP_VIS, tooltip='Muestra etiquetas HH/HL/LH/LL en cada pivot de estructura')
    rt.state['i_stShowLabels'] = i_stShowLabels
    i_pvShowAB = rt.input_bool(True, 'Pivot — AB Levels', group=GRP_VIS, tooltip='Línea horizontal desde cada pivot hasta que el precio la rompe')
    rt.state['i_pvShowAB'] = i_pvShowAB
    i_pvShowPB = rt.input_bool(False, 'Pivot — Pivot Boxes', group=GRP_VIS, tooltip='Caja entre pivots opuestos consecutivos, se extiende hasta breakout')
    rt.state['i_pvShowPB'] = i_pvShowPB
    i_pvShowRaw = rt.input_bool(False, 'Pivot — Raw Pivots', group=GRP_VIS, tooltip='Triángulos en cada pivot detectado (sin filtrar por estructura)')
    rt.state['i_pvShowRaw'] = i_pvShowRaw
    GRP_COL = '▸ Colores'
    rt.state['GRP_COL'] = GRP_COL
    BX_BUILD_COLOR = rt.input_color(color.new(color.purple, 75), 'Box — Building', group=GRP_COL, tooltip='Color de la caja mientras se está construyendo')
    rt.state['BX_BUILD_COLOR'] = BX_BUILD_COLOR
    BX_CONFIRM_COLOR = rt.input_color(color.new(color.blue, 70), 'Box — Confirmed', group=GRP_COL, tooltip='Color de la caja una vez confirmada')
    rt.state['BX_CONFIRM_COLOR'] = BX_CONFIRM_COLOR
    BX_BROKEN_COLOR = rt.input_color(color.new(color.gray, 80), 'Box — Broken', group=GRP_COL, tooltip='Color de la caja tras ser rota')
    rt.state['BX_BROKEN_COLOR'] = BX_BROKEN_COLOR
    BX_50_COLOR = rt.input_color(color.new(color.yellow, 30), 'Box — Línea 50%', group=GRP_COL, tooltip='Color de la línea del 50% dentro de la caja')
    rt.state['BX_50_COLOR'] = BX_50_COLOR
    BB_BUILD_COLOR = rt.input_color(color.new(color.purple, 85), 'Bubble — Building', group=GRP_COL, tooltip='Color de la burbuja en construcción')
    rt.state['BB_BUILD_COLOR'] = BB_BUILD_COLOR
    BB_CONFIRM_COLOR = rt.input_color(color.new(color.blue, 80), 'Bubble — Confirmed', group=GRP_COL, tooltip='Color de la burbuja confirmada')
    rt.state['BB_CONFIRM_COLOR'] = BB_CONFIRM_COLOR
    BB_BROKEN_COLOR = rt.input_color(color.new(color.gray, 90), 'Bubble — Broken', group=GRP_COL, tooltip='Color de la burbuja rota')
    rt.state['BB_BROKEN_COLOR'] = BB_BROKEN_COLOR
    BB_50_COLOR = rt.input_color(color.new(color.white, 50), 'Bubble — Línea 50%', group=GRP_COL, tooltip='Color de la línea del 50% de la burbuja')
    rt.state['BB_50_COLOR'] = BB_50_COLOR
    ST_ZZ_UP_COL = rt.input_color(color.new(color.teal, 20), 'Structure — ZZ Alcista', group=GRP_COL, tooltip='Color del ZigZag en tramos alcistas')
    rt.state['ST_ZZ_UP_COL'] = ST_ZZ_UP_COL
    ST_ZZ_DN_COL = rt.input_color(color.new(color.red, 20), 'Structure — ZZ Bajista', group=GRP_COL, tooltip='Color del ZigZag en tramos bajistas')
    rt.state['ST_ZZ_DN_COL'] = ST_ZZ_DN_COL
    ST_UP_BOX_COL = rt.input_color(color.new(color.teal, 85), 'Structure — Box Alcista', group=GRP_COL, tooltip='Fondo de caja alcista (breakout al alza)')
    rt.state['ST_UP_BOX_COL'] = ST_UP_BOX_COL
    ST_DN_BOX_COL = rt.input_color(color.new(color.red, 85), 'Structure — Box Bajista', group=GRP_COL, tooltip='Fondo de caja bajista (breakout a la baja)')
    rt.state['ST_DN_BOX_COL'] = ST_DN_BOX_COL
    ST_UP_BRD_COL = rt.input_color(color.new(color.teal, 40), 'Structure — Borde Alcista', group=GRP_COL, tooltip='Borde de caja alcista')
    rt.state['ST_UP_BRD_COL'] = ST_UP_BRD_COL
    ST_DN_BRD_COL = rt.input_color(color.new(color.red, 40), 'Structure — Borde Bajista', group=GRP_COL, tooltip='Borde de caja bajista')
    rt.state['ST_DN_BRD_COL'] = ST_DN_BRD_COL
    ST_BULL_LBL_COL = rt.input_color(color.teal, 'Structure — Label Alcista', group=GRP_COL, tooltip='Color de etiquetas HH/HL')
    rt.state['ST_BULL_LBL_COL'] = ST_BULL_LBL_COL
    ST_BEAR_LBL_COL = rt.input_color(color.red, 'Structure — Label Bajista', group=GRP_COL, tooltip='Color de etiquetas LH/LL')
    rt.state['ST_BEAR_LBL_COL'] = ST_BEAR_LBL_COL
    ST_50_COL = rt.input_color(color.new(color.white, 50), 'Structure — Línea 50%', group=GRP_COL, tooltip='Color de la línea del 50% en cajas de estructura')
    rt.state['ST_50_COL'] = ST_50_COL
    PV_AB_ACTIVE_COL = rt.input_color(color.new('#ffa600', 60), 'Pivot — AB Activo', group=GRP_COL, tooltip='Color de línea AB mientras no ha sido rota')
    rt.state['PV_AB_ACTIVE_COL'] = PV_AB_ACTIVE_COL
    PV_AB_BROKEN_COL = rt.input_color(color.new(color.gray, 60), 'Pivot — AB Roto', group=GRP_COL, tooltip='Color de línea AB una vez que el precio la rompe')
    rt.state['PV_AB_BROKEN_COL'] = PV_AB_BROKEN_COL
    PV_PB_BRD_COL = rt.input_color(color.new(color.yellow, 30), 'Pivot — PB Borde', group=GRP_COL, tooltip='Color del borde de las Pivot Boxes')
    rt.state['PV_PB_BRD_COL'] = PV_PB_BRD_COL
    PV_PB_BG_COL = rt.input_color(color.new(color.yellow, 90), 'Pivot — PB Fondo', group=GRP_COL, tooltip='Color de fondo de las Pivot Boxes')
    rt.state['PV_PB_BG_COL'] = PV_PB_BG_COL
    PV_RAW_COL = rt.input_color(color.new(color.yellow, 20), 'Pivot — Raw Pivots', group=GRP_COL, tooltip='Color de los triángulos de pivots sin filtrar')
    rt.state['PV_RAW_COL'] = PV_RAW_COL
    st_ph = ta.pivothigh(high, i_stLookback, i_stLookback)
    rt.state['st_ph'] = st_ph
    st_pl = ta.pivotlow(low, i_stLookback, i_stLookback)
    rt.state['st_pl'] = st_pl
    st_pivT = rt.series_get(time, i_stLookback)
    rt.state['st_pivT'] = st_pivT
    st_pivBI = rt.series_get(bar_index, i_stLookback)
    rt.state['st_pivBI'] = st_pivBI
    if barstate.isconfirmed:
        if i_bxEnabled:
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
                    bx_barsSince = 0
                    bx_locked = False
                    bx_retrace = None
                    bx_retraceIdx = None
                    bx_bottom = aP
                    bx_top = aP
                    bx_extreme = aP
                    bx_extremeIdx = aI
                    bx_confirmLvl = calcConfirmLevel(rt, aP, aP, DIR_UP, i_bxConfirmRatio)
                elif (bxFoundHigh and (not bxFoundLow)):
                    aP = rt.series_get(high, i_bxLookback)
                    aI = rt.series_get(time, i_bxLookback)
                    bx_phase = PHASE_BUILDING
                    bx_dir = DIR_DOWN
                    bx_anchor = aP
                    bx_startIdx = aI
                    bx_barsSince = 0
                    bx_locked = False
                    bx_retrace = None
                    bx_retraceIdx = None
                    bx_top = aP
                    bx_bottom = aP
                    bx_extreme = aP
                    bx_extremeIdx = aI
                    bx_confirmLvl = calcConfirmLevel(rt, aP, aP, DIR_DOWN, i_bxConfirmRatio)
            elif (bx_phase == PHASE_BUILDING):
                bxNewExt = False
                if (bx_dir == DIR_UP):
                    if _cmp(high, bx_top, '>'):
                        bx_top = high
                        bx_extreme = high
                        bx_extremeIdx = time
                        bxNewExt = True
                else:
                    if _cmp(low, bx_bottom, '<'):
                        bx_bottom = low
                        bx_extreme = low
                        bx_extremeIdx = time
                        bxNewExt = True
                if bxNewExt:
                    bx_barsSince = 0
                    bx_locked = False
                else:
                    bx_barsSince += 1
                if ((not bx_locked) and _cmp(bx_barsSince, i_bxLookback, '>=')):
                    bx_locked = True
                if bx_locked:
                    bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, bx_dir, i_bxConfirmRatio)
                    bxConf = False
                    if (bx_dir == DIR_UP):
                        bxConf = _cmp(low, bx_confirmLvl, '<=')
                    else:
                        bxConf = _cmp(high, bx_confirmLvl, '>=')
                    if bxConf:
                        bx_phase = PHASE_CONFIRMED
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
                    bxMid = _add(bx_bottom, _mul(_sub(bx_top, bx_bottom), 0.5))
                    if (not na(bx_midLine)):
                        rt.line_set_xy1(bx_midLine, bx_startIdx, bxMid)
                        rt.line_set_xy2(bx_midLine, time, bxMid)
                    else:
                        bx_midLine = rt.line_new(bx_startIdx, bxMid, time, bxMid, color=BX_50_COLOR, style=BX_50_STYLE, width=1, xloc=rt.xloc.bar_time)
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
                    if _cmp(close, bx_top, '>'):
                        bxBreak = 1
                    elif _cmp(close, bx_bottom, '<'):
                        bxBreak = _neg(1)
                else:
                    if _cmp(close, bx_bottom, '<'):
                        bxBreak = 1
                    elif _cmp(close, bx_top, '>'):
                        bxBreak = _neg(1)
                if (bxBreak != 0):
                    if (not na(bx_boxDraw)):
                        rt.box_set_bgcolor(bx_boxDraw, BX_BROKEN_COLOR)
                        rt.box_set_border_color(bx_boxDraw, color.new(color.gray, 40))
                    if (not na(bx_boxDraw)):
                        bxDirTxt = ('UP' if (bx_dir == DIR_UP) else 'DN')
                        bxHtTxt = str_tostring(_sub(bx_top, bx_bottom), format_mod.mintick)
                        rt.label_new(bar_index, (bx_top if (bx_dir == DIR_UP) else bx_bottom), _add(_add(bxDirTxt, ' | H:'), bxHtTxt), color=color.new(color.gray, 60), textcolor=color.white, size=rt.size.tiny, style=(label_mod.style_label_down if (bx_dir == DIR_UP) else label_mod.style_label_up))
                    bx_boxDraw = None
                    bx_midLine = None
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
                            bx_bottom = rP
                            bx_top = high
                            bx_extreme = high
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
                            bx_top = rP
                            bx_bottom = low
                            bx_extreme = low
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
                            bx_top = bx_top
                            bx_bottom = low
                            bx_extreme = low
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
                            bx_bottom = bx_bottom
                            bx_top = high
                            bx_extreme = high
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
                bxMid2 = _add(bx_bottom, _mul(_sub(bx_top, bx_bottom), 0.5))
                if (not na(bx_midLine)):
                    rt.line_set_xy1(bx_midLine, bx_startIdx, bxMid2)
                    rt.line_set_xy2(bx_midLine, time, bxMid2)
                else:
                    bx_midLine = rt.line_new(bx_startIdx, bxMid2, time, bxMid2, color=BX_50_COLOR, style=BX_50_STYLE, width=1, xloc=rt.xloc.bar_time)
        if i_bbEnabled:
            if (bb_phase == PHASE_NONE):
                bbFoundLow = isSwingLow(rt, i_bbLookback)
                bbFoundHigh = isSwingHigh(rt, i_bbLookback)
                if (bbFoundLow and (not bbFoundHigh)):
                    aP = rt.series_get(low, i_bbLookback)
                    aI = rt.series_get(time, i_bbLookback)
                    bb_phase = PHASE_BUILDING
                    bb_dir = DIR_UP
                    bb_anchor = aP
                    bb_startIdx = aI
                    bb_barsSince = 0
                    bb_locked = False
                    bb_deepRetrace = None
                    bb_deepRetraceIdx = None
                    bb_retrace = None
                    bb_retraceIdx = None
                    bb_bottom = aP
                    bb_top = aP
                    bb_extreme = aP
                    bb_extremeIdx = aI
                    bb_confirmLvl = calcConfirmLevel(rt, aP, aP, DIR_UP, i_bbConfirmRatio)
                elif (bbFoundHigh and (not bbFoundLow)):
                    aP = rt.series_get(high, i_bbLookback)
                    aI = rt.series_get(time, i_bbLookback)
                    bb_phase = PHASE_BUILDING
                    bb_dir = DIR_DOWN
                    bb_anchor = aP
                    bb_startIdx = aI
                    bb_barsSince = 0
                    bb_locked = False
                    bb_deepRetrace = None
                    bb_deepRetraceIdx = None
                    bb_retrace = None
                    bb_retraceIdx = None
                    bb_top = aP
                    bb_bottom = aP
                    bb_extreme = aP
                    bb_extremeIdx = aI
                    bb_confirmLvl = calcConfirmLevel(rt, aP, aP, DIR_DOWN, i_bbConfirmRatio)
            elif (bb_phase == PHASE_BUILDING):
                if (not bb_locked):
                    bbNewExt = False
                    if (bb_dir == DIR_UP):
                        if _cmp(high, bb_top, '>'):
                            bb_top = high
                            bb_extreme = high
                            bb_extremeIdx = time
                            bbNewExt = True
                    else:
                        if _cmp(low, bb_bottom, '<'):
                            bb_bottom = low
                            bb_extreme = low
                            bb_extremeIdx = time
                            bbNewExt = True
                    if bbNewExt:
                        bb_deepRetrace = None
                        bb_deepRetraceIdx = None
                        bb_barsSince = 0
                    else:
                        bb_barsSince += 1
                        if (bb_dir == DIR_UP):
                            if (na(bb_deepRetrace) or _cmp(low, bb_deepRetrace, '<')):
                                bb_deepRetrace = low
                                bb_deepRetraceIdx = time
                        else:
                            if (na(bb_deepRetrace) or _cmp(high, bb_deepRetrace, '>')):
                                bb_deepRetrace = high
                                bb_deepRetraceIdx = time
                    if _cmp(bb_barsSince, i_bbLookback, '>='):
                        bb_locked = True
                        bb_confirmLvl = calcConfirmLevel(rt, bb_top, bb_bottom, bb_dir, i_bbConfirmRatio)
                else:
                    if (bb_dir == DIR_UP):
                        if (na(bb_deepRetrace) or _cmp(low, bb_deepRetrace, '<')):
                            bb_deepRetrace = low
                            bb_deepRetraceIdx = time
                    else:
                        if (na(bb_deepRetrace) or _cmp(high, bb_deepRetrace, '>')):
                            bb_deepRetrace = high
                            bb_deepRetraceIdx = time
                    bbLB = False
                    if ((bb_dir == DIR_UP) and _cmp(high, bb_top, '>')):
                        bbLB = True
                        if (not na(bb_boxDraw)):
                            rt.box_set_bgcolor(bb_boxDraw, BB_BROKEN_COLOR)
                            rt.box_set_border_color(bb_boxDraw, color.new(color.gray, 70))
                        bb_boxDraw = None
                        bb_midLine = None
                        rt.label_new(bar_index, bb_top, 'LB↑', color=color.new(color.teal, 60), textcolor=color.white, size=rt.size.tiny, style=label_mod.style_label_down)
                        rP = nz(bb_deepRetrace, low)
                        rI = nz(bb_deepRetraceIdx, time)
                        bb_phase = PHASE_BUILDING
                        bb_dir = DIR_UP
                        bb_anchor = rP
                        bb_startIdx = rI
                        bb_barsSince = 0
                        bb_locked = False
                        bb_deepRetrace = None
                        bb_deepRetraceIdx = None
                        bb_retrace = None
                        bb_retraceIdx = None
                        bb_bottom = rP
                        bb_top = high
                        bb_extreme = high
                        bb_extremeIdx = time
                        bb_confirmLvl = calcConfirmLevel(rt, high, rP, DIR_UP, i_bbConfirmRatio)
                    elif ((bb_dir == DIR_DOWN) and _cmp(low, bb_bottom, '<')):
                        bbLB = True
                        if (not na(bb_boxDraw)):
                            rt.box_set_bgcolor(bb_boxDraw, BB_BROKEN_COLOR)
                            rt.box_set_border_color(bb_boxDraw, color.new(color.gray, 70))
                        bb_boxDraw = None
                        bb_midLine = None
                        rt.label_new(bar_index, bb_bottom, 'LB↓', color=color.new(color.teal, 60), textcolor=color.white, size=rt.size.tiny, style=label_mod.style_label_up)
                        rP = nz(bb_deepRetrace, high)
                        rI = nz(bb_deepRetraceIdx, time)
                        bb_phase = PHASE_BUILDING
                        bb_dir = DIR_DOWN
                        bb_anchor = rP
                        bb_startIdx = rI
                        bb_barsSince = 0
                        bb_locked = False
                        bb_deepRetrace = None
                        bb_deepRetraceIdx = None
                        bb_retrace = None
                        bb_retraceIdx = None
                        bb_top = rP
                        bb_bottom = low
                        bb_extreme = low
                        bb_extremeIdx = time
                        bb_confirmLvl = calcConfirmLevel(rt, rP, low, DIR_DOWN, i_bbConfirmRatio)
                    if (not bbLB):
                        if ((bb_dir == DIR_UP) and _cmp(close, bb_bottom, '<')):
                            bbLB = True
                            if (not na(bb_boxDraw)):
                                rt.box_set_bgcolor(bb_boxDraw, BB_BROKEN_COLOR)
                                rt.box_set_border_color(bb_boxDraw, color.new(color.gray, 70))
                            bb_boxDraw = None
                            bb_midLine = None
                            rt.label_new(bar_index, bb_bottom, 'LBF↓', color=color.new(color.orange, 60), textcolor=color.white, size=rt.size.tiny, style=label_mod.style_label_up)
                            eI = nz(bb_extremeIdx, time)
                            bb_phase = PHASE_BUILDING
                            bb_dir = DIR_DOWN
                            bb_anchor = bb_top
                            bb_startIdx = eI
                            bb_barsSince = 0
                            bb_locked = False
                            bb_deepRetrace = None
                            bb_deepRetraceIdx = None
                            bb_retrace = None
                            bb_retraceIdx = None
                            bb_top = bb_top
                            bb_bottom = low
                            bb_extreme = low
                            bb_extremeIdx = time
                            bb_confirmLvl = calcConfirmLevel(rt, bb_top, low, DIR_DOWN, i_bbConfirmRatio)
                        elif ((bb_dir == DIR_DOWN) and _cmp(close, bb_top, '>')):
                            bbLB = True
                            if (not na(bb_boxDraw)):
                                rt.box_set_bgcolor(bb_boxDraw, BB_BROKEN_COLOR)
                                rt.box_set_border_color(bb_boxDraw, color.new(color.gray, 70))
                            bb_boxDraw = None
                            bb_midLine = None
                            rt.label_new(bar_index, bb_top, 'LBF↑', color=color.new(color.orange, 60), textcolor=color.white, size=rt.size.tiny, style=label_mod.style_label_down)
                            eI = nz(bb_extremeIdx, time)
                            bb_phase = PHASE_BUILDING
                            bb_dir = DIR_UP
                            bb_anchor = bb_bottom
                            bb_startIdx = eI
                            bb_barsSince = 0
                            bb_locked = False
                            bb_deepRetrace = None
                            bb_deepRetraceIdx = None
                            bb_retrace = None
                            bb_retraceIdx = None
                            bb_bottom = bb_bottom
                            bb_top = high
                            bb_extreme = high
                            bb_extremeIdx = time
                            bb_confirmLvl = calcConfirmLevel(rt, high, bb_bottom, DIR_UP, i_bbConfirmRatio)
                    if (not bbLB):
                        bbConf = False
                        if (bb_dir == DIR_UP):
                            bbRetLvl = nz(bb_deepRetrace, low)
                            bbConf = _cmp(bbRetLvl, bb_confirmLvl, '<=')
                        else:
                            bbRetLvl = nz(bb_deepRetrace, high)
                            bbConf = _cmp(bbRetLvl, bb_confirmLvl, '>=')
                        if bbConf:
                            bb_phase = PHASE_CONFIRMED
                            if (bb_dir == DIR_UP):
                                bb_retrace = nz(bb_deepRetrace, low)
                                bb_retraceIdx = nz(bb_deepRetraceIdx, time)
                            else:
                                bb_retrace = nz(bb_deepRetrace, high)
                                bb_retraceIdx = nz(bb_deepRetraceIdx, time)
                if (bb_phase != PHASE_NONE):
                    bbCol = (BB_BUILD_COLOR if (bb_phase == PHASE_BUILDING) else BB_CONFIRM_COLOR)
                    bbBrd = (color.new(color.purple, 50) if (bb_phase == PHASE_BUILDING) else color.new(color.blue, 40))
                    if (not na(bb_boxDraw)):
                        rt.box_set_right(bb_boxDraw, time)
                        rt.box_set_top(bb_boxDraw, bb_top)
                        rt.box_set_bottom(bb_boxDraw, bb_bottom)
                        rt.box_set_bgcolor(bb_boxDraw, bbCol)
                        rt.box_set_border_color(bb_boxDraw, bbBrd)
                    else:
                        bb_boxDraw = rt.box_new(bb_startIdx, bb_top, time, bb_bottom, border_color=bbBrd, bgcolor=bbCol, border_width=1, border_style=line_mod.style_dotted, xloc=rt.xloc.bar_time)
                    bbMid = _add(bb_bottom, _mul(_sub(bb_top, bb_bottom), 0.5))
                    if (not na(bb_midLine)):
                        rt.line_set_xy1(bb_midLine, bb_startIdx, bbMid)
                        rt.line_set_xy2(bb_midLine, time, bbMid)
                    else:
                        bb_midLine = rt.line_new(bb_startIdx, bbMid, time, bbMid, color=BB_50_COLOR, style=BB_50_STYLE, width=1, xloc=rt.xloc.bar_time)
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
                        rt.box_set_bgcolor(bb_boxDraw, BB_BROKEN_COLOR)
                        rt.box_set_border_color(bb_boxDraw, color.new(color.gray, 70))
                    bb_boxDraw = None
                    bb_midLine = None
                    if (bbBreak == 1):
                        if (bb_dir == DIR_UP):
                            rP = nz(bb_retrace, bb_bottom)
                            rI = nz(bb_retraceIdx, time)
                            bb_phase = PHASE_BUILDING
                            bb_dir = DIR_UP
                            bb_anchor = rP
                            bb_startIdx = rI
                            bb_barsSince = 0
                            bb_locked = False
                            bb_deepRetrace = None
                            bb_deepRetraceIdx = None
                            bb_retrace = None
                            bb_retraceIdx = None
                            bb_bottom = rP
                            bb_top = high
                            bb_extreme = high
                            bb_extremeIdx = time
                        else:
                            rP = nz(bb_retrace, bb_top)
                            rI = nz(bb_retraceIdx, time)
                            bb_phase = PHASE_BUILDING
                            bb_dir = DIR_DOWN
                            bb_anchor = rP
                            bb_startIdx = rI
                            bb_barsSince = 0
                            bb_locked = False
                            bb_deepRetrace = None
                            bb_deepRetraceIdx = None
                            bb_retrace = None
                            bb_retraceIdx = None
                            bb_top = rP
                            bb_bottom = low
                            bb_extreme = low
                            bb_extremeIdx = time
                    else:
                        if (bb_dir == DIR_UP):
                            eI = nz(bb_extremeIdx, time)
                            bb_phase = PHASE_BUILDING
                            bb_dir = DIR_DOWN
                            bb_anchor = bb_top
                            bb_startIdx = eI
                            bb_barsSince = 0
                            bb_locked = False
                            bb_deepRetrace = None
                            bb_deepRetraceIdx = None
                            bb_retrace = None
                            bb_retraceIdx = None
                            bb_top = bb_top
                            bb_bottom = low
                            bb_extreme = low
                            bb_extremeIdx = time
                        else:
                            eI = nz(bb_extremeIdx, time)
                            bb_phase = PHASE_BUILDING
                            bb_dir = DIR_UP
                            bb_anchor = bb_bottom
                            bb_startIdx = eI
                            bb_barsSince = 0
                            bb_locked = False
                            bb_deepRetrace = None
                            bb_deepRetraceIdx = None
                            bb_retrace = None
                            bb_retraceIdx = None
                            bb_bottom = bb_bottom
                            bb_top = high
                            bb_extreme = high
                            bb_extremeIdx = time
                    bb_confirmLvl = calcConfirmLevel(rt, bb_top, bb_bottom, bb_dir, i_bbConfirmRatio)
                bbCol2 = (BB_BUILD_COLOR if (bb_phase == PHASE_BUILDING) else BB_CONFIRM_COLOR)
                bbBrd2 = (color.new(color.purple, 50) if (bb_phase == PHASE_BUILDING) else color.new(color.blue, 40))
                if (not na(bb_boxDraw)):
                    rt.box_set_right(bb_boxDraw, time)
                    rt.box_set_top(bb_boxDraw, bb_top)
                    rt.box_set_bottom(bb_boxDraw, bb_bottom)
                    rt.box_set_bgcolor(bb_boxDraw, bbCol2)
                    rt.box_set_border_color(bb_boxDraw, bbBrd2)
                else:
                    bb_boxDraw = rt.box_new(bb_startIdx, bb_top, time, bb_bottom, border_color=bbBrd2, bgcolor=bbCol2, border_width=1, border_style=line_mod.style_dotted, xloc=rt.xloc.bar_time)
                bbMid2 = _add(bb_bottom, _mul(_sub(bb_top, bb_bottom), 0.5))
                if (not na(bb_midLine)):
                    rt.line_set_xy1(bb_midLine, bb_startIdx, bbMid2)
                    rt.line_set_xy2(bb_midLine, time, bbMid2)
                else:
                    bb_midLine = rt.line_new(bb_startIdx, bbMid2, time, bbMid2, color=BB_50_COLOR, style=BB_50_STYLE, width=1, xloc=rt.xloc.bar_time)
    if (i_stEnabled and (not na(st_ph))):
        if (st_dir == 0):
            st_swH = st_ph
            st_swHt = st_pivT
            st_swHbi = st_pivBI
            st_dir = 1
            rt.label_delete(st_pLbl)
            rt.line_delete(st_pZZ)
            st_pLbl = f_highLabel(rt, st_pivBI, st_ph, 'High')
            st_pZZ = None
        elif (st_dir == _neg(1)):
            cls = f_clsHigh(rt, st_ph, st_swH)
            isHH = f_isHH(rt, cls)
            st_pLbl = f_highLabel(rt, st_pivBI, st_ph, cls)
            st_pZZ = f_zzLine(rt, st_swLt, st_swL, st_pivT, st_ph, True)
            if isHH:
                st_prevHH = st_ph
                st_prevHHt = st_pivT
                if f_canBreakUp(rt, st_ph, st_boxFrozen, st_activeBox, st_activeTop):
                    bVal, bT = f_bullRetrace(rt, i_stRetMode, st_retHL, st_activeBot, st_swL, st_swLt)
                    if ((not na(st_activeBox)) and (not st_boxFrozen)):
                        f_stFreezeBox(rt, st_activeBox, st_activeMid, st_pivT)
                        st_boxFrozen = True
                    if (i_stShowBoxes and (not na(bT))):
                        newBx, newMid = f_stNewBox(rt, bT, st_ph, st_pivT, bVal, True)
                        st_activeBox = newBx
                        st_activeMid = newMid
                        st_activeTop = st_ph
                        st_activeBot = bVal
                        st_boxFrozen = False
                        st_boxBaseVal = bVal
                        st_boxBaseT = bT
                    else:
                        st_activeBox = None
                        st_activeMid = None
                        st_boxFrozen = True
                        st_boxBaseVal = None
                        st_boxBaseT = None
                    f_resetRet(rt, st_retHL)
                    f_resetRet(rt, st_retLH)
                else:
                    f_trackHigh(rt, st_retLH, st_ph, st_pivT)
            else:
                f_trackHigh(rt, st_retLH, st_ph, st_pivT)
            st_swHprev = st_swH
            st_swH = st_ph
            st_swHt = st_pivT
            st_swHbi = st_pivBI
            st_dir = 1
        else:
            if _cmp(st_ph, st_swH, '>='):
                cls = f_clsHigh(rt, st_ph, st_swHprev)
                isHH = f_isHH(rt, cls)
                rt.label_delete(st_pLbl)
                rt.line_delete(st_pZZ)
                st_pLbl = f_highLabel(rt, st_pivBI, st_ph, cls)
                st_pZZ = f_zzLine(rt, st_swLt, st_swL, st_pivT, st_ph, True)
                if isHH:
                    st_prevHH = st_ph
                    st_prevHHt = st_pivT
                    if f_canBreakUp(rt, st_ph, st_boxFrozen, st_activeBox, st_activeTop):
                        if ((not na(st_activeBox)) and (not na(st_boxBaseT))):
                            f_stDeleteBox(rt, st_activeBox, st_activeMid)
                            newBx, newMid = f_stNewBox(rt, st_boxBaseT, st_ph, st_pivT, st_boxBaseVal, True)
                            st_activeBox = newBx
                            st_activeMid = newMid
                            st_activeTop = st_ph
                        else:
                            bVal, bT = f_bullRetrace(rt, i_stRetMode, st_retHL, st_activeBot, st_swL, st_swLt)
                            if ((not na(st_activeBox)) and (not st_boxFrozen)):
                                f_stFreezeBox(rt, st_activeBox, st_activeMid, st_pivT)
                                st_boxFrozen = True
                            if (i_stShowBoxes and (not na(bT))):
                                newBx, newMid = f_stNewBox(rt, bT, st_ph, st_pivT, bVal, True)
                                st_activeBox = newBx
                                st_activeMid = newMid
                                st_activeTop = st_ph
                                st_activeBot = bVal
                                st_boxFrozen = False
                                st_boxBaseVal = bVal
                                st_boxBaseT = bT
                            else:
                                st_activeBox = None
                                st_activeMid = None
                                st_boxFrozen = True
                                st_boxBaseVal = None
                                st_boxBaseT = None
                            f_resetRet(rt, st_retHL)
                            f_resetRet(rt, st_retLH)
                    else:
                        f_trackHigh(rt, st_retLH, st_ph, st_pivT)
                else:
                    f_trackHigh(rt, st_retLH, st_ph, st_pivT)
                st_swH = st_ph
                st_swHt = st_pivT
                st_swHbi = st_pivBI
            else:
                f_trackHigh(rt, st_retLH, st_ph, st_pivT)
    if (i_stEnabled and (not na(st_pl))):
        if (st_dir == 0):
            st_swL = st_pl
            st_swLt = st_pivT
            st_swLbi = st_pivBI
            st_dir = _neg(1)
            rt.label_delete(st_pLbl)
            rt.line_delete(st_pZZ)
            st_pLbl = f_lowLabel(rt, st_pivBI, st_pl, 'Low')
            st_pZZ = None
        elif (st_dir == 1):
            cls = f_clsLow(rt, st_pl, st_swL)
            isLL = f_isLL(rt, cls)
            st_pLbl = f_lowLabel(rt, st_pivBI, st_pl, cls)
            st_pZZ = f_zzLine(rt, st_swHt, st_swH, st_pivT, st_pl, False)
            if isLL:
                st_prevLL = st_pl
                st_prevLLt = st_pivT
                if f_canBreakDown(rt, st_pl, st_boxFrozen, st_activeBox, st_activeBot):
                    bVal, bT = f_bearRetrace(rt, i_stRetMode, st_retLH, st_activeTop, st_swH, st_swHt)
                    if ((not na(st_activeBox)) and (not st_boxFrozen)):
                        f_stFreezeBox(rt, st_activeBox, st_activeMid, st_pivT)
                        st_boxFrozen = True
                    if (i_stShowBoxes and (not na(bT))):
                        newBx, newMid = f_stNewBox(rt, bT, bVal, st_pivT, st_pl, False)
                        st_activeBox = newBx
                        st_activeMid = newMid
                        st_activeTop = bVal
                        st_activeBot = st_pl
                        st_boxFrozen = False
                        st_boxBaseVal = bVal
                        st_boxBaseT = bT
                    else:
                        st_activeBox = None
                        st_activeMid = None
                        st_boxFrozen = True
                        st_boxBaseVal = None
                        st_boxBaseT = None
                    f_resetRet(rt, st_retHL)
                    f_resetRet(rt, st_retLH)
                else:
                    f_trackLow(rt, st_retHL, st_pl, st_pivT)
            else:
                f_trackLow(rt, st_retHL, st_pl, st_pivT)
            st_swLprev = st_swL
            st_swL = st_pl
            st_swLt = st_pivT
            st_swLbi = st_pivBI
            st_dir = _neg(1)
        else:
            if _cmp(st_pl, st_swL, '<='):
                cls = f_clsLow(rt, st_pl, st_swLprev)
                isLL = f_isLL(rt, cls)
                rt.label_delete(st_pLbl)
                rt.line_delete(st_pZZ)
                st_pLbl = f_lowLabel(rt, st_pivBI, st_pl, cls)
                st_pZZ = f_zzLine(rt, st_swHt, st_swH, st_pivT, st_pl, False)
                if isLL:
                    st_prevLL = st_pl
                    st_prevLLt = st_pivT
                    if f_canBreakDown(rt, st_pl, st_boxFrozen, st_activeBox, st_activeBot):
                        if ((not na(st_activeBox)) and (not na(st_boxBaseT))):
                            f_stDeleteBox(rt, st_activeBox, st_activeMid)
                            newBx, newMid = f_stNewBox(rt, st_boxBaseT, st_boxBaseVal, st_pivT, st_pl, False)
                            st_activeBox = newBx
                            st_activeMid = newMid
                            st_activeBot = st_pl
                        else:
                            bVal, bT = f_bearRetrace(rt, i_stRetMode, st_retLH, st_activeTop, st_swH, st_swHt)
                            if ((not na(st_activeBox)) and (not st_boxFrozen)):
                                f_stFreezeBox(rt, st_activeBox, st_activeMid, st_pivT)
                                st_boxFrozen = True
                            if (i_stShowBoxes and (not na(bT))):
                                newBx, newMid = f_stNewBox(rt, bT, bVal, st_pivT, st_pl, False)
                                st_activeBox = newBx
                                st_activeMid = newMid
                                st_activeTop = bVal
                                st_activeBot = st_pl
                                st_boxFrozen = False
                                st_boxBaseVal = bVal
                                st_boxBaseT = bT
                            else:
                                st_activeBox = None
                                st_activeMid = None
                                st_boxFrozen = True
                                st_boxBaseVal = None
                                st_boxBaseT = None
                            f_resetRet(rt, st_retHL)
                            f_resetRet(rt, st_retLH)
                    else:
                        f_trackLow(rt, st_retHL, st_pl, st_pivT)
                else:
                    f_trackLow(rt, st_retHL, st_pl, st_pivT)
                st_swL = st_pl
                st_swLt = st_pivT
                st_swLbi = st_pivBI
            else:
                f_trackLow(rt, st_retHL, st_pl, st_pivT)
    if ((i_stEnabled and (not na(st_activeBox))) and (not st_boxFrozen)):
        f_stExtendBox(rt, st_activeBox, st_activeMid, time)
        if (_cmp(high, st_activeTop, '>') or _cmp(low, st_activeBot, '<')):
            st_boxFrozen = True
    if (i_pvEnabled and i_pvShowAB):
        if (not na(st_ph)):
            _abLn = rt.line_new(st_pivT, st_ph, time, st_ph, color=PV_AB_ACTIVE_COL, style=PV_AB_ACTIVE_STYLE, width=1, xloc=rt.xloc.bar_time)
            rt.array_push(pv_abLines, _abLn)
            rt.array_push(pv_abLevels, st_ph)
            rt.array_push(pv_abSupp, False)
        if (not na(st_pl)):
            _abLn = rt.line_new(st_pivT, st_pl, time, st_pl, color=PV_AB_ACTIVE_COL, style=PV_AB_ACTIVE_STYLE, width=1, xloc=rt.xloc.bar_time)
            rt.array_push(pv_abLines, _abLn)
            rt.array_push(pv_abLevels, st_pl)
            rt.array_push(pv_abSupp, True)
    if (i_pvEnabled and i_pvShowPB):
        if (not na(st_ph)):
            if (pv_pbStep == 0):
                pv_pbVal1 = st_ph
                pv_pbT1 = st_pivT
                pv_pbIsHigh = True
                pv_pbStep = 1
            elif pv_pbIsHigh:
                pv_pbVal1 = st_ph
                pv_pbT1 = st_pivT
            else:
                _top = pine_math.max(pv_pbVal1, st_ph)
                _bot = pine_math.min(pv_pbVal1, st_ph)
                _bx = rt.box_new(pv_pbT1, _top, time, _bot, border_color=PV_PB_BRD_COL, bgcolor=PV_PB_BG_COL, border_width=1, border_style=line_mod.style_dotted, xloc=rt.xloc.bar_time)
                rt.array_push(pv_pbBoxes, _bx)
                rt.array_push(pv_pbTops, _top)
                rt.array_push(pv_pbBots, _bot)
                pv_pbVal1 = st_ph
                pv_pbT1 = st_pivT
                pv_pbIsHigh = True
        if (not na(st_pl)):
            if (pv_pbStep == 0):
                pv_pbVal1 = st_pl
                pv_pbT1 = st_pivT
                pv_pbIsHigh = False
                pv_pbStep = 1
            elif (not pv_pbIsHigh):
                pv_pbVal1 = st_pl
                pv_pbT1 = st_pivT
            else:
                _top = pine_math.max(pv_pbVal1, st_pl)
                _bot = pine_math.min(pv_pbVal1, st_pl)
                _bx = rt.box_new(pv_pbT1, _top, time, _bot, border_color=PV_PB_BRD_COL, bgcolor=PV_PB_BG_COL, border_width=1, border_style=line_mod.style_dotted, xloc=rt.xloc.bar_time)
                rt.array_push(pv_pbBoxes, _bx)
                rt.array_push(pv_pbTops, _top)
                rt.array_push(pv_pbBots, _bot)
                pv_pbVal1 = st_pl
                pv_pbT1 = st_pivT
                pv_pbIsHigh = False
        _j = _sub(rt.array_size(pv_pbBoxes), 1)
        while _cmp(_j, 0, '>='):
            _bx = rt.array_get(pv_pbBoxes, _j)
            _top = rt.array_get(pv_pbTops, _j)
            _bot = rt.array_get(pv_pbBots, _j)
            rt.box_set_right(_bx, time)
            if (_cmp(high, _top, '>') or _cmp(low, _bot, '<')):
                rt.array_remove(pv_pbBoxes, _j)
                rt.array_remove(pv_pbTops, _j)
                rt.array_remove(pv_pbBots, _j)
            _j -= 1
    if (i_pvEnabled and i_pvShowAB):
        _i = _sub(rt.array_size(pv_abLines), 1)
        while _cmp(_i, 0, '>='):
            _ln = rt.array_get(pv_abLines, _i)
            _lv = rt.array_get(pv_abLevels, _i)
            _sp = rt.array_get(pv_abSupp, _i)
            rt.line_set_x2(_ln, time)
            _broken = (_cmp(low, _lv, '<') if _sp else _cmp(high, _lv, '>'))
            if _broken:
                rt.line_set_color(_ln, PV_AB_BROKEN_COL)
                rt.line_set_style(_ln, PV_AB_BROKEN_STYLE)
                rt.array_remove(pv_abLines, _i)
                rt.array_remove(pv_abLevels, _i)
                rt.array_remove(pv_abSupp, _i)
            _i -= 1
    if ((i_bxEnabled and (bx_phase != PHASE_NONE)) and (not na(bx_boxDraw))):
        bxLiveTop = (pine_math.max(bx_top, high) if (bx_dir == DIR_UP) else bx_top)
        bxLiveBottom = (pine_math.min(bx_bottom, low) if (bx_dir == DIR_DOWN) else bx_bottom)
        rt.box_set_right(bx_boxDraw, time)
        rt.box_set_top(bx_boxDraw, bxLiveTop)
        rt.box_set_bottom(bx_boxDraw, bxLiveBottom)
        if (not na(bx_midLine)):
            bxLiveMid = _add(bxLiveBottom, _mul(_sub(bxLiveTop, bxLiveBottom), 0.5))
            rt.line_set_xy1(bx_midLine, bx_startIdx, bxLiveMid)
            rt.line_set_xy2(bx_midLine, time, bxLiveMid)
    if ((i_bbEnabled and (bb_phase != PHASE_NONE)) and (not na(bb_boxDraw))):
        bbLiveTop = bb_top
        bbLiveBottom = bb_bottom
        if (not bb_locked):
            if (bb_dir == DIR_UP):
                bbLiveTop = pine_math.max(bb_top, high)
            if (bb_dir == DIR_DOWN):
                bbLiveBottom = pine_math.min(bb_bottom, low)
        rt.box_set_right(bb_boxDraw, time)
        rt.box_set_top(bb_boxDraw, bbLiveTop)
        rt.box_set_bottom(bb_boxDraw, bbLiveBottom)
        if (not na(bb_midLine)):
            bbLiveMid = _add(bbLiveBottom, _mul(_sub(bbLiveTop, bbLiveBottom), 0.5))
            rt.line_set_xy1(bb_midLine, bb_startIdx, bbLiveMid)
            rt.line_set_xy2(bb_midLine, time, bbLiveMid)
    rt.plotshape(((i_pvEnabled and i_pvShowRaw) and (not na(st_ph))), title='Raw PH', location=rt.location.abovebar, style=rt.shape.triangledown, color=PV_RAW_COL, size=rt.size.tiny, offset=_neg(i_stLookback))
    rt.plotshape(((i_pvEnabled and i_pvShowRaw) and (not na(st_pl))), title='Raw PL', location=rt.location.belowbar, style=rt.shape.triangleup, color=PV_RAW_COL, size=rt.size.tiny, offset=_neg(i_stLookback))
    ma500 = ta.sma(close, 500)
    rt.state['ma500'] = ma500
    rt.plot(ma500, 'MA500', color=color.new('#ffffff', 0), linewidth=4)

    rt.state['BX_50_STYLE'] = BX_50_STYLE
    rt.state['BB_50_STYLE'] = BB_50_STYLE
    rt.state['ST_50_STYLE'] = ST_50_STYLE
    rt.state['PV_AB_ACTIVE_STYLE'] = PV_AB_ACTIVE_STYLE
    rt.state['PV_AB_BROKEN_STYLE'] = PV_AB_BROKEN_STYLE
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
    rt.state['bb_deepRetrace'] = bb_deepRetrace
    rt.state['bb_deepRetraceIdx'] = bb_deepRetraceIdx
    rt.state['bb_boxDraw'] = bb_boxDraw
    rt.state['bb_midLine'] = bb_midLine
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
    rt.state['st_pZZ'] = st_pZZ
    rt.state['st_activeBox'] = st_activeBox
    rt.state['st_activeMid'] = st_activeMid
    rt.state['st_activeTop'] = st_activeTop
    rt.state['st_activeBot'] = st_activeBot
    rt.state['st_boxFrozen'] = st_boxFrozen
    rt.state['st_boxBaseVal'] = st_boxBaseVal
    rt.state['st_boxBaseT'] = st_boxBaseT
    rt.state['st_prevHH'] = st_prevHH
    rt.state['st_prevHHt'] = st_prevHHt
    rt.state['st_prevLL'] = st_prevLL
    rt.state['st_prevLLt'] = st_prevLLt
    rt.state['st_retHL'] = st_retHL
    rt.state['st_retLH'] = st_retLH
    rt.state['pv_abLines'] = pv_abLines
    rt.state['pv_abLevels'] = pv_abLevels
    rt.state['pv_abSupp'] = pv_abSupp
    rt.state['pv_pbStep'] = pv_pbStep
    rt.state['pv_pbIsHigh'] = pv_pbIsHigh
    rt.state['pv_pbVal1'] = pv_pbVal1
    rt.state['pv_pbT1'] = pv_pbT1
    rt.state['pv_pbBoxes'] = pv_pbBoxes
    rt.state['pv_pbTops'] = pv_pbTops
    rt.state['pv_pbBots'] = pv_pbBots

PINE_SETTINGS = {'indicator': 'Arpa Box Indicator v3', 'inputs': [{'key': '▸ Box Engine::Activar', 'var': 'i_bxEnabled', 'group': '▸ Box Engine', 'title': 'Activar', 'type': 'bool', 'value': True, 'default': True, 'tooltip': 'Activa/desactiva toda la detección de cajas de consolidación'}, {'key': '▸ Box Engine::Swing Lookback', 'var': 'i_bxLookback', 'group': '▸ Box Engine', 'title': 'Swing Lookback', 'type': 'int', 'value': 1, 'default': 1, 'min': 1, 'max': 100, 'tooltip': 'Velas a cada lado para detectar swing high/low. 1 = más sensible, más cajas'}, {'key': '▸ Box Engine::Confirm Ratio', 'var': 'i_bxConfirmRatio', 'group': '▸ Box Engine', 'title': 'Confirm Ratio', 'type': 'float', 'value': 0.5, 'default': 0.5, 'min': 0.01, 'max': 0.99, 'step': 0.05, 'tooltip': 'Proporción del rango que debe retroceder el precio para confirmar la caja (0.50 = 50%)'}, {'key': '▸ Bubble Engine::Activar', 'var': 'i_bbEnabled', 'group': '▸ Bubble Engine', 'title': 'Activar', 'type': 'bool', 'value': False, 'default': False, 'tooltip': 'Activa/desactiva las micro-cajas burbuja con mecánica lock-break'}, {'key': '▸ Bubble Engine::Swing Lookback', 'var': 'i_bbLookback', 'group': '▸ Bubble Engine', 'title': 'Swing Lookback', 'type': 'int', 'value': 1, 'default': 1, 'min': 1, 'max': 100, 'tooltip': '1 = máxima sensibilidad, burbujas micro'}, {'key': '▸ Bubble Engine::Confirm Ratio', 'var': 'i_bbConfirmRatio', 'group': '▸ Bubble Engine', 'title': 'Confirm Ratio', 'type': 'float', 'value': 0.5, 'default': 0.5, 'min': 0.01, 'max': 0.99, 'step': 0.01, 'tooltip': '0.50 = clásico, 0.382 = Fib 38.2%'}, {'key': '▸ Structure Engine::Activar', 'var': 'i_stEnabled', 'group': '▸ Structure Engine', 'title': 'Activar', 'type': 'bool', 'value': True, 'default': True, 'tooltip': 'Activa/desactiva el análisis de estructura HH/HL/LH/LL y cajas por breakout'}, {'key': '▸ Structure Engine::Swing Lookback', 'var': 'i_stLookback', 'group': '▸ Structure Engine', 'title': 'Swing Lookback', 'type': 'int', 'value': 1, 'default': 1, 'min': 1, 'max': 50, 'tooltip': 'Velas a cada lado para confirmar pivote. Compartido con Pivot Engine.'}, {'key': '▸ Structure Engine::Retrace para caja', 'var': 'i_stRetMode', 'group': '▸ Structure Engine', 'title': 'Retrace para caja', 'type': 'string', 'value': 'Último', 'default': 'Último', 'options': ['Primero', 'Último', 'Más profundo'], 'tooltip': 'Qué retroceso usar como base de la caja:\\n· Primero = primer retrace tras estructura\\n· Último = último retrace antes del breakout\\n· Más profundo = retrace más extremo'}, {'key': '▸ Pivot Engine::Activar', 'var': 'i_pvEnabled', 'group': '▸ Pivot Engine', 'title': 'Activar', 'type': 'bool', 'value': True, 'default': True, 'tooltip': 'Usa el Swing Lookback del Structure Engine'}, {'key': '▸ Visual::Structure — ZigZag', 'var': 'i_stShowZZ', 'group': '▸ Visual', 'title': 'Structure — ZigZag', 'type': 'bool', 'value': False, 'default': False, 'tooltip': 'Dibuja líneas ZigZag conectando los pivots de estructura'}, {'key': '▸ Visual::Structure — Boxes', 'var': 'i_stShowBoxes', 'group': '▸ Visual', 'title': 'Structure — Boxes', 'type': 'bool', 'value': True, 'default': True, 'tooltip': 'Dibuja cajas de consolidación generadas por breakouts estructurales'}, {'key': '▸ Visual::Structure — Línea 50%', 'var': 'i_stShow50', 'group': '▸ Visual', 'title': 'Structure — Línea 50%', 'type': 'bool', 'value': False, 'default': False, 'tooltip': 'Línea punteada en el 50% de cada caja de estructura'}, {'key': '▸ Visual::Structure — Labels HH/HL', 'var': 'i_stShowLabels', 'group': '▸ Visual', 'title': 'Structure — Labels HH/HL', 'type': 'bool', 'value': False, 'default': False, 'tooltip': 'Muestra etiquetas HH/HL/LH/LL en cada pivot de estructura'}, {'key': '▸ Visual::Pivot — AB Levels', 'var': 'i_pvShowAB', 'group': '▸ Visual', 'title': 'Pivot — AB Levels', 'type': 'bool', 'value': True, 'default': True, 'tooltip': 'Línea horizontal desde cada pivot hasta que el precio la rompe'}, {'key': '▸ Visual::Pivot — Pivot Boxes', 'var': 'i_pvShowPB', 'group': '▸ Visual', 'title': 'Pivot — Pivot Boxes', 'type': 'bool', 'value': False, 'default': False, 'tooltip': 'Caja entre pivots opuestos consecutivos, se extiende hasta breakout'}, {'key': '▸ Visual::Pivot — Raw Pivots', 'var': 'i_pvShowRaw', 'group': '▸ Visual', 'title': 'Pivot — Raw Pivots', 'type': 'bool', 'value': False, 'default': False, 'tooltip': 'Triángulos en cada pivot detectado (sin filtrar por estructura)'}, {'key': '▸ Colores::Box — Building', 'var': 'BX_BUILD_COLOR', 'group': '▸ Colores', 'title': 'Box — Building', 'type': 'color', 'value': '#8000803F', 'default': '#8000803F', 'tooltip': 'Color de la caja mientras se está construyendo'}, {'key': '▸ Colores::Box — Confirmed', 'var': 'BX_CONFIRM_COLOR', 'group': '▸ Colores', 'title': 'Box — Confirmed', 'type': 'color', 'value': '#0000FF4C', 'default': '#0000FF4C', 'tooltip': 'Color de la caja una vez confirmada'}, {'key': '▸ Colores::Box — Broken', 'var': 'BX_BROKEN_COLOR', 'group': '▸ Colores', 'title': 'Box — Broken', 'type': 'color', 'value': '#80808033', 'default': '#80808033', 'tooltip': 'Color de la caja tras ser rota'}, {'key': '▸ Colores::Box — Línea 50%', 'var': 'BX_50_COLOR', 'group': '▸ Colores', 'title': 'Box — Línea 50%', 'type': 'color', 'value': '#FFFF00B2', 'default': '#FFFF00B2', 'tooltip': 'Color de la línea del 50% dentro de la caja'}, {'key': '▸ Colores::Bubble — Building', 'var': 'BB_BUILD_COLOR', 'group': '▸ Colores', 'title': 'Bubble — Building', 'type': 'color', 'value': '#80008026', 'default': '#80008026', 'tooltip': 'Color de la burbuja en construcción'}, {'key': '▸ Colores::Bubble — Confirmed', 'var': 'BB_CONFIRM_COLOR', 'group': '▸ Colores', 'title': 'Bubble — Confirmed', 'type': 'color', 'value': '#0000FF33', 'default': '#0000FF33', 'tooltip': 'Color de la burbuja confirmada'}, {'key': '▸ Colores::Bubble — Broken', 'var': 'BB_BROKEN_COLOR', 'group': '▸ Colores', 'title': 'Bubble — Broken', 'type': 'color', 'value': '#80808019', 'default': '#80808019', 'tooltip': 'Color de la burbuja rota'}, {'key': '▸ Colores::Bubble — Línea 50%', 'var': 'BB_50_COLOR', 'group': '▸ Colores', 'title': 'Bubble — Línea 50%', 'type': 'color', 'value': '#FFFFFF7F', 'default': '#FFFFFF7F', 'tooltip': 'Color de la línea del 50% de la burbuja'}, {'key': '▸ Colores::Structure — ZZ Alcista', 'var': 'ST_ZZ_UP_COL', 'group': '▸ Colores', 'title': 'Structure — ZZ Alcista', 'type': 'color', 'value': '#008080CC', 'default': '#008080CC', 'tooltip': 'Color del ZigZag en tramos alcistas'}, {'key': '▸ Colores::Structure — ZZ Bajista', 'var': 'ST_ZZ_DN_COL', 'group': '▸ Colores', 'title': 'Structure — ZZ Bajista', 'type': 'color', 'value': '#FF0000CC', 'default': '#FF0000CC', 'tooltip': 'Color del ZigZag en tramos bajistas'}, {'key': '▸ Colores::Structure — Box Alcista', 'var': 'ST_UP_BOX_COL', 'group': '▸ Colores', 'title': 'Structure — Box Alcista', 'type': 'color', 'value': '#00808026', 'default': '#00808026', 'tooltip': 'Fondo de caja alcista (breakout al alza)'}, {'key': '▸ Colores::Structure — Box Bajista', 'var': 'ST_DN_BOX_COL', 'group': '▸ Colores', 'title': 'Structure — Box Bajista', 'type': 'color', 'value': '#FF000026', 'default': '#FF000026', 'tooltip': 'Fondo de caja bajista (breakout a la baja)'}, {'key': '▸ Colores::Structure — Borde Alcista', 'var': 'ST_UP_BRD_COL', 'group': '▸ Colores', 'title': 'Structure — Borde Alcista', 'type': 'color', 'value': '#00808099', 'default': '#00808099', 'tooltip': 'Borde de caja alcista'}, {'key': '▸ Colores::Structure — Borde Bajista', 'var': 'ST_DN_BRD_COL', 'group': '▸ Colores', 'title': 'Structure — Borde Bajista', 'type': 'color', 'value': '#FF000099', 'default': '#FF000099', 'tooltip': 'Borde de caja bajista'}, {'key': '▸ Colores::Structure — Label Alcista', 'var': 'ST_BULL_LBL_COL', 'group': '▸ Colores', 'title': 'Structure — Label Alcista', 'type': 'color', 'value': '#008080FF', 'default': '#008080FF', 'tooltip': 'Color de etiquetas HH/HL'}, {'key': '▸ Colores::Structure — Label Bajista', 'var': 'ST_BEAR_LBL_COL', 'group': '▸ Colores', 'title': 'Structure — Label Bajista', 'type': 'color', 'value': '#FF0000FF', 'default': '#FF0000FF', 'tooltip': 'Color de etiquetas LH/LL'}, {'key': '▸ Colores::Structure — Línea 50%', 'var': 'ST_50_COL', 'group': '▸ Colores', 'title': 'Structure — Línea 50%', 'type': 'color', 'value': '#FFFFFF7F', 'default': '#FFFFFF7F', 'tooltip': 'Color de la línea del 50% en cajas de estructura'}, {'key': '▸ Colores::Pivot — AB Activo', 'var': 'PV_AB_ACTIVE_COL', 'group': '▸ Colores', 'title': 'Pivot — AB Activo', 'type': 'color', 'value': '#FFA60066', 'default': '#FFA60066', 'tooltip': 'Color de línea AB mientras no ha sido rota'}, {'key': '▸ Colores::Pivot — AB Roto', 'var': 'PV_AB_BROKEN_COL', 'group': '▸ Colores', 'title': 'Pivot — AB Roto', 'type': 'color', 'value': '#80808066', 'default': '#80808066', 'tooltip': 'Color de línea AB una vez que el precio la rompe'}, {'key': '▸ Colores::Pivot — PB Borde', 'var': 'PV_PB_BRD_COL', 'group': '▸ Colores', 'title': 'Pivot — PB Borde', 'type': 'color', 'value': '#FFFF00B2', 'default': '#FFFF00B2', 'tooltip': 'Color del borde de las Pivot Boxes'}, {'key': '▸ Colores::Pivot — PB Fondo', 'var': 'PV_PB_BG_COL', 'group': '▸ Colores', 'title': 'Pivot — PB Fondo', 'type': 'color', 'value': '#FFFF0019', 'default': '#FFFF0019', 'tooltip': 'Color de fondo de las Pivot Boxes'}, {'key': '▸ Colores::Pivot — Raw Pivots', 'var': 'PV_RAW_COL', 'group': '▸ Colores', 'title': 'Pivot — Raw Pivots', 'type': 'color', 'value': '#FFFF00CC', 'default': '#FFFF00CC', 'tooltip': 'Color de los triángulos de pivots sin filtrar'}], 'styles': [{'key': 'BX_50_STYLE', 'name': 'Box 50 Style', 'type': 'string', 'value': 'dashed', 'default': 'dashed'}, {'key': 'BB_50_STYLE', 'name': 'Bubble 50 Style', 'type': 'string', 'value': 'dotted', 'default': 'dotted'}, {'key': 'ST_50_STYLE', 'name': 'Structure 50 Style', 'type': 'string', 'value': 'dashed', 'default': 'dashed'}, {'key': 'PV_AB_ACTIVE_STYLE', 'name': 'Pivot Ab Active Style', 'type': 'string', 'value': 'solid', 'default': 'solid'}, {'key': 'PV_AB_BROKEN_STYLE', 'name': 'Pivot Ab Broken Style', 'type': 'string', 'value': 'solid', 'default': 'solid'}]}

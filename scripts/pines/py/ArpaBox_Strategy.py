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


def isRejectionCandle(rt: PineRuntime, dir: int | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    DIR_UP = rt.state.get('DIR_UP')
    body = pine_math.abs(_sub(close, open))
    range_hl = _sub(high, low)
    if (range_hl == 0):
        return False
    else:
        bodyRatio = _div(body, range_hl)
        if (dir == DIR_UP):
            lowerWick = _sub(pine_math.min(open, close), low)
            return (_cmp(_div(lowerWick, range_hl), 0.5, '>') and _cmp(bodyRatio, 0.4, '<'))
        else:
            upperWick = _sub(high, pine_math.max(open, close))
            return (_cmp(_div(upperWick, range_hl), 0.5, '>') and _cmp(bodyRatio, 0.4, '<'))


def updateFibLevels(rt: PineRuntime):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    DIR_UP = rt.state.get('DIR_UP')
    bx_bottom = rt.state.get('bx_bottom')
    bx_dir = rt.state.get('bx_dir')
    bx_top = rt.state.get('bx_top')
    _h = _sub(bx_top, bx_bottom)
    _f50 = None
    _f618 = None
    _f764 = None
    if (bx_dir == DIR_UP):
        _f50 = _sub(bx_top, _mul(_h, 0.5))
        _f618 = _sub(bx_top, _mul(_h, 0.618))
        _f764 = _sub(bx_top, _mul(_h, 0.764))
    else:
        _f50 = _add(bx_bottom, _mul(_h, 0.5))
        _f618 = _add(bx_bottom, _mul(_h, 0.618))
        _f764 = _add(bx_bottom, _mul(_h, 0.764))
    return [_f50, _f618, _f764]


def calcQty(rt: PineRuntime, entryPrice: float | None, slPrice: float | None):
    open = rt.open; high = rt.high; low = rt.low; close = rt.close
    time = rt.time; bar_index = rt.bar_index
    i_riskPct = rt.state.get('i_riskPct')
    riskAmount = _mul(strategy.equity, _div(i_riskPct, 100.0))
    slDist = pine_math.abs(_sub(entryPrice, slPrice))
    return (_div(riskAmount, slDist) if _cmp(slDist, 0, '>') else None)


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
    if 'dailyTrades' not in rt.state:
        rt.state['dailyTrades'] = 0
    dailyTrades = rt.state['dailyTrades']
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
    if 'bx_fib50' not in rt.state:
        rt.state['bx_fib50'] = None
    bx_fib50 = rt.state['bx_fib50']
    if 'bx_fib618' not in rt.state:
        rt.state['bx_fib618'] = None
    bx_fib618 = rt.state['bx_fib618']
    if 'bx_fib764' not in rt.state:
        rt.state['bx_fib764'] = None
    bx_fib764 = rt.state['bx_fib764']
    if 'bx_fibLine50' not in rt.state:
        rt.state['bx_fibLine50'] = None
    bx_fibLine50 = rt.state['bx_fibLine50']
    if 'bx_fibLine618' not in rt.state:
        rt.state['bx_fibLine618'] = None
    bx_fibLine618 = rt.state['bx_fibLine618']
    if 'bx_fibLine764' not in rt.state:
        rt.state['bx_fibLine764'] = None
    bx_fibLine764 = rt.state['bx_fibLine764']
    if 'sig_pendingA' not in rt.state:
        rt.state['sig_pendingA'] = False
    sig_pendingA = rt.state['sig_pendingA']
    if 'sig_pendingB' not in rt.state:
        rt.state['sig_pendingB'] = False
    sig_pendingB = rt.state['sig_pendingB']
    if 'sig_entry' not in rt.state:
        rt.state['sig_entry'] = None
    sig_entry = rt.state['sig_entry']
    if 'sig_sl' not in rt.state:
        rt.state['sig_sl'] = None
    sig_sl = rt.state['sig_sl']
    if 'sig_dir' not in rt.state:
        rt.state['sig_dir'] = 0
    sig_dir = rt.state['sig_dir']
    if 'sig_entry618' not in rt.state:
        rt.state['sig_entry618'] = None
    sig_entry618 = rt.state['sig_entry618']
    if 'sig_entry764' not in rt.state:
        rt.state['sig_entry764'] = None
    sig_entry764 = rt.state['sig_entry764']
    if 'trade_entry' not in rt.state:
        rt.state['trade_entry'] = None
    trade_entry = rt.state['trade_entry']
    if 'trade_sl' not in rt.state:
        rt.state['trade_sl'] = None
    trade_sl = rt.state['trade_sl']

    GRP_BOX = '▸ Box Engine'
    rt.state['GRP_BOX'] = GRP_BOX
    i_bxLookback = rt.input_int(1, 'Swing Lookback', group=GRP_BOX, minval=1, maxval=20)
    rt.state['i_bxLookback'] = i_bxLookback
    i_bxConfirmRatio = rt.input_float(0.5, 'Confirm Ratio', group=GRP_BOX, minval=0.1, maxval=0.9, step=0.05)
    rt.state['i_bxConfirmRatio'] = i_bxConfirmRatio
    GRP_SIG = '▸ Signals'
    rt.state['GRP_SIG'] = GRP_SIG
    i_sigA = rt.input_bool(True, 'Signal A — 50% Retracement', group=GRP_SIG, tooltip='Entry when price retraces to 50% of confirmed box with rejection')
    rt.state['i_sigA'] = i_sigA
    i_sigB = rt.input_bool(True, 'Signal B — Breakout + MA500', group=GRP_SIG, tooltip='Entry on box extreme breakout + MA500 cross')
    rt.state['i_sigB'] = i_sigB
    i_fragmented = rt.input_bool(False, 'Fragmented Entries (Fib)', group=GRP_SIG, tooltip='Splits entry into 3 orders: 0.5, 0.618, 0.764')
    rt.state['i_fragmented'] = i_fragmented
    GRP_FIL = '▸ Filters'
    rt.state['GRP_FIL'] = GRP_FIL
    i_useMaFilter = rt.input_bool(True, 'MA500 Filter', group=GRP_FIL)
    rt.state['i_useMaFilter'] = i_useMaFilter
    i_maLength = rt.input_int(500, 'MA Length', group=GRP_FIL, minval=50)
    rt.state['i_maLength'] = i_maLength
    i_useSession = rt.input_bool(False, 'Session Filter', group=GRP_FIL, tooltip='Only trade during London (09-10 UTC) and NY (15:30-16:30 UTC)')
    rt.state['i_useSession'] = i_useSession
    i_sessionLon = rt.input_session('0900-1000', 'London Session', group=GRP_FIL)
    rt.state['i_sessionLon'] = i_sessionLon
    i_sessionNY = rt.input_session('1530-1630', 'New York Session', group=GRP_FIL)
    rt.state['i_sessionNY'] = i_sessionNY
    GRP_RISK = '▸ Risk Management'
    rt.state['GRP_RISK'] = GRP_RISK
    i_riskPct = rt.input_float(1.0, 'Risk % per trade', group=GRP_RISK, minval=0.1, maxval=5.0, step=0.1)
    rt.state['i_riskPct'] = i_riskPct
    i_useBE = rt.input_bool(True, 'Move SL to Breakeven', group=GRP_RISK, tooltip='Move SL to entry when P&L > 0')
    rt.state['i_useBE'] = i_useBE
    i_useTrail = rt.input_bool(True, 'Box Trailing', group=GRP_RISK, tooltip='Trail SL to extreme of new confirmed box')
    rt.state['i_useTrail'] = i_useTrail
    i_maxTrades = rt.input_int(3, 'Max trades/day', group=GRP_RISK, minval=1, maxval=10)
    rt.state['i_maxTrades'] = i_maxTrades
    GRP_VIS = '▸ Visual'
    rt.state['GRP_VIS'] = GRP_VIS
    i_showBoxes = rt.input_bool(True, 'Show Boxes', group=GRP_VIS)
    rt.state['i_showBoxes'] = i_showBoxes
    i_showMA = rt.input_bool(True, 'Show MA500', group=GRP_VIS)
    rt.state['i_showMA'] = i_showMA
    i_showFib = rt.input_bool(True, 'Show Fib Levels', group=GRP_VIS)
    rt.state['i_showFib'] = i_showFib
    ma500 = ta.sma(close, i_maLength)
    rt.state['ma500'] = ma500
    maFilter = ((not i_useMaFilter) or (1 if _cmp(close, ma500, '>') else (_neg(1) if _cmp(close, ma500, '<') else 0)))
    rt.state['maFilter'] = maFilter
    maBullish = ((not i_useMaFilter) or _cmp(close, ma500, '>'))
    rt.state['maBullish'] = maBullish
    maBearish = ((not i_useMaFilter) or _cmp(close, ma500, '<'))
    rt.state['maBearish'] = maBearish
    inLondon = rt.time_func(timeframe.period, i_sessionLon, 'UTC')
    rt.state['inLondon'] = inLondon
    inNY = rt.time_func(timeframe.period, i_sessionNY, 'UTC')
    rt.state['inNY'] = inNY
    inSession = ((not i_useSession) or (_cmp(inLondon, 0, '>') or _cmp(inNY, 0, '>')))
    rt.state['inSession'] = inSession
    isNewDay = (rt.ta_change(rt.time_func('D')) != 0)
    rt.state['isNewDay'] = isNewDay
    if isNewDay:
        dailyTrades = 0
    canTrade = _cmp(dailyTrades, i_maxTrades, '<')
    rt.state['canTrade'] = canTrade
    if barstate.isconfirmed:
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
        elif (bx_phase == PHASE_CONFIRMED):
            if (bx_dir == DIR_UP):
                if (na(bx_retrace) or _cmp(low, bx_retrace, '<')):
                    bx_retrace = low
                    bx_retraceIdx = time
            else:
                if (na(bx_retrace) or _cmp(high, bx_retrace, '>')):
                    bx_retrace = high
                    bx_retraceIdx = time
            if (((i_sigA and (strategy.position_size == 0)) and canTrade) and inSession):
                f50, f618, f764 = updateFibLevels(rt)
                bx_fib50 = f50
                bx_fib618 = f618
                bx_fib764 = f764
                if ((bx_dir == DIR_UP) and maBullish):
                    touchedZone = (_cmp(low, f50, '<=') and _cmp(close, f50, '>'))
                    rejected = (isRejectionCandle(rt, DIR_UP) or (_cmp(close, open, '>') and _cmp(close, f50, '>')))
                    if (touchedZone and rejected):
                        sig_pendingA = True
                        sig_dir = DIR_UP
                        if i_fragmented:
                            sig_entry = f50
                            sig_entry618 = f618
                            sig_entry764 = f764
                        else:
                            sig_entry = f50
                        sig_sl = bx_bottom
                elif ((bx_dir == DIR_DOWN) and maBearish):
                    touchedZone = (_cmp(high, f50, '>=') and _cmp(close, f50, '<'))
                    rejected = (isRejectionCandle(rt, DIR_DOWN) or (_cmp(close, open, '<') and _cmp(close, f50, '<')))
                    if (touchedZone and rejected):
                        sig_pendingA = True
                        sig_dir = DIR_DOWN
                        if i_fragmented:
                            sig_entry = f50
                            sig_entry618 = f618
                            sig_entry764 = f764
                        else:
                            sig_entry = f50
                        sig_sl = bx_top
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
            if ((((i_sigB and (bxBreak == 1)) and (strategy.position_size == 0)) and canTrade) and inSession):
                if ((bx_dir == DIR_UP) and maBullish):
                    sig_pendingB = True
                    sig_dir = DIR_UP
                    sig_entry = close
                    sig_sl = bx_bottom
                elif ((bx_dir == DIR_DOWN) and maBearish):
                    sig_pendingB = True
                    sig_dir = DIR_DOWN
                    sig_entry = close
                    sig_sl = bx_top
            if (bxBreak != 0):
                sig_pendingA = False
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
                if (not na(bx_boxDraw)):
                    rt.box_set_bgcolor(bx_boxDraw, color.new(color.gray, 80))
                    rt.box_set_border_color(bx_boxDraw, color.new(color.gray, 40))
                bx_boxDraw = None
                bx_midLine = None
                rt.line_delete(bx_fibLine50)
                rt.line_delete(bx_fibLine618)
                rt.line_delete(bx_fibLine764)
                bx_fibLine50 = None
                bx_fibLine618 = None
                bx_fibLine764 = None
        if (sig_pendingA and (not na(bx_fib764))):
            if ((sig_dir == DIR_UP) and _cmp(close, bx_fib764, '<')):
                sig_pendingA = False
            elif ((sig_dir == DIR_DOWN) and _cmp(close, bx_fib764, '>')):
                sig_pendingA = False
    if (sig_pendingA and barstate.isconfirmed):
        qty = calcQty(rt, sig_entry, sig_sl)
        if ((not na(qty)) and _cmp(qty, 0, '>')):
            if (sig_dir == DIR_UP):
                if i_fragmented:
                    qty3 = _div(qty, 3)
                    strategy.entry('SigA_50', strategy.long, qty=qty3, limit=sig_entry)
                    strategy.entry('SigA_618', strategy.long, qty=qty3, limit=sig_entry618)
                    strategy.entry('SigA_764', strategy.long, qty=qty3, limit=sig_entry764)
                else:
                    strategy.entry('SigA', strategy.long, qty=qty)
                trade_entry = sig_entry
                trade_sl = sig_sl
                strategy.exit('SL_A', from_entry=('SigA_50' if i_fragmented else 'SigA'), stop=sig_sl)
                if i_fragmented:
                    strategy.exit('SL_A618', from_entry='SigA_618', stop=sig_sl)
                    strategy.exit('SL_A764', from_entry='SigA_764', stop=sig_sl)
            else:
                if i_fragmented:
                    qty3 = _div(qty, 3)
                    strategy.entry('SigA_50', strategy.short, qty=qty3, limit=sig_entry)
                    strategy.entry('SigA_618', strategy.short, qty=qty3, limit=sig_entry618)
                    strategy.entry('SigA_764', strategy.short, qty=qty3, limit=sig_entry764)
                else:
                    strategy.entry('SigA', strategy.short, qty=qty)
                trade_entry = sig_entry
                trade_sl = sig_sl
                strategy.exit('SL_A', from_entry=('SigA_50' if i_fragmented else 'SigA'), stop=sig_sl)
                if i_fragmented:
                    strategy.exit('SL_A618', from_entry='SigA_618', stop=sig_sl)
                    strategy.exit('SL_A764', from_entry='SigA_764', stop=sig_sl)
            dailyTrades += 1
            sig_pendingA = False
    if (sig_pendingB and barstate.isconfirmed):
        qty = calcQty(rt, sig_entry, sig_sl)
        if ((not na(qty)) and _cmp(qty, 0, '>')):
            if (sig_dir == DIR_UP):
                strategy.entry('SigB', strategy.long, qty=qty)
                trade_entry = sig_entry
                trade_sl = sig_sl
                strategy.exit('SL_B', from_entry='SigB', stop=sig_sl)
            else:
                strategy.entry('SigB', strategy.short, qty=qty)
                trade_entry = sig_entry
                trade_sl = sig_sl
                strategy.exit('SL_B', from_entry='SigB', stop=sig_sl)
            dailyTrades += 1
            sig_pendingB = False
    if (strategy.position_size != 0):
        if (i_useBE and (not na(trade_entry))):
            if ((_cmp(strategy.position_size, 0, '>') and _cmp(close, trade_entry, '>')) and _cmp(trade_sl, trade_entry, '<')):
                trade_sl = trade_entry
                strategy.exit('SL_BE', stop=trade_entry)
            elif ((_cmp(strategy.position_size, 0, '<') and _cmp(close, trade_entry, '<')) and _cmp(trade_sl, trade_entry, '>')):
                trade_sl = trade_entry
                strategy.exit('SL_BE', stop=trade_entry)
        if (i_useTrail and (bx_phase == PHASE_CONFIRMED)):
            if (_cmp(strategy.position_size, 0, '>') and _cmp(bx_bottom, trade_sl, '>')):
                trade_sl = bx_bottom
                strategy.exit('SL_Trail', stop=bx_bottom)
            elif (_cmp(strategy.position_size, 0, '<') and _cmp(bx_top, trade_sl, '<')):
                trade_sl = bx_top
                strategy.exit('SL_Trail', stop=bx_top)
    if (strategy.position_size == 0):
        trade_entry = None
        trade_sl = None
    if (i_showBoxes and (bx_phase != PHASE_NONE)):
        bxCol = (color.new(color.purple, 75) if (bx_phase == PHASE_BUILDING) else color.new(color.blue, 70))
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
            bx_midLine = rt.line_new(bx_startIdx, bxMid, time, bxMid, color=color.new(color.yellow, 30), style=line_mod.style_dashed, width=1, xloc=rt.xloc.bar_time)
    if (i_showFib and (bx_phase == PHASE_CONFIRMED)):
        f50, f618, f764 = updateFibLevels(rt)
        fibCol = color.new(color.orange, 40)
        if (not na(bx_fibLine50)):
            rt.line_set_xy1(bx_fibLine50, bx_startIdx, f50)
            rt.line_set_xy2(bx_fibLine50, time, f50)
            rt.line_set_xy1(bx_fibLine618, bx_startIdx, f618)
            rt.line_set_xy2(bx_fibLine618, time, f618)
            rt.line_set_xy1(bx_fibLine764, bx_startIdx, f764)
            rt.line_set_xy2(bx_fibLine764, time, f764)
        else:
            bx_fibLine50 = rt.line_new(bx_startIdx, f50, time, f50, color=fibCol, style=line_mod.style_dotted, width=1, xloc=rt.xloc.bar_time)
            bx_fibLine618 = rt.line_new(bx_startIdx, f618, time, f618, color=fibCol, style=line_mod.style_dotted, width=1, xloc=rt.xloc.bar_time)
            bx_fibLine764 = rt.line_new(bx_startIdx, f764, time, f764, color=fibCol, style=line_mod.style_dotted, width=1, xloc=rt.xloc.bar_time)
    if ((bx_phase != PHASE_NONE) and (not na(bx_boxDraw))):
        bxLiveTop = (pine_math.max(bx_top, high) if (bx_dir == DIR_UP) else bx_top)
        bxLiveBottom = (pine_math.min(bx_bottom, low) if (bx_dir == DIR_DOWN) else bx_bottom)
        rt.box_set_right(bx_boxDraw, time)
        rt.box_set_top(bx_boxDraw, bxLiveTop)
        rt.box_set_bottom(bx_boxDraw, bxLiveBottom)
        if (not na(bx_midLine)):
            bxLiveMid = _add(bxLiveBottom, _mul(_sub(bxLiveTop, bxLiveBottom), 0.5))
            rt.line_set_xy1(bx_midLine, bx_startIdx, bxLiveMid)
            rt.line_set_xy2(bx_midLine, time, bxLiveMid)
    rt.plot((ma500 if i_showMA else None), 'MA500', color=color.new('#ffffff', 0), linewidth=4)
    rt.plotshape((sig_pendingA and (sig_dir == DIR_UP)), 'Sig A Long', location=rt.location.belowbar, style=rt.shape.labelup, color=color.new(color.teal, 20), text='A', textcolor=color.white, size=rt.size.small)
    rt.plotshape((sig_pendingA and (sig_dir == DIR_DOWN)), 'Sig A Short', location=rt.location.abovebar, style=rt.shape.labeldown, color=color.new(color.red, 20), text='A', textcolor=color.white, size=rt.size.small)
    rt.plotshape((sig_pendingB and (sig_dir == DIR_UP)), 'Sig B Long', location=rt.location.belowbar, style=rt.shape.labelup, color=color.new(color.teal, 40), text='B', textcolor=color.white, size=rt.size.small)
    rt.plotshape((sig_pendingB and (sig_dir == DIR_DOWN)), 'Sig B Short', location=rt.location.abovebar, style=rt.shape.labeldown, color=color.new(color.red, 40), text='B', textcolor=color.white, size=rt.size.small)

    rt.state['PHASE_NONE'] = PHASE_NONE
    rt.state['PHASE_BUILDING'] = PHASE_BUILDING
    rt.state['PHASE_CONFIRMED'] = PHASE_CONFIRMED
    rt.state['DIR_UP'] = DIR_UP
    rt.state['DIR_DOWN'] = DIR_DOWN
    rt.state['dailyTrades'] = dailyTrades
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
    rt.state['bx_fib50'] = bx_fib50
    rt.state['bx_fib618'] = bx_fib618
    rt.state['bx_fib764'] = bx_fib764
    rt.state['bx_fibLine50'] = bx_fibLine50
    rt.state['bx_fibLine618'] = bx_fibLine618
    rt.state['bx_fibLine764'] = bx_fibLine764
    rt.state['sig_pendingA'] = sig_pendingA
    rt.state['sig_pendingB'] = sig_pendingB
    rt.state['sig_entry'] = sig_entry
    rt.state['sig_sl'] = sig_sl
    rt.state['sig_dir'] = sig_dir
    rt.state['sig_entry618'] = sig_entry618
    rt.state['sig_entry764'] = sig_entry764
    rt.state['trade_entry'] = trade_entry
    rt.state['trade_sl'] = trade_sl

PINE_SETTINGS = {'indicator': 'Arpa Box Strategy v1', 'inputs': [{'key': '▸ Box Engine::Swing Lookback', 'var': 'i_bxLookback', 'group': '▸ Box Engine', 'title': 'Swing Lookback', 'type': 'int', 'value': 1, 'default': 1, 'min': 1, 'max': 20}, {'key': '▸ Box Engine::Confirm Ratio', 'var': 'i_bxConfirmRatio', 'group': '▸ Box Engine', 'title': 'Confirm Ratio', 'type': 'float', 'value': 0.5, 'default': 0.5, 'min': 0.1, 'max': 0.9, 'step': 0.05}, {'key': '▸ Signals::Signal A — 50% Retracement', 'var': 'i_sigA', 'group': '▸ Signals', 'title': 'Signal A — 50% Retracement', 'type': 'bool', 'value': True, 'default': True, 'tooltip': 'Entry when price retraces to 50% of confirmed box with rejection'}, {'key': '▸ Signals::Signal B — Breakout + MA500', 'var': 'i_sigB', 'group': '▸ Signals', 'title': 'Signal B — Breakout + MA500', 'type': 'bool', 'value': True, 'default': True, 'tooltip': 'Entry on box extreme breakout + MA500 cross'}, {'key': '▸ Signals::Fragmented Entries (Fib)', 'var': 'i_fragmented', 'group': '▸ Signals', 'title': 'Fragmented Entries (Fib)', 'type': 'bool', 'value': False, 'default': False, 'tooltip': 'Splits entry into 3 orders: 0.5, 0.618, 0.764'}, {'key': '▸ Filters::MA500 Filter', 'var': 'i_useMaFilter', 'group': '▸ Filters', 'title': 'MA500 Filter', 'type': 'bool', 'value': True, 'default': True}, {'key': '▸ Filters::MA Length', 'var': 'i_maLength', 'group': '▸ Filters', 'title': 'MA Length', 'type': 'int', 'value': 500, 'default': 500, 'min': 50}, {'key': '▸ Filters::Session Filter', 'var': 'i_useSession', 'group': '▸ Filters', 'title': 'Session Filter', 'type': 'bool', 'value': False, 'default': False, 'tooltip': 'Only trade during London (09-10 UTC) and NY (15:30-16:30 UTC)'}, {'key': '▸ Filters::London Session', 'var': 'i_sessionLon', 'group': '▸ Filters', 'title': 'London Session', 'type': 'session', 'value': '0900-1000', 'default': '0900-1000'}, {'key': '▸ Filters::New York Session', 'var': 'i_sessionNY', 'group': '▸ Filters', 'title': 'New York Session', 'type': 'session', 'value': '1530-1630', 'default': '1530-1630'}, {'key': '▸ Risk Management::Risk % per trade', 'var': 'i_riskPct', 'group': '▸ Risk Management', 'title': 'Risk % per trade', 'type': 'float', 'value': 1.0, 'default': 1.0, 'min': 0.1, 'max': 5.0, 'step': 0.1}, {'key': '▸ Risk Management::Move SL to Breakeven', 'var': 'i_useBE', 'group': '▸ Risk Management', 'title': 'Move SL to Breakeven', 'type': 'bool', 'value': True, 'default': True, 'tooltip': 'Move SL to entry when P&L > 0'}, {'key': '▸ Risk Management::Box Trailing', 'var': 'i_useTrail', 'group': '▸ Risk Management', 'title': 'Box Trailing', 'type': 'bool', 'value': True, 'default': True, 'tooltip': 'Trail SL to extreme of new confirmed box'}, {'key': '▸ Risk Management::Max trades/day', 'var': 'i_maxTrades', 'group': '▸ Risk Management', 'title': 'Max trades/day', 'type': 'int', 'value': 3, 'default': 3, 'min': 1, 'max': 10}, {'key': '▸ Visual::Show Boxes', 'var': 'i_showBoxes', 'group': '▸ Visual', 'title': 'Show Boxes', 'type': 'bool', 'value': True, 'default': True}, {'key': '▸ Visual::Show MA500', 'var': 'i_showMA', 'group': '▸ Visual', 'title': 'Show MA500', 'type': 'bool', 'value': True, 'default': True}, {'key': '▸ Visual::Show Fib Levels', 'var': 'i_showFib', 'group': '▸ Visual', 'title': 'Show Fib Levels', 'type': 'bool', 'value': True, 'default': True}], 'styles': []}

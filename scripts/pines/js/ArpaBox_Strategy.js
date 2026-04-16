var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// ArpaBox_Strategy.ts
var ArpaBox_Strategy_exports = {};
__export(ArpaBox_Strategy_exports, {
  PINE_SETTINGS: () => PINE_SETTINGS,
  pineMain: () => pineMain
});
module.exports = __toCommonJS(ArpaBox_Strategy_exports);
var import_pine_runtime = require("./pine-runtime");
function isSwingLow(rt, lb) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let result = false;
  if ((0, import_pine_runtime._cmp)(bar_index, (0, import_pine_runtime._mul)(lb, 2), ">=")) {
    let pivotLow = rt.seriesGet(low, lb);
    let isLowest = true;
    const _start = (0, import_pine_runtime._toNum)(0), _end = (0, import_pine_runtime._toNum)((0, import_pine_runtime._mul)(lb, 2));
    for (let j = _start; _start <= _end ? j <= _end : j >= _end; j += _start <= _end ? 1 : -1) {
      if ((0, import_pine_runtime._cmp)(rt.seriesGet(low, j), pivotLow, "<")) {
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
  if ((0, import_pine_runtime._cmp)(bar_index, (0, import_pine_runtime._mul)(lb, 2), ">=")) {
    let pivotHigh = rt.seriesGet(high, lb);
    let isHighest = true;
    const _start = (0, import_pine_runtime._toNum)(0), _end = (0, import_pine_runtime._toNum)((0, import_pine_runtime._mul)(lb, 2));
    for (let j = _start; _start <= _end ? j <= _end : j >= _end; j += _start <= _end ? 1 : -1) {
      if ((0, import_pine_runtime._cmp)(rt.seriesGet(high, j), pivotHigh, ">")) {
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
  let DIR_UP = rt.state["DIR_UP"];
  let h = (0, import_pine_runtime._sub)(bTop, bBottom);
  return dir === DIR_UP ? (0, import_pine_runtime._sub)(bTop, (0, import_pine_runtime._mul)(h, ratio)) : (0, import_pine_runtime._add)(bBottom, (0, import_pine_runtime._mul)(h, ratio));
}
function isRejectionCandle(rt, dir) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let DIR_UP = rt.state["DIR_UP"];
  let body = import_pine_runtime.pineMath.abs((0, import_pine_runtime._sub)(close, open));
  let range_hl = (0, import_pine_runtime._sub)(high, low);
  if (range_hl === 0) {
    return false;
  } else {
    let bodyRatio = (0, import_pine_runtime._div)(body, range_hl);
    if (dir === DIR_UP) {
      let lowerWick = (0, import_pine_runtime._sub)(import_pine_runtime.pineMath.min(open, close), low);
      return (0, import_pine_runtime._cmp)((0, import_pine_runtime._div)(lowerWick, range_hl), 0.5, ">") && (0, import_pine_runtime._cmp)(bodyRatio, 0.4, "<");
    } else {
      let upperWick = (0, import_pine_runtime._sub)(high, import_pine_runtime.pineMath.max(open, close));
      return (0, import_pine_runtime._cmp)((0, import_pine_runtime._div)(upperWick, range_hl), 0.5, ">") && (0, import_pine_runtime._cmp)(bodyRatio, 0.4, "<");
    }
  }
}
function updateFibLevels(rt) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let DIR_UP = rt.state["DIR_UP"];
  let bx_bottom = rt.state["bx_bottom"];
  let bx_dir = rt.state["bx_dir"];
  let bx_top = rt.state["bx_top"];
  let _h = (0, import_pine_runtime._sub)(bx_top, bx_bottom);
  let _f50 = null;
  let _f618 = null;
  let _f764 = null;
  if (bx_dir === DIR_UP) {
    _f50 = (0, import_pine_runtime._sub)(bx_top, (0, import_pine_runtime._mul)(_h, 0.5));
    _f618 = (0, import_pine_runtime._sub)(bx_top, (0, import_pine_runtime._mul)(_h, 0.618));
    _f764 = (0, import_pine_runtime._sub)(bx_top, (0, import_pine_runtime._mul)(_h, 0.764));
  } else {
    _f50 = (0, import_pine_runtime._add)(bx_bottom, (0, import_pine_runtime._mul)(_h, 0.5));
    _f618 = (0, import_pine_runtime._add)(bx_bottom, (0, import_pine_runtime._mul)(_h, 0.618));
    _f764 = (0, import_pine_runtime._add)(bx_bottom, (0, import_pine_runtime._mul)(_h, 0.764));
  }
  return [_f50, _f618, _f764];
}
function calcQty(rt, entryPrice, slPrice) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let i_riskPct = rt.state["i_riskPct"];
  let riskAmount = (0, import_pine_runtime._mul)(rt.strategy.equity, (0, import_pine_runtime._div)(i_riskPct, 100));
  let slDist = import_pine_runtime.pineMath.abs((0, import_pine_runtime._sub)(entryPrice, slPrice));
  return (0, import_pine_runtime._cmp)(slDist, 0, ">") ? (0, import_pine_runtime._div)(riskAmount, slDist) : null;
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
  if (rt.state["PHASE_NONE"] === void 0) {
    rt.state["PHASE_NONE"] = 0;
  }
  let PHASE_NONE = rt.state["PHASE_NONE"];
  if (rt.state["PHASE_BUILDING"] === void 0) {
    rt.state["PHASE_BUILDING"] = 1;
  }
  let PHASE_BUILDING = rt.state["PHASE_BUILDING"];
  if (rt.state["PHASE_CONFIRMED"] === void 0) {
    rt.state["PHASE_CONFIRMED"] = 2;
  }
  let PHASE_CONFIRMED = rt.state["PHASE_CONFIRMED"];
  if (rt.state["DIR_UP"] === void 0) {
    rt.state["DIR_UP"] = 1;
  }
  let DIR_UP = rt.state["DIR_UP"];
  if (rt.state["DIR_DOWN"] === void 0) {
    rt.state["DIR_DOWN"] = (0, import_pine_runtime._neg)(1);
  }
  let DIR_DOWN = rt.state["DIR_DOWN"];
  if (rt.state["dailyTrades"] === void 0) {
    rt.state["dailyTrades"] = 0;
  }
  let dailyTrades = rt.state["dailyTrades"];
  if (rt.state["bx_phase"] === void 0) {
    rt.state["bx_phase"] = PHASE_NONE;
  }
  let bx_phase = rt.state["bx_phase"];
  if (rt.state["bx_dir"] === void 0) {
    rt.state["bx_dir"] = 0;
  }
  let bx_dir = rt.state["bx_dir"];
  if (rt.state["bx_top"] === void 0) {
    rt.state["bx_top"] = null;
  }
  let bx_top = rt.state["bx_top"];
  if (rt.state["bx_bottom"] === void 0) {
    rt.state["bx_bottom"] = null;
  }
  let bx_bottom = rt.state["bx_bottom"];
  if (rt.state["bx_anchor"] === void 0) {
    rt.state["bx_anchor"] = null;
  }
  let bx_anchor = rt.state["bx_anchor"];
  if (rt.state["bx_extreme"] === void 0) {
    rt.state["bx_extreme"] = null;
  }
  let bx_extreme = rt.state["bx_extreme"];
  if (rt.state["bx_extremeIdx"] === void 0) {
    rt.state["bx_extremeIdx"] = null;
  }
  let bx_extremeIdx = rt.state["bx_extremeIdx"];
  if (rt.state["bx_confirmLvl"] === void 0) {
    rt.state["bx_confirmLvl"] = null;
  }
  let bx_confirmLvl = rt.state["bx_confirmLvl"];
  if (rt.state["bx_retrace"] === void 0) {
    rt.state["bx_retrace"] = null;
  }
  let bx_retrace = rt.state["bx_retrace"];
  if (rt.state["bx_retraceIdx"] === void 0) {
    rt.state["bx_retraceIdx"] = null;
  }
  let bx_retraceIdx = rt.state["bx_retraceIdx"];
  if (rt.state["bx_startIdx"] === void 0) {
    rt.state["bx_startIdx"] = null;
  }
  let bx_startIdx = rt.state["bx_startIdx"];
  if (rt.state["bx_barsSince"] === void 0) {
    rt.state["bx_barsSince"] = 0;
  }
  let bx_barsSince = rt.state["bx_barsSince"];
  if (rt.state["bx_locked"] === void 0) {
    rt.state["bx_locked"] = false;
  }
  let bx_locked = rt.state["bx_locked"];
  if (rt.state["bx_boxDraw"] === void 0) {
    rt.state["bx_boxDraw"] = null;
  }
  let bx_boxDraw = rt.state["bx_boxDraw"];
  if (rt.state["bx_midLine"] === void 0) {
    rt.state["bx_midLine"] = null;
  }
  let bx_midLine = rt.state["bx_midLine"];
  if (rt.state["bx_fib50"] === void 0) {
    rt.state["bx_fib50"] = null;
  }
  let bx_fib50 = rt.state["bx_fib50"];
  if (rt.state["bx_fib618"] === void 0) {
    rt.state["bx_fib618"] = null;
  }
  let bx_fib618 = rt.state["bx_fib618"];
  if (rt.state["bx_fib764"] === void 0) {
    rt.state["bx_fib764"] = null;
  }
  let bx_fib764 = rt.state["bx_fib764"];
  if (rt.state["bx_fibLine50"] === void 0) {
    rt.state["bx_fibLine50"] = null;
  }
  let bx_fibLine50 = rt.state["bx_fibLine50"];
  if (rt.state["bx_fibLine618"] === void 0) {
    rt.state["bx_fibLine618"] = null;
  }
  let bx_fibLine618 = rt.state["bx_fibLine618"];
  if (rt.state["bx_fibLine764"] === void 0) {
    rt.state["bx_fibLine764"] = null;
  }
  let bx_fibLine764 = rt.state["bx_fibLine764"];
  if (rt.state["sig_pendingA"] === void 0) {
    rt.state["sig_pendingA"] = false;
  }
  let sig_pendingA = rt.state["sig_pendingA"];
  if (rt.state["sig_pendingB"] === void 0) {
    rt.state["sig_pendingB"] = false;
  }
  let sig_pendingB = rt.state["sig_pendingB"];
  if (rt.state["sig_entry"] === void 0) {
    rt.state["sig_entry"] = null;
  }
  let sig_entry = rt.state["sig_entry"];
  if (rt.state["sig_sl"] === void 0) {
    rt.state["sig_sl"] = null;
  }
  let sig_sl = rt.state["sig_sl"];
  if (rt.state["sig_dir"] === void 0) {
    rt.state["sig_dir"] = 0;
  }
  let sig_dir = rt.state["sig_dir"];
  if (rt.state["sig_entry618"] === void 0) {
    rt.state["sig_entry618"] = null;
  }
  let sig_entry618 = rt.state["sig_entry618"];
  if (rt.state["sig_entry764"] === void 0) {
    rt.state["sig_entry764"] = null;
  }
  let sig_entry764 = rt.state["sig_entry764"];
  if (rt.state["trade_entry"] === void 0) {
    rt.state["trade_entry"] = null;
  }
  let trade_entry = rt.state["trade_entry"];
  if (rt.state["trade_sl"] === void 0) {
    rt.state["trade_sl"] = null;
  }
  let trade_sl = rt.state["trade_sl"];
  let GRP_BOX = "\u25B8 Box Engine";
  rt.state["GRP_BOX"] = GRP_BOX;
  let i_bxLookback = rt.inputInt(
    1,
    "Swing Lookback",
    /*group*/
    GRP_BOX,
    /*minval*/
    1,
    /*maxval*/
    20
  );
  rt.state["i_bxLookback"] = i_bxLookback;
  let i_bxConfirmRatio = rt.inputFloat(
    0.5,
    "Confirm Ratio",
    /*group*/
    GRP_BOX,
    /*minval*/
    0.1,
    /*maxval*/
    0.9,
    /*step*/
    0.05
  );
  rt.state["i_bxConfirmRatio"] = i_bxConfirmRatio;
  let GRP_SIG = "\u25B8 Signals";
  rt.state["GRP_SIG"] = GRP_SIG;
  let i_sigA = rt.inputBool(
    true,
    "Signal A \u2014 50% Retracement",
    /*group*/
    GRP_SIG,
    /*tooltip*/
    "Entry when price retraces to 50% of confirmed box with rejection"
  );
  rt.state["i_sigA"] = i_sigA;
  let i_sigB = rt.inputBool(
    true,
    "Signal B \u2014 Breakout + MA500",
    /*group*/
    GRP_SIG,
    /*tooltip*/
    "Entry on box extreme breakout + MA500 cross"
  );
  rt.state["i_sigB"] = i_sigB;
  let i_fragmented = rt.inputBool(
    false,
    "Fragmented Entries (Fib)",
    /*group*/
    GRP_SIG,
    /*tooltip*/
    "Splits entry into 3 orders: 0.5, 0.618, 0.764"
  );
  rt.state["i_fragmented"] = i_fragmented;
  let GRP_FIL = "\u25B8 Filters";
  rt.state["GRP_FIL"] = GRP_FIL;
  let i_useMaFilter = rt.inputBool(
    true,
    "MA500 Filter",
    /*group*/
    GRP_FIL
  );
  rt.state["i_useMaFilter"] = i_useMaFilter;
  let i_maLength = rt.inputInt(
    500,
    "MA Length",
    /*group*/
    GRP_FIL,
    /*minval*/
    50
  );
  rt.state["i_maLength"] = i_maLength;
  let i_useSession = rt.inputBool(
    false,
    "Session Filter",
    /*group*/
    GRP_FIL,
    /*tooltip*/
    "Only trade during London (09-10 UTC) and NY (15:30-16:30 UTC)"
  );
  rt.state["i_useSession"] = i_useSession;
  let i_sessionLon = rt.inputSession(
    "0900-1000",
    "London Session",
    /*group*/
    GRP_FIL
  );
  rt.state["i_sessionLon"] = i_sessionLon;
  let i_sessionNY = rt.inputSession(
    "1530-1630",
    "New York Session",
    /*group*/
    GRP_FIL
  );
  rt.state["i_sessionNY"] = i_sessionNY;
  let GRP_RISK = "\u25B8 Risk Management";
  rt.state["GRP_RISK"] = GRP_RISK;
  let i_riskPct = rt.inputFloat(
    1,
    "Risk % per trade",
    /*group*/
    GRP_RISK,
    /*minval*/
    0.1,
    /*maxval*/
    5,
    /*step*/
    0.1
  );
  rt.state["i_riskPct"] = i_riskPct;
  let i_useBE = rt.inputBool(
    true,
    "Move SL to Breakeven",
    /*group*/
    GRP_RISK,
    /*tooltip*/
    "Move SL to entry when P&L > 0"
  );
  rt.state["i_useBE"] = i_useBE;
  let i_useTrail = rt.inputBool(
    true,
    "Box Trailing",
    /*group*/
    GRP_RISK,
    /*tooltip*/
    "Trail SL to extreme of new confirmed box"
  );
  rt.state["i_useTrail"] = i_useTrail;
  let i_maxTrades = rt.inputInt(
    3,
    "Max trades/day",
    /*group*/
    GRP_RISK,
    /*minval*/
    1,
    /*maxval*/
    10
  );
  rt.state["i_maxTrades"] = i_maxTrades;
  let GRP_VIS = "\u25B8 Visual";
  rt.state["GRP_VIS"] = GRP_VIS;
  let i_showBoxes = rt.inputBool(
    true,
    "Show Boxes",
    /*group*/
    GRP_VIS
  );
  rt.state["i_showBoxes"] = i_showBoxes;
  let i_showMA = rt.inputBool(
    true,
    "Show MA500",
    /*group*/
    GRP_VIS
  );
  rt.state["i_showMA"] = i_showMA;
  let i_showFib = rt.inputBool(
    true,
    "Show Fib Levels",
    /*group*/
    GRP_VIS
  );
  rt.state["i_showFib"] = i_showFib;
  let ma500 = import_pine_runtime.ta.sma(close, i_maLength);
  rt.state["ma500"] = ma500;
  let maFilter = !i_useMaFilter || ((0, import_pine_runtime._cmp)(close, ma500, ">") ? 1 : (0, import_pine_runtime._cmp)(close, ma500, "<") ? (0, import_pine_runtime._neg)(1) : 0);
  rt.state["maFilter"] = maFilter;
  let maBullish = !i_useMaFilter || (0, import_pine_runtime._cmp)(close, ma500, ">");
  rt.state["maBullish"] = maBullish;
  let maBearish = !i_useMaFilter || (0, import_pine_runtime._cmp)(close, ma500, "<");
  rt.state["maBearish"] = maBearish;
  let inLondon = rt.timeFunc(rt.timeframe.period, i_sessionLon, "UTC");
  rt.state["inLondon"] = inLondon;
  let inNY = rt.timeFunc(rt.timeframe.period, i_sessionNY, "UTC");
  rt.state["inNY"] = inNY;
  let inSession = !i_useSession || ((0, import_pine_runtime._cmp)(inLondon, 0, ">") || (0, import_pine_runtime._cmp)(inNY, 0, ">"));
  rt.state["inSession"] = inSession;
  let isNewDay = rt.taChange(rt.timeFunc("D")) !== 0;
  rt.state["isNewDay"] = isNewDay;
  if (isNewDay) {
    dailyTrades = 0;
  }
  let canTrade = (0, import_pine_runtime._cmp)(dailyTrades, i_maxTrades, "<");
  rt.state["canTrade"] = canTrade;
  if (import_pine_runtime.barstate.isconfirmed) {
    if (bx_phase === PHASE_NONE) {
      let bxFoundLow = isSwingLow(rt, i_bxLookback);
      let bxFoundHigh = isSwingHigh(rt, i_bxLookback);
      if (bxFoundLow && !bxFoundHigh) {
        let aP = rt.seriesGet(low, i_bxLookback);
        let aI = rt.seriesGet(time, i_bxLookback);
        bx_phase = PHASE_BUILDING;
        bx_dir = DIR_UP;
        bx_anchor = aP;
        bx_startIdx = aI;
        bx_barsSince = 0;
        bx_locked = false;
        bx_retrace = null;
        bx_retraceIdx = null;
        bx_bottom = aP;
        bx_top = aP;
        bx_extreme = aP;
        bx_extremeIdx = aI;
        bx_confirmLvl = calcConfirmLevel(rt, aP, aP, DIR_UP, i_bxConfirmRatio);
      } else if (bxFoundHigh && !bxFoundLow) {
        let aP = rt.seriesGet(high, i_bxLookback);
        let aI = rt.seriesGet(time, i_bxLookback);
        bx_phase = PHASE_BUILDING;
        bx_dir = DIR_DOWN;
        bx_anchor = aP;
        bx_startIdx = aI;
        bx_barsSince = 0;
        bx_locked = false;
        bx_retrace = null;
        bx_retraceIdx = null;
        bx_top = aP;
        bx_bottom = aP;
        bx_extreme = aP;
        bx_extremeIdx = aI;
        bx_confirmLvl = calcConfirmLevel(rt, aP, aP, DIR_DOWN, i_bxConfirmRatio);
      }
    } else if (bx_phase === PHASE_BUILDING) {
      let bxNewExt = false;
      if (bx_dir === DIR_UP) {
        if ((0, import_pine_runtime._cmp)(high, bx_top, ">")) {
          bx_top = high;
          bx_extreme = high;
          bx_extremeIdx = time;
          bxNewExt = true;
        }
      } else {
        if ((0, import_pine_runtime._cmp)(low, bx_bottom, "<")) {
          bx_bottom = low;
          bx_extreme = low;
          bx_extremeIdx = time;
          bxNewExt = true;
        }
      }
      if (bxNewExt) {
        bx_barsSince = 0;
        bx_locked = false;
      } else {
        bx_barsSince += 1;
      }
      if (!bx_locked && (0, import_pine_runtime._cmp)(bx_barsSince, i_bxLookback, ">=")) {
        bx_locked = true;
      }
      if (bx_locked) {
        bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, bx_dir, i_bxConfirmRatio);
        let bxConf = false;
        if (bx_dir === DIR_UP) {
          bxConf = (0, import_pine_runtime._cmp)(low, bx_confirmLvl, "<=");
        } else {
          bxConf = (0, import_pine_runtime._cmp)(high, bx_confirmLvl, ">=");
        }
        if (bxConf) {
          bx_phase = PHASE_CONFIRMED;
          if (bx_dir === DIR_UP) {
            bx_retrace = low;
            bx_retraceIdx = time;
          } else {
            bx_retrace = high;
            bx_retraceIdx = time;
          }
        }
      }
    } else if (bx_phase === PHASE_CONFIRMED) {
      if (bx_dir === DIR_UP) {
        if ((0, import_pine_runtime.isNa)(bx_retrace) || (0, import_pine_runtime._cmp)(low, bx_retrace, "<")) {
          bx_retrace = low;
          bx_retraceIdx = time;
        }
      } else {
        if ((0, import_pine_runtime.isNa)(bx_retrace) || (0, import_pine_runtime._cmp)(high, bx_retrace, ">")) {
          bx_retrace = high;
          bx_retraceIdx = time;
        }
      }
      if (i_sigA && rt.strategy.position_size === 0 && canTrade && inSession) {
        const [f50, f618, f764] = updateFibLevels(rt);
        bx_fib50 = f50;
        bx_fib618 = f618;
        bx_fib764 = f764;
        if (bx_dir === DIR_UP && maBullish) {
          let touchedZone = (0, import_pine_runtime._cmp)(low, f50, "<=") && (0, import_pine_runtime._cmp)(close, f50, ">");
          let rejected = isRejectionCandle(rt, DIR_UP) || (0, import_pine_runtime._cmp)(close, open, ">") && (0, import_pine_runtime._cmp)(close, f50, ">");
          if (touchedZone && rejected) {
            sig_pendingA = true;
            sig_dir = DIR_UP;
            if (i_fragmented) {
              sig_entry = f50;
              sig_entry618 = f618;
              sig_entry764 = f764;
            } else {
              sig_entry = f50;
            }
            sig_sl = bx_bottom;
          }
        } else if (bx_dir === DIR_DOWN && maBearish) {
          let touchedZone = (0, import_pine_runtime._cmp)(high, f50, ">=") && (0, import_pine_runtime._cmp)(close, f50, "<");
          let rejected = isRejectionCandle(rt, DIR_DOWN) || (0, import_pine_runtime._cmp)(close, open, "<") && (0, import_pine_runtime._cmp)(close, f50, "<");
          if (touchedZone && rejected) {
            sig_pendingA = true;
            sig_dir = DIR_DOWN;
            if (i_fragmented) {
              sig_entry = f50;
              sig_entry618 = f618;
              sig_entry764 = f764;
            } else {
              sig_entry = f50;
            }
            sig_sl = bx_top;
          }
        }
      }
      let bxBreak = 0;
      if (bx_dir === DIR_UP) {
        if ((0, import_pine_runtime._cmp)(close, bx_top, ">")) {
          bxBreak = 1;
        } else if ((0, import_pine_runtime._cmp)(close, bx_bottom, "<")) {
          bxBreak = (0, import_pine_runtime._neg)(1);
        }
      } else {
        if ((0, import_pine_runtime._cmp)(close, bx_bottom, "<")) {
          bxBreak = 1;
        } else if ((0, import_pine_runtime._cmp)(close, bx_top, ">")) {
          bxBreak = (0, import_pine_runtime._neg)(1);
        }
      }
      if (i_sigB && bxBreak === 1 && rt.strategy.position_size === 0 && canTrade && inSession) {
        if (bx_dir === DIR_UP && maBullish) {
          sig_pendingB = true;
          sig_dir = DIR_UP;
          sig_entry = close;
          sig_sl = bx_bottom;
        } else if (bx_dir === DIR_DOWN && maBearish) {
          sig_pendingB = true;
          sig_dir = DIR_DOWN;
          sig_entry = close;
          sig_sl = bx_top;
        }
      }
      if (bxBreak !== 0) {
        sig_pendingA = false;
        if (bxBreak === 1) {
          if (bx_dir === DIR_UP) {
            let rP = (0, import_pine_runtime.nz)(bx_retrace, bx_bottom);
            let rI = (0, import_pine_runtime.nz)(bx_retraceIdx, time);
            bx_phase = PHASE_BUILDING;
            bx_dir = DIR_UP;
            bx_anchor = rP;
            bx_startIdx = rI;
            bx_barsSince = 0;
            bx_locked = false;
            bx_retrace = null;
            bx_retraceIdx = null;
            bx_bottom = rP;
            bx_top = high;
            bx_extreme = high;
            bx_extremeIdx = time;
          } else {
            let rP = (0, import_pine_runtime.nz)(bx_retrace, bx_top);
            let rI = (0, import_pine_runtime.nz)(bx_retraceIdx, time);
            bx_phase = PHASE_BUILDING;
            bx_dir = DIR_DOWN;
            bx_anchor = rP;
            bx_startIdx = rI;
            bx_barsSince = 0;
            bx_locked = false;
            bx_retrace = null;
            bx_retraceIdx = null;
            bx_top = rP;
            bx_bottom = low;
            bx_extreme = low;
            bx_extremeIdx = time;
          }
        } else {
          if (bx_dir === DIR_UP) {
            let eI = (0, import_pine_runtime.nz)(bx_extremeIdx, time);
            bx_phase = PHASE_BUILDING;
            bx_dir = DIR_DOWN;
            bx_anchor = bx_top;
            bx_startIdx = eI;
            bx_barsSince = 0;
            bx_locked = false;
            bx_retrace = null;
            bx_retraceIdx = null;
            bx_top = bx_top;
            bx_bottom = low;
            bx_extreme = low;
            bx_extremeIdx = time;
          } else {
            let eI = (0, import_pine_runtime.nz)(bx_extremeIdx, time);
            bx_phase = PHASE_BUILDING;
            bx_dir = DIR_UP;
            bx_anchor = bx_bottom;
            bx_startIdx = eI;
            bx_barsSince = 0;
            bx_locked = false;
            bx_retrace = null;
            bx_retraceIdx = null;
            bx_bottom = bx_bottom;
            bx_top = high;
            bx_extreme = high;
            bx_extremeIdx = time;
          }
        }
        bx_confirmLvl = calcConfirmLevel(rt, bx_top, bx_bottom, bx_dir, i_bxConfirmRatio);
        if (!(0, import_pine_runtime.isNa)(bx_boxDraw)) {
          rt.boxSetBgcolor(bx_boxDraw, import_pine_runtime.color.new(import_pine_runtime.color.gray, 80));
          rt.boxSetBorderColor(bx_boxDraw, import_pine_runtime.color.new(import_pine_runtime.color.gray, 40));
        }
        bx_boxDraw = null;
        bx_midLine = null;
        rt.lineDelete(bx_fibLine50);
        rt.lineDelete(bx_fibLine618);
        rt.lineDelete(bx_fibLine764);
        bx_fibLine50 = null;
        bx_fibLine618 = null;
        bx_fibLine764 = null;
      }
    }
    if (sig_pendingA && !(0, import_pine_runtime.isNa)(bx_fib764)) {
      if (sig_dir === DIR_UP && (0, import_pine_runtime._cmp)(close, bx_fib764, "<")) {
        sig_pendingA = false;
      } else if (sig_dir === DIR_DOWN && (0, import_pine_runtime._cmp)(close, bx_fib764, ">")) {
        sig_pendingA = false;
      }
    }
  }
  if (sig_pendingA && import_pine_runtime.barstate.isconfirmed) {
    let qty = calcQty(rt, sig_entry, sig_sl);
    if (!(0, import_pine_runtime.isNa)(qty) && (0, import_pine_runtime._cmp)(qty, 0, ">")) {
      if (sig_dir === DIR_UP) {
        if (i_fragmented) {
          let qty3 = (0, import_pine_runtime._div)(qty, 3);
          rt.strategy.entry(
            "SigA_50",
            rt.strategy.long,
            /*qty*/
            qty3,
            /*limit*/
            sig_entry
          );
          rt.strategy.entry(
            "SigA_618",
            rt.strategy.long,
            /*qty*/
            qty3,
            /*limit*/
            sig_entry618
          );
          rt.strategy.entry(
            "SigA_764",
            rt.strategy.long,
            /*qty*/
            qty3,
            /*limit*/
            sig_entry764
          );
        } else {
          rt.strategy.entry(
            "SigA",
            rt.strategy.long,
            /*qty*/
            qty
          );
        }
        trade_entry = sig_entry;
        trade_sl = sig_sl;
        rt.strategy.exit(
          "SL_A",
          /*from_entry*/
          i_fragmented ? "SigA_50" : "SigA",
          /*stop*/
          sig_sl
        );
        if (i_fragmented) {
          rt.strategy.exit(
            "SL_A618",
            /*from_entry*/
            "SigA_618",
            /*stop*/
            sig_sl
          );
          rt.strategy.exit(
            "SL_A764",
            /*from_entry*/
            "SigA_764",
            /*stop*/
            sig_sl
          );
        }
      } else {
        if (i_fragmented) {
          let qty3 = (0, import_pine_runtime._div)(qty, 3);
          rt.strategy.entry(
            "SigA_50",
            rt.strategy.short,
            /*qty*/
            qty3,
            /*limit*/
            sig_entry
          );
          rt.strategy.entry(
            "SigA_618",
            rt.strategy.short,
            /*qty*/
            qty3,
            /*limit*/
            sig_entry618
          );
          rt.strategy.entry(
            "SigA_764",
            rt.strategy.short,
            /*qty*/
            qty3,
            /*limit*/
            sig_entry764
          );
        } else {
          rt.strategy.entry(
            "SigA",
            rt.strategy.short,
            /*qty*/
            qty
          );
        }
        trade_entry = sig_entry;
        trade_sl = sig_sl;
        rt.strategy.exit(
          "SL_A",
          /*from_entry*/
          i_fragmented ? "SigA_50" : "SigA",
          /*stop*/
          sig_sl
        );
        if (i_fragmented) {
          rt.strategy.exit(
            "SL_A618",
            /*from_entry*/
            "SigA_618",
            /*stop*/
            sig_sl
          );
          rt.strategy.exit(
            "SL_A764",
            /*from_entry*/
            "SigA_764",
            /*stop*/
            sig_sl
          );
        }
      }
      dailyTrades += 1;
      sig_pendingA = false;
    }
  }
  if (sig_pendingB && import_pine_runtime.barstate.isconfirmed) {
    let qty = calcQty(rt, sig_entry, sig_sl);
    if (!(0, import_pine_runtime.isNa)(qty) && (0, import_pine_runtime._cmp)(qty, 0, ">")) {
      if (sig_dir === DIR_UP) {
        rt.strategy.entry(
          "SigB",
          rt.strategy.long,
          /*qty*/
          qty
        );
        trade_entry = sig_entry;
        trade_sl = sig_sl;
        rt.strategy.exit(
          "SL_B",
          /*from_entry*/
          "SigB",
          /*stop*/
          sig_sl
        );
      } else {
        rt.strategy.entry(
          "SigB",
          rt.strategy.short,
          /*qty*/
          qty
        );
        trade_entry = sig_entry;
        trade_sl = sig_sl;
        rt.strategy.exit(
          "SL_B",
          /*from_entry*/
          "SigB",
          /*stop*/
          sig_sl
        );
      }
      dailyTrades += 1;
      sig_pendingB = false;
    }
  }
  if (rt.strategy.position_size !== 0) {
    if (i_useBE && !(0, import_pine_runtime.isNa)(trade_entry)) {
      if ((0, import_pine_runtime._cmp)(rt.strategy.position_size, 0, ">") && (0, import_pine_runtime._cmp)(close, trade_entry, ">") && (0, import_pine_runtime._cmp)(trade_sl, trade_entry, "<")) {
        trade_sl = trade_entry;
        rt.strategy.exit(
          "SL_BE",
          /*stop*/
          trade_entry
        );
      } else if ((0, import_pine_runtime._cmp)(rt.strategy.position_size, 0, "<") && (0, import_pine_runtime._cmp)(close, trade_entry, "<") && (0, import_pine_runtime._cmp)(trade_sl, trade_entry, ">")) {
        trade_sl = trade_entry;
        rt.strategy.exit(
          "SL_BE",
          /*stop*/
          trade_entry
        );
      }
    }
    if (i_useTrail && bx_phase === PHASE_CONFIRMED) {
      if ((0, import_pine_runtime._cmp)(rt.strategy.position_size, 0, ">") && (0, import_pine_runtime._cmp)(bx_bottom, trade_sl, ">")) {
        trade_sl = bx_bottom;
        rt.strategy.exit(
          "SL_Trail",
          /*stop*/
          bx_bottom
        );
      } else if ((0, import_pine_runtime._cmp)(rt.strategy.position_size, 0, "<") && (0, import_pine_runtime._cmp)(bx_top, trade_sl, "<")) {
        trade_sl = bx_top;
        rt.strategy.exit(
          "SL_Trail",
          /*stop*/
          bx_top
        );
      }
    }
  }
  if (rt.strategy.position_size === 0) {
    trade_entry = null;
    trade_sl = null;
  }
  if (i_showBoxes && bx_phase !== PHASE_NONE) {
    let bxCol = bx_phase === PHASE_BUILDING ? import_pine_runtime.color.new(import_pine_runtime.color.purple, 75) : import_pine_runtime.color.new(import_pine_runtime.color.blue, 70);
    let bxBrd = bx_phase === PHASE_BUILDING ? import_pine_runtime.color.new(import_pine_runtime.color.purple, 30) : import_pine_runtime.color.new(import_pine_runtime.color.blue, 20);
    if (!(0, import_pine_runtime.isNa)(bx_boxDraw)) {
      rt.boxSetRight(bx_boxDraw, time);
      rt.boxSetTop(bx_boxDraw, bx_top);
      rt.boxSetBottom(bx_boxDraw, bx_bottom);
      rt.boxSetBgcolor(bx_boxDraw, bxCol);
      rt.boxSetBorderColor(bx_boxDraw, bxBrd);
    } else {
      bx_boxDraw = rt.boxNew(
        bx_startIdx,
        bx_top,
        time,
        bx_bottom,
        /*border_color*/
        bxBrd,
        /*bgcolor*/
        bxCol,
        /*border_width*/
        1,
        /*xloc*/
        rt.xloc.bar_time
      );
    }
    let bxMid = (0, import_pine_runtime._add)(bx_bottom, (0, import_pine_runtime._mul)((0, import_pine_runtime._sub)(bx_top, bx_bottom), 0.5));
    if (!(0, import_pine_runtime.isNa)(bx_midLine)) {
      rt.lineSetXy1(bx_midLine, bx_startIdx, bxMid);
      rt.lineSetXy2(bx_midLine, time, bxMid);
    } else {
      bx_midLine = rt.lineNew(
        bx_startIdx,
        bxMid,
        time,
        bxMid,
        /*color*/
        import_pine_runtime.color.new(import_pine_runtime.color.yellow, 30),
        /*style*/
        import_pine_runtime.line.style_dashed,
        /*width*/
        1,
        /*xloc*/
        rt.xloc.bar_time
      );
    }
  }
  if (i_showFib && bx_phase === PHASE_CONFIRMED) {
    const [f50, f618, f764] = updateFibLevels(rt);
    let fibCol = import_pine_runtime.color.new(import_pine_runtime.color.orange, 40);
    if (!(0, import_pine_runtime.isNa)(bx_fibLine50)) {
      rt.lineSetXy1(bx_fibLine50, bx_startIdx, f50);
      rt.lineSetXy2(bx_fibLine50, time, f50);
      rt.lineSetXy1(bx_fibLine618, bx_startIdx, f618);
      rt.lineSetXy2(bx_fibLine618, time, f618);
      rt.lineSetXy1(bx_fibLine764, bx_startIdx, f764);
      rt.lineSetXy2(bx_fibLine764, time, f764);
    } else {
      bx_fibLine50 = rt.lineNew(
        bx_startIdx,
        f50,
        time,
        f50,
        /*color*/
        fibCol,
        /*style*/
        import_pine_runtime.line.style_dotted,
        /*width*/
        1,
        /*xloc*/
        rt.xloc.bar_time
      );
      bx_fibLine618 = rt.lineNew(
        bx_startIdx,
        f618,
        time,
        f618,
        /*color*/
        fibCol,
        /*style*/
        import_pine_runtime.line.style_dotted,
        /*width*/
        1,
        /*xloc*/
        rt.xloc.bar_time
      );
      bx_fibLine764 = rt.lineNew(
        bx_startIdx,
        f764,
        time,
        f764,
        /*color*/
        fibCol,
        /*style*/
        import_pine_runtime.line.style_dotted,
        /*width*/
        1,
        /*xloc*/
        rt.xloc.bar_time
      );
    }
  }
  if (bx_phase !== PHASE_NONE && !(0, import_pine_runtime.isNa)(bx_boxDraw)) {
    let bxLiveTop = bx_dir === DIR_UP ? import_pine_runtime.pineMath.max(bx_top, high) : bx_top;
    let bxLiveBottom = bx_dir === DIR_DOWN ? import_pine_runtime.pineMath.min(bx_bottom, low) : bx_bottom;
    rt.boxSetRight(bx_boxDraw, time);
    rt.boxSetTop(bx_boxDraw, bxLiveTop);
    rt.boxSetBottom(bx_boxDraw, bxLiveBottom);
    if (!(0, import_pine_runtime.isNa)(bx_midLine)) {
      let bxLiveMid = (0, import_pine_runtime._add)(bxLiveBottom, (0, import_pine_runtime._mul)((0, import_pine_runtime._sub)(bxLiveTop, bxLiveBottom), 0.5));
      rt.lineSetXy1(bx_midLine, bx_startIdx, bxLiveMid);
      rt.lineSetXy2(bx_midLine, time, bxLiveMid);
    }
  }
  rt.plot(
    i_showMA ? ma500 : null,
    "MA500",
    /*color*/
    import_pine_runtime.color.new("#ffffff", 0),
    /*linewidth*/
    4
  );
  rt.plotshape(
    sig_pendingA && sig_dir === DIR_UP,
    "Sig A Long",
    /*location*/
    rt.location.belowbar,
    /*style*/
    rt.shape.labelup,
    /*color*/
    import_pine_runtime.color.new(import_pine_runtime.color.teal, 20),
    /*text*/
    "A",
    /*textcolor*/
    import_pine_runtime.color.white,
    /*size*/
    rt.size.small
  );
  rt.plotshape(
    sig_pendingA && sig_dir === DIR_DOWN,
    "Sig A Short",
    /*location*/
    rt.location.abovebar,
    /*style*/
    rt.shape.labeldown,
    /*color*/
    import_pine_runtime.color.new(import_pine_runtime.color.red, 20),
    /*text*/
    "A",
    /*textcolor*/
    import_pine_runtime.color.white,
    /*size*/
    rt.size.small
  );
  rt.plotshape(
    sig_pendingB && sig_dir === DIR_UP,
    "Sig B Long",
    /*location*/
    rt.location.belowbar,
    /*style*/
    rt.shape.labelup,
    /*color*/
    import_pine_runtime.color.new(import_pine_runtime.color.teal, 40),
    /*text*/
    "B",
    /*textcolor*/
    import_pine_runtime.color.white,
    /*size*/
    rt.size.small
  );
  rt.plotshape(
    sig_pendingB && sig_dir === DIR_DOWN,
    "Sig B Short",
    /*location*/
    rt.location.abovebar,
    /*style*/
    rt.shape.labeldown,
    /*color*/
    import_pine_runtime.color.new(import_pine_runtime.color.red, 40),
    /*text*/
    "B",
    /*textcolor*/
    import_pine_runtime.color.white,
    /*size*/
    rt.size.small
  );
  rt.state["PHASE_NONE"] = PHASE_NONE;
  rt.state["PHASE_BUILDING"] = PHASE_BUILDING;
  rt.state["PHASE_CONFIRMED"] = PHASE_CONFIRMED;
  rt.state["DIR_UP"] = DIR_UP;
  rt.state["DIR_DOWN"] = DIR_DOWN;
  rt.state["dailyTrades"] = dailyTrades;
  rt.state["bx_phase"] = bx_phase;
  rt.state["bx_dir"] = bx_dir;
  rt.state["bx_top"] = bx_top;
  rt.state["bx_bottom"] = bx_bottom;
  rt.state["bx_anchor"] = bx_anchor;
  rt.state["bx_extreme"] = bx_extreme;
  rt.state["bx_extremeIdx"] = bx_extremeIdx;
  rt.state["bx_confirmLvl"] = bx_confirmLvl;
  rt.state["bx_retrace"] = bx_retrace;
  rt.state["bx_retraceIdx"] = bx_retraceIdx;
  rt.state["bx_startIdx"] = bx_startIdx;
  rt.state["bx_barsSince"] = bx_barsSince;
  rt.state["bx_locked"] = bx_locked;
  rt.state["bx_boxDraw"] = bx_boxDraw;
  rt.state["bx_midLine"] = bx_midLine;
  rt.state["bx_fib50"] = bx_fib50;
  rt.state["bx_fib618"] = bx_fib618;
  rt.state["bx_fib764"] = bx_fib764;
  rt.state["bx_fibLine50"] = bx_fibLine50;
  rt.state["bx_fibLine618"] = bx_fibLine618;
  rt.state["bx_fibLine764"] = bx_fibLine764;
  rt.state["sig_pendingA"] = sig_pendingA;
  rt.state["sig_pendingB"] = sig_pendingB;
  rt.state["sig_entry"] = sig_entry;
  rt.state["sig_sl"] = sig_sl;
  rt.state["sig_dir"] = sig_dir;
  rt.state["sig_entry618"] = sig_entry618;
  rt.state["sig_entry764"] = sig_entry764;
  rt.state["trade_entry"] = trade_entry;
  rt.state["trade_sl"] = trade_sl;
}
var PINE_SETTINGS = { "indicator": "Arpa Box Strategy v1", "inputs": [{ "key": "\u25B8 Box Engine::Swing Lookback", "var": "i_bxLookback", "group": "\u25B8 Box Engine", "title": "Swing Lookback", "type": "int", "value": 1, "default": 1, "min": 1, "max": 20 }, { "key": "\u25B8 Box Engine::Confirm Ratio", "var": "i_bxConfirmRatio", "group": "\u25B8 Box Engine", "title": "Confirm Ratio", "type": "float", "value": 0.5, "default": 0.5, "min": 0.1, "max": 0.9, "step": 0.05 }, { "key": "\u25B8 Signals::Signal A \u2014 50% Retracement", "var": "i_sigA", "group": "\u25B8 Signals", "title": "Signal A \u2014 50% Retracement", "type": "bool", "value": true, "default": true, "tooltip": "Entry when price retraces to 50% of confirmed box with rejection" }, { "key": "\u25B8 Signals::Signal B \u2014 Breakout + MA500", "var": "i_sigB", "group": "\u25B8 Signals", "title": "Signal B \u2014 Breakout + MA500", "type": "bool", "value": true, "default": true, "tooltip": "Entry on box extreme breakout + MA500 cross" }, { "key": "\u25B8 Signals::Fragmented Entries (Fib)", "var": "i_fragmented", "group": "\u25B8 Signals", "title": "Fragmented Entries (Fib)", "type": "bool", "value": false, "default": false, "tooltip": "Splits entry into 3 orders: 0.5, 0.618, 0.764" }, { "key": "\u25B8 Filters::MA500 Filter", "var": "i_useMaFilter", "group": "\u25B8 Filters", "title": "MA500 Filter", "type": "bool", "value": true, "default": true }, { "key": "\u25B8 Filters::MA Length", "var": "i_maLength", "group": "\u25B8 Filters", "title": "MA Length", "type": "int", "value": 500, "default": 500, "min": 50 }, { "key": "\u25B8 Filters::Session Filter", "var": "i_useSession", "group": "\u25B8 Filters", "title": "Session Filter", "type": "bool", "value": false, "default": false, "tooltip": "Only trade during London (09-10 UTC) and NY (15:30-16:30 UTC)" }, { "key": "\u25B8 Filters::London Session", "var": "i_sessionLon", "group": "\u25B8 Filters", "title": "London Session", "type": "session", "value": "0900-1000", "default": "0900-1000" }, { "key": "\u25B8 Filters::New York Session", "var": "i_sessionNY", "group": "\u25B8 Filters", "title": "New York Session", "type": "session", "value": "1530-1630", "default": "1530-1630" }, { "key": "\u25B8 Risk Management::Risk % per trade", "var": "i_riskPct", "group": "\u25B8 Risk Management", "title": "Risk % per trade", "type": "float", "value": 1, "default": 1, "min": 0.1, "max": 5, "step": 0.1 }, { "key": "\u25B8 Risk Management::Move SL to Breakeven", "var": "i_useBE", "group": "\u25B8 Risk Management", "title": "Move SL to Breakeven", "type": "bool", "value": true, "default": true, "tooltip": "Move SL to entry when P&L > 0" }, { "key": "\u25B8 Risk Management::Box Trailing", "var": "i_useTrail", "group": "\u25B8 Risk Management", "title": "Box Trailing", "type": "bool", "value": true, "default": true, "tooltip": "Trail SL to extreme of new confirmed box" }, { "key": "\u25B8 Risk Management::Max trades/day", "var": "i_maxTrades", "group": "\u25B8 Risk Management", "title": "Max trades/day", "type": "int", "value": 3, "default": 3, "min": 1, "max": 10 }, { "key": "\u25B8 Visual::Show Boxes", "var": "i_showBoxes", "group": "\u25B8 Visual", "title": "Show Boxes", "type": "bool", "value": true, "default": true }, { "key": "\u25B8 Visual::Show MA500", "var": "i_showMA", "group": "\u25B8 Visual", "title": "Show MA500", "type": "bool", "value": true, "default": true }, { "key": "\u25B8 Visual::Show Fib Levels", "var": "i_showFib", "group": "\u25B8 Visual", "title": "Show Fib Levels", "type": "bool", "value": true, "default": true }], "styles": [] };

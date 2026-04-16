// Auto-generated from Pine Script v5 by pine2js.
// Do not edit — regenerate from the .pine source.

const {
  PineRuntime, Series,
  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum,
  strTostring, str, format, ta, color, pineMath, array,
  barstate, timeframe, Strategy,
  line: lineStyle, label: labelStyle,
} = require('./pine-runtime');

function f_clsHigh(rt, _ph, _ref) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  return (isNa(_ref) ? 'High' : (_cmp(_ph, _ref, '>') ? 'HH' : 'LH'));
}

function f_clsLow(rt, _pl, _ref) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  return (isNa(_ref) ? 'Low' : (_cmp(_pl, _ref, '>') ? 'HL' : 'LL'));
}

function f_colForCls(rt, _cls) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let COL_HH = rt.state['COL_HH'];
  let COL_HL = rt.state['COL_HL'];
  let COL_INIT = rt.state['COL_INIT'];
  let COL_LH = rt.state['COL_LH'];
  let COL_LL = rt.state['COL_LL'];
  const _sw = _cls;
  if (_sw === 'HH') {
    return COL_HH;
  } else if (_sw === 'HL') {
    return COL_HL;
  } else if (_sw === 'LH') {
    return COL_LH;
  } else if (_sw === 'LL') {
    return COL_LL;
  } else {
    return COL_INIT;
  }
}

function f_idxCls(rt, _cls) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  const _sw = _cls;
  if (_sw === 'HH') {
    return 0;
  } else if (_sw === 'HL') {
    return 1;
  } else if (_sw === 'LH') {
    return 2;
  } else if (_sw === 'LL') {
    return 3;
  } else {
    return 0;
  }
}

function f_incCls(rt, _cls) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let ids = rt.state['ids'];
  let _i = f_idxCls(rt, _cls);
  let _v = _add(array.get(ids, _i), 1);
  array.set(ids, _i, _v);
  return _v;
}

function f_decCls(rt, _cls) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let ids = rt.state['ids'];
  let _i = f_idxCls(rt, _cls);
  return array.set(ids, _i, _sub(array.get(ids, _i), 1));
}

function f_drawLink(rt, _fromT, _fromV, _toT, _toV, _cls) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let i_showLK = rt.state['i_showLK'];
  let _ln = null;
  if ((i_showLK && (!isNa(_fromT)))) {
    _ln = rt.lineNew(_fromT, _fromV, _toT, _toV, /*color*/ f_colForCls(rt, _cls), /*width*/ 2, /*xloc*/ rt.xloc.bar_time);
  }
  return _ln;
}

function f_labelH(rt, _bi, _price, _cls, _id) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let i_showLabels = rt.state['i_showLabels'];
  let _lbl = null;
  if (i_showLabels) {
    let _txt = (_cmp(_id, 0, '>') ? _add(_add(_cls, '\\n'), strTostring(_id)) : _cls);
    _lbl = rt.labelNew(_bi, _price, _txt, /*color*/ color.new(f_colForCls(rt, _cls), 60), /*textcolor*/ color.white, /*size*/ rt.size.small, /*style*/ labelStyle.style_label_down);
  }
  return _lbl;
}

function f_labelL(rt, _bi, _price, _cls, _id) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let i_showLabels = rt.state['i_showLabels'];
  let _lbl = null;
  if (i_showLabels) {
    let _txt = (_cmp(_id, 0, '>') ? _add(_add(_cls, '\\n'), strTostring(_id)) : _cls);
    _lbl = rt.labelNew(_bi, _price, _txt, /*color*/ color.new(f_colForCls(rt, _cls), 60), /*textcolor*/ color.white, /*size*/ rt.size.small, /*style*/ labelStyle.style_label_up);
  }
  return _lbl;
}

function f_addBox(rt, _leftT, _top, _bot, _brd, _bg) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let sb_bots = rt.state['sb_bots'];
  let sb_boxes = rt.state['sb_boxes'];
  let sb_tops = rt.state['sb_tops'];
  let _bx = rt.boxNew(_leftT, _top, time, _bot, /*border_color*/ _brd, /*bgcolor*/ _bg, /*border_width*/ 1, /*border_style*/ lineStyle.style_solid, /*xloc*/ rt.xloc.bar_time);
  let _k = _sub(array.size(sb_boxes), 1);
  while (_cmp(_k, 0, '>=')) {
    if ((_cmp(array.get(sb_tops, _k), _top, '<=') && _cmp(array.get(sb_bots, _k), _bot, '>='))) {
      rt.boxDelete(array.get(sb_boxes, _k));
      array.remove(sb_boxes, _k);
      array.remove(sb_tops, _k);
      array.remove(sb_bots, _k);
    }
    _k -= 1;
  }
  array.push(sb_boxes, _bx);
  array.push(sb_tops, _top);
  return array.push(sb_bots, _bot);
}

function f_isContained(rt, _top, _bot) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let sb_bots = rt.state['sb_bots'];
  let sb_tops = rt.state['sb_tops'];
  let _hit = false;
  if (_cmp(array.size(sb_tops), 0, '>')) {
    const _start = _toNum(0), _end = _toNum(_sub(array.size(sb_tops), 1));
    for (let _k = _start; _start <= _end ? _k <= _end : _k >= _end; _k += _start <= _end ? 1 : -1) {
      if ((_cmp(array.get(sb_tops, _k), _top, '>=') && _cmp(array.get(sb_bots, _k), _bot, '<='))) {
        _hit = true;
        break;
      }
    }
  }
  return _hit;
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

  if (rt.state['st_dir'] === undefined) {
    rt.state['st_dir'] = 0;
  }
  let st_dir = rt.state['st_dir'];
  if (rt.state['st_swH'] === undefined) {
    rt.state['st_swH'] = null;
  }
  let st_swH = rt.state['st_swH'];
  if (rt.state['st_swHt'] === undefined) {
    rt.state['st_swHt'] = null;
  }
  let st_swHt = rt.state['st_swHt'];
  if (rt.state['st_swHbi'] === undefined) {
    rt.state['st_swHbi'] = null;
  }
  let st_swHbi = rt.state['st_swHbi'];
  if (rt.state['st_swL'] === undefined) {
    rt.state['st_swL'] = null;
  }
  let st_swL = rt.state['st_swL'];
  if (rt.state['st_swLt'] === undefined) {
    rt.state['st_swLt'] = null;
  }
  let st_swLt = rt.state['st_swLt'];
  if (rt.state['st_swLbi'] === undefined) {
    rt.state['st_swLbi'] = null;
  }
  let st_swLbi = rt.state['st_swLbi'];
  if (rt.state['st_swHprev'] === undefined) {
    rt.state['st_swHprev'] = null;
  }
  let st_swHprev = rt.state['st_swHprev'];
  if (rt.state['st_swLprev'] === undefined) {
    rt.state['st_swLprev'] = null;
  }
  let st_swLprev = rt.state['st_swLprev'];
  if (rt.state['st_pLbl'] === undefined) {
    rt.state['st_pLbl'] = null;
  }
  let st_pLbl = rt.state['st_pLbl'];
  if (rt.state['st_pLK'] === undefined) {
    rt.state['st_pLK'] = null;
  }
  let st_pLK = rt.state['st_pLK'];
  if (rt.state['st_pCls'] === undefined) {
    rt.state['st_pCls'] = null;
  }
  let st_pCls = rt.state['st_pCls'];
  if (rt.state['ids'] === undefined) {
    rt.state['ids'] = array.from(0, 0, 0, 0);
  }
  let ids = rt.state['ids'];
  if (rt.state['st_clsH'] === undefined) {
    rt.state['st_clsH'] = null;
  }
  let st_clsH = rt.state['st_clsH'];
  if (rt.state['st_clsL'] === undefined) {
    rt.state['st_clsL'] = null;
  }
  let st_clsL = rt.state['st_clsL'];
  if (rt.state['st_deepL'] === undefined) {
    rt.state['st_deepL'] = null;
  }
  let st_deepL = rt.state['st_deepL'];
  if (rt.state['st_deepLt'] === undefined) {
    rt.state['st_deepLt'] = null;
  }
  let st_deepLt = rt.state['st_deepLt'];
  if (rt.state['st_deepH'] === undefined) {
    rt.state['st_deepH'] = null;
  }
  let st_deepH = rt.state['st_deepH'];
  if (rt.state['st_deepHt'] === undefined) {
    rt.state['st_deepHt'] = null;
  }
  let st_deepHt = rt.state['st_deepHt'];
  if (rt.state['sb_boxes'] === undefined) {
    rt.state['sb_boxes'] = array.new_box();
  }
  let sb_boxes = rt.state['sb_boxes'];
  if (rt.state['sb_tops'] === undefined) {
    rt.state['sb_tops'] = array.new_float();
  }
  let sb_tops = rt.state['sb_tops'];
  if (rt.state['sb_bots'] === undefined) {
    rt.state['sb_bots'] = array.new_float();
  }
  let sb_bots = rt.state['sb_bots'];
  if (rt.state['st_pBoxTop'] === undefined) {
    rt.state['st_pBoxTop'] = null;
  }
  let st_pBoxTop = rt.state['st_pBoxTop'];
  if (rt.state['st_pBoxBot'] === undefined) {
    rt.state['st_pBoxBot'] = null;
  }
  let st_pBoxBot = rt.state['st_pBoxBot'];
  if (rt.state['st_pBox'] === undefined) {
    rt.state['st_pBox'] = null;
  }
  let st_pBox = rt.state['st_pBox'];

  rt.plot(null, /*display*/ display.none);
  let GRP = '▸ Structure Engine';
  rt.state['GRP'] = GRP;
  let i_lookback = rt.inputInt(1, 'Swing Lookback', /*group*/ GRP, /*minval*/ 1, /*maxval*/ 50, /*tooltip*/ 'Bars on each side to confirm pivot');
  rt.state['i_lookback'] = i_lookback;
  let i_showLK = rt.inputBool(false, 'Show Links', /*group*/ GRP);
  rt.state['i_showLK'] = i_showLK;
  let COL_HH = rt.inputColor(color.new(color.green, 20), 'HH — Bullish breakout', /*group*/ GRP);
  rt.state['COL_HH'] = COL_HH;
  let COL_HL = rt.inputColor(color.new(color.teal, 20), 'HL — Bullish retrace', /*group*/ GRP);
  rt.state['COL_HL'] = COL_HL;
  let COL_LH = rt.inputColor(color.new(color.orange, 20), 'LH — Bearish retrace', /*group*/ GRP);
  rt.state['COL_LH'] = COL_LH;
  let COL_LL = rt.inputColor(color.new(color.red, 20), 'LL — Bearish breakout', /*group*/ GRP);
  rt.state['COL_LL'] = COL_LL;
  let COL_INIT = rt.inputColor(color.new(color.gray, 40), 'Initial (no ref)', /*group*/ GRP);
  rt.state['COL_INIT'] = COL_INIT;
  let i_showLabels = rt.inputBool(false, 'Show Labels', /*group*/ GRP);
  rt.state['i_showLabels'] = i_showLabels;
  let i_showBoxes = rt.inputBool(false, 'Show Boxes', /*group*/ GRP);
  rt.state['i_showBoxes'] = i_showBoxes;
  let i_bxRetrace = rt.inputString('Latest', 'Box retrace mode', /*group*/ GRP, /*options*/ ['Latest', 'Deepest'], /*tooltip*/ '\'Latest\' uses the last LL/HH. \'Deepest\' uses the most extreme LL/HH of the leg.');
  rt.state['i_bxRetrace'] = i_bxRetrace;
  let COL_BULL_BRD = rt.inputColor(color.new(color.green, 30), 'Bull (LL→HH) Border', /*group*/ GRP);
  rt.state['COL_BULL_BRD'] = COL_BULL_BRD;
  let COL_BULL_BG = rt.inputColor(color.new(color.green, 88), 'Bull (LL→HH) Fill', /*group*/ GRP);
  rt.state['COL_BULL_BG'] = COL_BULL_BG;
  let COL_BEAR_BRD = rt.inputColor(color.new(color.red, 30), 'Bear (HH→LL) Border', /*group*/ GRP);
  rt.state['COL_BEAR_BRD'] = COL_BEAR_BRD;
  let COL_BEAR_BG = rt.inputColor(color.new(color.red, 88), 'Bear (HH→LL) Fill', /*group*/ GRP);
  rt.state['COL_BEAR_BG'] = COL_BEAR_BG;
  let ph = ta.pivothigh(high, i_lookback, i_lookback);
  rt.state['ph'] = ph;
  let pl = ta.pivotlow(low, i_lookback, i_lookback);
  rt.state['pl'] = pl;
  let _pivBI = rt.seriesGet(bar_index, i_lookback);
  rt.state['_pivBI'] = _pivBI;
  let _pivT = rt.seriesGet(time, i_lookback);
  rt.state['_pivT'] = _pivT;
  if ((barstate.isconfirmed && (!isNa(ph)))) {
    if ((st_dir === 0)) {
      st_swH = ph;
      st_swHt = _pivT;
      st_swHbi = _pivBI;
      st_dir = 1;
      rt.labelDelete(st_pLbl);
      rt.lineDelete(st_pLK);
      st_pLbl = f_labelH(rt, _pivBI, ph, 'High', 0);
      st_pCls = null;
      st_clsH = null;
      st_pLK = null;
      st_pBoxTop = null;
      st_pBoxBot = null;
      st_pBox = null;
    }
     else if ((st_dir === _neg(1))) {
      let _cls = f_clsHigh(rt, ph, st_swH);
      let _id = f_incCls(rt, _cls);
      st_pLbl = f_labelH(rt, _pivBI, ph, _cls, _id);
      st_pLK = f_drawLink(rt, st_swLt, st_swL, _pivT, ph, _cls);
      st_pCls = _cls;
      st_clsH = _cls;
      st_pBoxTop = null;
      st_pBoxBot = null;
      st_pBox = null;
      if ((isNa(st_deepH) || _cmp(ph, st_deepH, '>'))) {
        st_deepH = ph;
        st_deepHt = _pivT;
      }
      if ((((_cls === 'HH') && ((st_clsL === 'LL') || (st_clsL === 'HL'))) && i_showBoxes)) {
        let _boxBot = (((i_bxRetrace === 'Deepest') && (!isNa(st_deepL))) ? st_deepL : st_swL);
        let _boxBotT = (((i_bxRetrace === 'Deepest') && (!isNa(st_deepLt))) ? st_deepLt : st_swLt);
        if ((!f_isContained(rt, ph, _boxBot))) {
          f_addBox(rt, pineMath.min(_boxBotT, _pivT), ph, _boxBot, COL_BULL_BRD, COL_BULL_BG);
          st_pBoxTop = ph;
          st_pBoxBot = _boxBot;
          st_pBox = array.last(sb_boxes);
          st_deepL = null;
          st_deepLt = null;
        }
      }
      st_swHprev = st_swH;
      st_swH = ph;
      st_swHt = _pivT;
      st_swHbi = _pivBI;
      st_dir = 1;
    }
     else {
      if (_cmp(ph, st_swH, '>=')) {
        if ((!isNa(st_pCls))) {
          f_decCls(rt, st_pCls);
        }
        let _cls = f_clsHigh(rt, ph, st_swHprev);
        let _id = f_incCls(rt, _cls);
        if (((st_pCls === 'HH') && (!isNa(st_pBoxTop)))) {
          if ((!isNa(st_pBox))) {
            rt.boxDelete(st_pBox);
          }
          if (_cmp(array.size(sb_tops), 0, '>')) {
            const _start = _toNum(0), _end = _toNum(_sub(array.size(sb_tops), 1));
            for (let _k = _start; _start <= _end ? _k <= _end : _k >= _end; _k += _start <= _end ? 1 : -1) {
              if (((array.get(sb_tops, _k) === st_pBoxTop) && (array.get(sb_bots, _k) === st_pBoxBot))) {
                array.remove(sb_boxes, _k);
                array.remove(sb_tops, _k);
                array.remove(sb_bots, _k);
                break;
              }
            }
          }
        }
        st_pBoxTop = null;
        st_pBoxBot = null;
        st_pBox = null;
        rt.labelDelete(st_pLbl);
        rt.lineDelete(st_pLK);
        st_pLbl = f_labelH(rt, _pivBI, ph, _cls, _id);
        st_pLK = f_drawLink(rt, st_swLt, st_swL, _pivT, ph, _cls);
        st_pCls = _cls;
        st_clsH = _cls;
        if ((isNa(st_deepH) || _cmp(ph, st_deepH, '>'))) {
          st_deepH = ph;
          st_deepHt = _pivT;
        }
        if ((((_cls === 'HH') && ((st_clsL === 'LL') || (st_clsL === 'HL'))) && i_showBoxes)) {
          let _boxBot = (((i_bxRetrace === 'Deepest') && (!isNa(st_deepL))) ? st_deepL : st_swL);
          let _boxBotT = (((i_bxRetrace === 'Deepest') && (!isNa(st_deepLt))) ? st_deepLt : st_swLt);
          if ((!f_isContained(rt, ph, _boxBot))) {
            f_addBox(rt, pineMath.min(_boxBotT, _pivT), ph, _boxBot, COL_BULL_BRD, COL_BULL_BG);
            st_pBoxTop = ph;
            st_pBoxBot = _boxBot;
            st_pBox = array.last(sb_boxes);
            st_deepL = null;
            st_deepLt = null;
          }
        }
        st_swH = ph;
        st_swHt = _pivT;
        st_swHbi = _pivBI;
      }
    }
  }
  if ((barstate.isconfirmed && (!isNa(pl)))) {
    if ((st_dir === 0)) {
      st_swL = pl;
      st_swLt = _pivT;
      st_swLbi = _pivBI;
      st_dir = _neg(1);
      rt.labelDelete(st_pLbl);
      rt.lineDelete(st_pLK);
      st_pLbl = f_labelL(rt, _pivBI, pl, 'Low', 0);
      st_pCls = null;
      st_clsL = null;
      st_pLK = null;
      st_pBoxTop = null;
      st_pBoxBot = null;
      st_pBox = null;
    }
     else if ((st_dir === 1)) {
      let _cls = f_clsLow(rt, pl, st_swL);
      let _id = f_incCls(rt, _cls);
      st_pLbl = f_labelL(rt, _pivBI, pl, _cls, _id);
      st_pLK = f_drawLink(rt, st_swHt, st_swH, _pivT, pl, _cls);
      st_pCls = _cls;
      st_clsL = _cls;
      st_pBoxTop = null;
      st_pBoxBot = null;
      st_pBox = null;
      if ((isNa(st_deepL) || _cmp(pl, st_deepL, '<'))) {
        st_deepL = pl;
        st_deepLt = _pivT;
      }
      if ((((_cls === 'LL') && ((st_clsH === 'HH') || (st_clsH === 'LH'))) && i_showBoxes)) {
        let _boxTop = (((i_bxRetrace === 'Deepest') && (!isNa(st_deepH))) ? st_deepH : st_swH);
        let _boxTopT = (((i_bxRetrace === 'Deepest') && (!isNa(st_deepHt))) ? st_deepHt : st_swHt);
        if ((!f_isContained(rt, _boxTop, pl))) {
          f_addBox(rt, pineMath.min(_boxTopT, _pivT), _boxTop, pl, COL_BEAR_BRD, COL_BEAR_BG);
          st_pBoxTop = _boxTop;
          st_pBoxBot = pl;
          st_pBox = array.last(sb_boxes);
          st_deepH = null;
          st_deepHt = null;
        }
      }
      st_swLprev = st_swL;
      st_swL = pl;
      st_swLt = _pivT;
      st_swLbi = _pivBI;
      st_dir = _neg(1);
    }
     else {
      if (_cmp(pl, st_swL, '<=')) {
        if ((!isNa(st_pCls))) {
          f_decCls(rt, st_pCls);
        }
        let _cls = f_clsLow(rt, pl, st_swLprev);
        let _id = f_incCls(rt, _cls);
        if (((st_pCls === 'LL') && (!isNa(st_pBoxTop)))) {
          if ((!isNa(st_pBox))) {
            rt.boxDelete(st_pBox);
          }
          if (_cmp(array.size(sb_tops), 0, '>')) {
            const _start = _toNum(0), _end = _toNum(_sub(array.size(sb_tops), 1));
            for (let _k = _start; _start <= _end ? _k <= _end : _k >= _end; _k += _start <= _end ? 1 : -1) {
              if (((array.get(sb_tops, _k) === st_pBoxTop) && (array.get(sb_bots, _k) === st_pBoxBot))) {
                array.remove(sb_boxes, _k);
                array.remove(sb_tops, _k);
                array.remove(sb_bots, _k);
                break;
              }
            }
          }
        }
        st_pBoxTop = null;
        st_pBoxBot = null;
        st_pBox = null;
        rt.labelDelete(st_pLbl);
        rt.lineDelete(st_pLK);
        st_pLbl = f_labelL(rt, _pivBI, pl, _cls, _id);
        st_pLK = f_drawLink(rt, st_swHt, st_swH, _pivT, pl, _cls);
        st_pCls = _cls;
        st_clsL = _cls;
        if ((isNa(st_deepL) || _cmp(pl, st_deepL, '<'))) {
          st_deepL = pl;
          st_deepLt = _pivT;
        }
        if ((((_cls === 'LL') && ((st_clsH === 'HH') || (st_clsH === 'LH'))) && i_showBoxes)) {
          let _boxTop = (((i_bxRetrace === 'Deepest') && (!isNa(st_deepH))) ? st_deepH : st_swH);
          let _boxTopT = (((i_bxRetrace === 'Deepest') && (!isNa(st_deepHt))) ? st_deepHt : st_swHt);
          if ((!f_isContained(rt, _boxTop, pl))) {
            f_addBox(rt, pineMath.min(_boxTopT, _pivT), _boxTop, pl, COL_BEAR_BRD, COL_BEAR_BG);
            st_pBoxTop = _boxTop;
            st_pBoxBot = pl;
            st_pBox = array.last(sb_boxes);
            st_deepH = null;
            st_deepHt = null;
          }
        }
        st_swL = pl;
        st_swLt = _pivT;
        st_swLbi = _pivBI;
      }
    }
  }
  if (barstate.isconfirmed) {
    let _j = _sub(array.size(sb_boxes), 1);
    while (_cmp(_j, 0, '>=')) {
      let _bx = array.get(sb_boxes, _j);
      let _top = array.get(sb_tops, _j);
      let _bot = array.get(sb_bots, _j);
      rt.boxSetRight(_bx, time);
      if ((_cmp(high, _top, '>') || _cmp(low, _bot, '<'))) {
        array.remove(sb_boxes, _j);
        array.remove(sb_tops, _j);
        array.remove(sb_bots, _j);
      }
      _j -= 1;
    }
  }

  rt.state['st_dir'] = st_dir;
  rt.state['st_swH'] = st_swH;
  rt.state['st_swHt'] = st_swHt;
  rt.state['st_swHbi'] = st_swHbi;
  rt.state['st_swL'] = st_swL;
  rt.state['st_swLt'] = st_swLt;
  rt.state['st_swLbi'] = st_swLbi;
  rt.state['st_swHprev'] = st_swHprev;
  rt.state['st_swLprev'] = st_swLprev;
  rt.state['st_pLbl'] = st_pLbl;
  rt.state['st_pLK'] = st_pLK;
  rt.state['st_pCls'] = st_pCls;
  rt.state['ids'] = ids;
  rt.state['st_clsH'] = st_clsH;
  rt.state['st_clsL'] = st_clsL;
  rt.state['st_deepL'] = st_deepL;
  rt.state['st_deepLt'] = st_deepLt;
  rt.state['st_deepH'] = st_deepH;
  rt.state['st_deepHt'] = st_deepHt;
  rt.state['sb_boxes'] = sb_boxes;
  rt.state['sb_tops'] = sb_tops;
  rt.state['sb_bots'] = sb_bots;
  rt.state['st_pBoxTop'] = st_pBoxTop;
  rt.state['st_pBoxBot'] = st_pBoxBot;
  rt.state['st_pBox'] = st_pBox;
}

const PINE_SETTINGS = {"indicator": "ArpaBox — Structure Engine", "inputs": [{"key": "▸ Structure Engine::Swing Lookback", "var": "i_lookback", "group": "▸ Structure Engine", "title": "Swing Lookback", "type": "int", "value": 1, "default": 1, "min": 1, "max": 50, "tooltip": "Bars on each side to confirm pivot"}, {"key": "▸ Structure Engine::Show Links", "var": "i_showLK", "group": "▸ Structure Engine", "title": "Show Links", "type": "bool", "value": false, "default": false}, {"key": "▸ Structure Engine::HH — Bullish breakout", "var": "COL_HH", "group": "▸ Structure Engine", "title": "HH — Bullish breakout", "type": "color", "value": "#00FF00CC", "default": "#00FF00CC"}, {"key": "▸ Structure Engine::HL — Bullish retrace", "var": "COL_HL", "group": "▸ Structure Engine", "title": "HL — Bullish retrace", "type": "color", "value": "#008080CC", "default": "#008080CC"}, {"key": "▸ Structure Engine::LH — Bearish retrace", "var": "COL_LH", "group": "▸ Structure Engine", "title": "LH — Bearish retrace", "type": "color", "value": "#FFA500CC", "default": "#FFA500CC"}, {"key": "▸ Structure Engine::LL — Bearish breakout", "var": "COL_LL", "group": "▸ Structure Engine", "title": "LL — Bearish breakout", "type": "color", "value": "#FF0000CC", "default": "#FF0000CC"}, {"key": "▸ Structure Engine::Initial (no ref)", "var": "COL_INIT", "group": "▸ Structure Engine", "title": "Initial (no ref)", "type": "color", "value": "#80808099", "default": "#80808099"}, {"key": "▸ Structure Engine::Show Labels", "var": "i_showLabels", "group": "▸ Structure Engine", "title": "Show Labels", "type": "bool", "value": false, "default": false}, {"key": "▸ Structure Engine::Show Boxes", "var": "i_showBoxes", "group": "▸ Structure Engine", "title": "Show Boxes", "type": "bool", "value": false, "default": false}, {"key": "▸ Structure Engine::Box retrace mode", "var": "i_bxRetrace", "group": "▸ Structure Engine", "title": "Box retrace mode", "type": "string", "value": "Latest", "default": "Latest", "options": ["Latest", "Deepest"], "tooltip": "'Latest' uses the last LL/HH. 'Deepest' uses the most extreme LL/HH of the leg."}, {"key": "▸ Structure Engine::Bull (LL→HH) Border", "var": "COL_BULL_BRD", "group": "▸ Structure Engine", "title": "Bull (LL→HH) Border", "type": "color", "value": "#00FF00B2", "default": "#00FF00B2"}, {"key": "▸ Structure Engine::Bull (LL→HH) Fill", "var": "COL_BULL_BG", "group": "▸ Structure Engine", "title": "Bull (LL→HH) Fill", "type": "color", "value": "#00FF001E", "default": "#00FF001E"}, {"key": "▸ Structure Engine::Bear (HH→LL) Border", "var": "COL_BEAR_BRD", "group": "▸ Structure Engine", "title": "Bear (HH→LL) Border", "type": "color", "value": "#FF0000B2", "default": "#FF0000B2"}, {"key": "▸ Structure Engine::Bear (HH→LL) Fill", "var": "COL_BEAR_BG", "group": "▸ Structure Engine", "title": "Bear (HH→LL) Fill", "type": "color", "value": "#FF00001E", "default": "#FF00001E"}], "styles": []};

module.exports = { pineMain, PINE_SETTINGS };

// Auto-generated from Pine Script v5 by pine2js.
// Do not edit — regenerate from the .pine source.

const {
  PineRuntime, Series,
  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum,
  strTostring, str, format, ta, color, pineMath, array,
  barstate, timeframe, Strategy,
  line: lineStyle, label: labelStyle,
} = require('./pine-runtime');

function f_addBox(rt, _leftT, _top, _bot, _brd, _bg) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let pb_bots = rt.state['pb_bots'];
  let pb_boxes = rt.state['pb_boxes'];
  let pb_tops = rt.state['pb_tops'];
  let _bx = rt.boxNew(_leftT, _top, time, _bot, /*border_color*/ _brd, /*bgcolor*/ _bg, /*border_width*/ 1, /*border_style*/ lineStyle.style_solid, /*xloc*/ rt.xloc.bar_time);
  array.push(pb_boxes, _bx);
  array.push(pb_tops, _top);
  return array.push(pb_bots, _bot);
}

function f_findBreak(rt, _level, _isSupp) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let i_lookback = rt.state['i_lookback'];
  let _breakK = _neg(1);
  if (_cmp(i_lookback, 1, '>')) {
    const _start = _toNum(_sub(i_lookback, 1)), _end = _toNum(0);
    for (let k = _start; _start <= _end ? k <= _end : k >= _end; k += _start <= _end ? 1 : -1) {
      let _broken = (_isSupp ? _cmp(rt.seriesGet(low, k), _level, '<') : _cmp(rt.seriesGet(high, k), _level, '>'));
      if (_broken) {
        _breakK = k;
        break;
      }
    }
  }
  return _breakK;
}

function f_addAB(rt, _level, _isSupp) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  let COL_AB_ACTIVE = rt.state['COL_AB_ACTIVE'];
  let COL_AB_BROKEN = rt.state['COL_AB_BROKEN'];
  let ab_levels = rt.state['ab_levels'];
  let ab_lines = rt.state['ab_lines'];
  let ab_supp = rt.state['ab_supp'];
  let i_lookback = rt.state['i_lookback'];
  let _ln = rt.lineNew(rt.seriesGet(time, i_lookback), _level, time, _level, /*color*/ COL_AB_ACTIVE, /*style*/ lineStyle.style_solid, /*width*/ 1, /*xloc*/ rt.xloc.bar_time);
  let _breakK = f_findBreak(rt, _level, _isSupp);
  if (_cmp(_breakK, 0, '>=')) {
    rt.lineSetX2(_ln, rt.seriesGet(time, _breakK));
    return rt.lineSetColor(_ln, COL_AB_BROKEN);
  }
   else {
    array.push(ab_lines, _ln);
    array.push(ab_levels, _level);
    return array.push(ab_supp, _isSupp);
  }
}

function f_drawLink(rt, _x1, _y1, _x2, _y2, _col) {
  const open = rt.open, high = rt.high, low = rt.low, close = rt.close;
  const time = rt.time, barIndex = rt.barIndex, bar_index = rt.barIndex;
  return rt.lineNew(_x1, _y1, _x2, _y2, /*color*/ _col, /*width*/ 2);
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

  if (rt.state['ab_lines'] === undefined) {
    rt.state['ab_lines'] = array.new_line();
  }
  let ab_lines = rt.state['ab_lines'];
  if (rt.state['ab_levels'] === undefined) {
    rt.state['ab_levels'] = array.new_float();
  }
  let ab_levels = rt.state['ab_levels'];
  if (rt.state['ab_supp'] === undefined) {
    rt.state['ab_supp'] = array.new_bool();
  }
  let ab_supp = rt.state['ab_supp'];
  if (rt.state['id_h'] === undefined) {
    rt.state['id_h'] = 0;
  }
  let id_h = rt.state['id_h'];
  if (rt.state['id_l'] === undefined) {
    rt.state['id_l'] = 0;
  }
  let id_l = rt.state['id_l'];
  if (rt.state['lastH'] === undefined) {
    rt.state['lastH'] = null;
  }
  let lastH = rt.state['lastH'];
  if (rt.state['lastHB'] === undefined) {
    rt.state['lastHB'] = null;
  }
  let lastHB = rt.state['lastHB'];
  if (rt.state['lastHT'] === undefined) {
    rt.state['lastHT'] = null;
  }
  let lastHT = rt.state['lastHT'];
  if (rt.state['lastL'] === undefined) {
    rt.state['lastL'] = null;
  }
  let lastL = rt.state['lastL'];
  if (rt.state['lastLB'] === undefined) {
    rt.state['lastLB'] = null;
  }
  let lastLB = rt.state['lastLB'];
  if (rt.state['lastLT'] === undefined) {
    rt.state['lastLT'] = null;
  }
  let lastLT = rt.state['lastLT'];
  if (rt.state['anchorH'] === undefined) {
    rt.state['anchorH'] = null;
  }
  let anchorH = rt.state['anchorH'];
  if (rt.state['anchorHB'] === undefined) {
    rt.state['anchorHB'] = null;
  }
  let anchorHB = rt.state['anchorHB'];
  if (rt.state['anchorHT'] === undefined) {
    rt.state['anchorHT'] = null;
  }
  let anchorHT = rt.state['anchorHT'];
  if (rt.state['anchorL'] === undefined) {
    rt.state['anchorL'] = null;
  }
  let anchorL = rt.state['anchorL'];
  if (rt.state['anchorLB'] === undefined) {
    rt.state['anchorLB'] = null;
  }
  let anchorLB = rt.state['anchorLB'];
  if (rt.state['anchorLT'] === undefined) {
    rt.state['anchorLT'] = null;
  }
  let anchorLT = rt.state['anchorLT'];
  if (rt.state['deepestL'] === undefined) {
    rt.state['deepestL'] = null;
  }
  let deepestL = rt.state['deepestL'];
  if (rt.state['highestH'] === undefined) {
    rt.state['highestH'] = null;
  }
  let highestH = rt.state['highestH'];
  if (rt.state['pb_boxes'] === undefined) {
    rt.state['pb_boxes'] = array.new_box();
  }
  let pb_boxes = rt.state['pb_boxes'];
  if (rt.state['pb_tops'] === undefined) {
    rt.state['pb_tops'] = array.new_float();
  }
  let pb_tops = rt.state['pb_tops'];
  if (rt.state['pb_bots'] === undefined) {
    rt.state['pb_bots'] = array.new_float();
  }
  let pb_bots = rt.state['pb_bots'];

  let GRP = '▸ Pivot Engine';
  rt.state['GRP'] = GRP;
  let i_lookback = rt.inputInt(1, 'Swing Lookback', /*group*/ GRP, /*minval*/ 1, /*tooltip*/ 'Bars on each side to confirm pivot');
  rt.state['i_lookback'] = i_lookback;
  let i_showRaw = rt.inputBool(false, 'Show Raw Pivots', /*group*/ GRP, /*tooltip*/ '▲▼ triangles at each detected swing');
  rt.state['i_showRaw'] = i_showRaw;
  let COL_RAW = rt.inputColor(color.new(color.yellow, 20), 'Raw Pivots', /*group*/ GRP);
  rt.state['COL_RAW'] = COL_RAW;
  let i_showIDs = rt.inputBool(false, 'Show Pivot IDs', /*group*/ GRP, /*tooltip*/ 'Sequential labels H1,H2… / L1,L2…');
  rt.state['i_showIDs'] = i_showIDs;
  let i_showAB = rt.inputBool(false, 'Show AB Lines', /*group*/ GRP, /*tooltip*/ 'Horizontal lines from each pivot until price breaks them');
  rt.state['i_showAB'] = i_showAB;
  let COL_AB_ACTIVE = rt.inputColor(color.new(color.yellow, 50), 'Active', /*group*/ GRP);
  rt.state['COL_AB_ACTIVE'] = COL_AB_ACTIVE;
  let COL_AB_BROKEN = rt.inputColor(color.new('#ffffff', 80), 'Broken', /*group*/ GRP);
  rt.state['COL_AB_BROKEN'] = COL_AB_BROKEN;
  let i_showLinks = rt.inputBool(false, 'Show Links', /*group*/ GRP, /*tooltip*/ 'Diagonal lines between opposite pivots');
  rt.state['i_showLinks'] = i_showLinks;
  let COL_LINK = rt.inputColor(color.new('#ffa600', 20), 'Normal (orange)', /*group*/ GRP);
  rt.state['COL_LINK'] = COL_LINK;
  let COL_LINK_INV_H = rt.inputColor(color.new(color.green, 20), 'Inverted H<L (green)', /*group*/ GRP);
  rt.state['COL_LINK_INV_H'] = COL_LINK_INV_H;
  let COL_LINK_INV_L = rt.inputColor(color.new(color.red, 20), 'Inverted L>H (red)', /*group*/ GRP);
  rt.state['COL_LINK_INV_L'] = COL_LINK_INV_L;
  let COL_LINK_WHITE = rt.inputColor(color.new(color.blue, 20), 'Anchor (blue)', /*group*/ GRP);
  rt.state['COL_LINK_WHITE'] = COL_LINK_WHITE;
  let COL_LINK_GRAY = rt.inputColor(color.new(color.gray, 20), 'No record (gray)', /*group*/ GRP);
  rt.state['COL_LINK_GRAY'] = COL_LINK_GRAY;
  let i_showBoxes = rt.inputBool(false, 'Show Boxes', /*group*/ GRP, /*tooltip*/ 'Boxes between H↔L pivots');
  rt.state['i_showBoxes'] = i_showBoxes;
  let COL_PB_BRD = rt.inputColor(color.new(color.yellow, 30), 'Normal Border', /*group*/ GRP);
  rt.state['COL_PB_BRD'] = COL_PB_BRD;
  let COL_PB_BG = rt.inputColor(color.new(color.yellow, 90), 'Normal Fill', /*group*/ GRP);
  rt.state['COL_PB_BG'] = COL_PB_BG;
  let COL_PB_BLUE_BRD = rt.inputColor(color.new(color.blue, 30), 'Anchor Border', /*group*/ GRP);
  rt.state['COL_PB_BLUE_BRD'] = COL_PB_BLUE_BRD;
  let COL_PB_BLUE_BG = rt.inputColor(color.new(color.blue, 90), 'Anchor Fill', /*group*/ GRP);
  rt.state['COL_PB_BLUE_BG'] = COL_PB_BLUE_BG;
  let ph = ta.pivothigh(high, i_lookback, i_lookback);
  rt.state['ph'] = ph;
  let pl = ta.pivotlow(low, i_lookback, i_lookback);
  rt.state['pl'] = pl;
  let _pivBI = rt.seriesGet(bar_index, i_lookback);
  rt.state['_pivBI'] = _pivBI;
  let _pivT = rt.seriesGet(time, i_lookback);
  rt.state['_pivT'] = _pivT;
  if ((barstate.isconfirmed && (!isNa(ph)))) {
    if ((!isNa(lastL))) {
      let _inverted = _cmp(ph, lastL, '<');
      let _beatsRecord = (isNa(highestH) || _cmp(ph, highestH, '>'));
      if (i_showLinks) {
        let _col = (_inverted ? COL_LINK_INV_H : (_beatsRecord ? COL_LINK : COL_LINK_GRAY));
        f_drawLink(rt, lastLB, lastL, _pivBI, ph, _col);
      }
      if (((i_showBoxes && (!_inverted)) && _beatsRecord)) {
        f_addBox(rt, pineMath.min(lastLT, _pivT), ph, lastL, COL_PB_BRD, COL_PB_BG);
      }
    }
    if ((isNa(highestH) || _cmp(ph, highestH, '>'))) {
      highestH = ph;
    }
    if ((isNa(lastL) || _cmp(ph, lastL, '>'))) {
      deepestL = null;
    }
    if (((!isNa(anchorL)) && (anchorLB !== lastLB))) {
      if (i_showLinks) {
        f_drawLink(rt, anchorLB, anchorL, _pivBI, ph, COL_LINK_WHITE);
      }
      if ((i_showBoxes && _cmp(ph, anchorL, '>'))) {
        f_addBox(rt, pineMath.min(anchorLT, _pivT), ph, anchorL, COL_PB_BLUE_BRD, COL_PB_BLUE_BG);
      }
    }
    lastH = ph;
    lastHB = _pivBI;
    lastHT = _pivT;
    if ((isNa(lastL) || _cmp(ph, lastL, '>'))) {
      anchorH = ph;
      anchorHB = _pivBI;
      anchorHT = _pivT;
      anchorL = lastL;
      anchorLB = lastLB;
      anchorLT = lastLT;
    }
  }
  if ((barstate.isconfirmed && (!isNa(pl)))) {
    if ((!isNa(lastH))) {
      let _inverted = _cmp(pl, lastH, '>');
      let _beatsRecord = (isNa(deepestL) || _cmp(pl, deepestL, '<'));
      if (i_showLinks) {
        let _col = (_inverted ? COL_LINK_INV_L : (_beatsRecord ? COL_LINK : COL_LINK_GRAY));
        f_drawLink(rt, lastHB, lastH, _pivBI, pl, _col);
      }
      if (((i_showBoxes && (!_inverted)) && _beatsRecord)) {
        f_addBox(rt, pineMath.min(lastHT, _pivT), lastH, pl, COL_PB_BRD, COL_PB_BG);
      }
    }
    if ((isNa(deepestL) || _cmp(pl, deepestL, '<'))) {
      deepestL = pl;
    }
    if ((isNa(lastH) || _cmp(lastH, pl, '>'))) {
      highestH = null;
    }
    if (((!isNa(anchorH)) && (anchorHB !== lastHB))) {
      if (i_showLinks) {
        f_drawLink(rt, anchorHB, anchorH, _pivBI, pl, COL_LINK_WHITE);
      }
      if ((i_showBoxes && _cmp(anchorH, pl, '>'))) {
        f_addBox(rt, pineMath.min(anchorHT, _pivT), anchorH, pl, COL_PB_BLUE_BRD, COL_PB_BLUE_BG);
      }
    }
    lastL = pl;
    lastLB = _pivBI;
    lastLT = _pivT;
    if ((isNa(lastH) || _cmp(lastH, pl, '>'))) {
      anchorL = pl;
      anchorLB = _pivBI;
      anchorLT = _pivT;
      anchorH = lastH;
      anchorHB = lastHB;
      anchorHT = lastHT;
    }
  }
  if (i_showIDs) {
    let _atr = rt.taAtr(14);
    let _off = _mul(nz(_atr), 0.1);
    if ((barstate.isconfirmed && (!isNa(ph)))) {
      id_h += 1;
      rt.labelNew(rt.seriesGet(bar_index, i_lookback), _add(ph, _off), _add('H', strTostring(id_h)), /*style*/ labelStyle.style_label_down, /*textcolor*/ COL_RAW, /*color*/ color.new(color.black, 100), /*size*/ rt.size.normal);
    }
    if ((barstate.isconfirmed && (!isNa(pl)))) {
      id_l += 1;
      rt.labelNew(rt.seriesGet(bar_index, i_lookback), _sub(pl, _off), _add('L', strTostring(id_l)), /*style*/ labelStyle.style_label_up, /*textcolor*/ COL_RAW, /*color*/ color.new(color.black, 100), /*size*/ rt.size.normal);
    }
  }
  if ((barstate.isconfirmed && i_showAB)) {
    if ((!isNa(ph))) {
      f_addAB(rt, ph, false);
    }
    if ((!isNa(pl))) {
      f_addAB(rt, pl, true);
    }
  }
  if ((barstate.isconfirmed && i_showAB)) {
    let _i = _sub(array.size(ab_lines), 1);
    while (_cmp(_i, 0, '>=')) {
      let _ln = array.get(ab_lines, _i);
      let _lv = array.get(ab_levels, _i);
      let _sp = array.get(ab_supp, _i);
      rt.lineSetX2(_ln, time);
      let _broken = (_sp ? _cmp(low, _lv, '<') : _cmp(high, _lv, '>'));
      if (_broken) {
        rt.lineSetColor(_ln, COL_AB_BROKEN);
        array.remove(ab_lines, _i);
        array.remove(ab_levels, _i);
        array.remove(ab_supp, _i);
      }
      _i -= 1;
    }
  }
  if (barstate.isconfirmed) {
    let _j = _sub(array.size(pb_boxes), 1);
    while (_cmp(_j, 0, '>=')) {
      let _bx = array.get(pb_boxes, _j);
      let _top = array.get(pb_tops, _j);
      let _bot = array.get(pb_bots, _j);
      rt.boxSetRight(_bx, time);
      if ((_cmp(high, _top, '>') || _cmp(low, _bot, '<'))) {
        array.remove(pb_boxes, _j);
        array.remove(pb_tops, _j);
        array.remove(pb_bots, _j);
      }
      _j -= 1;
    }
  }
  rt.plotshape((i_showRaw && (!isNa(ph))), /*title*/ 'PH', /*location*/ rt.location.abovebar, /*style*/ rt.shape.triangledown, /*color*/ COL_RAW, /*size*/ rt.size.tiny, /*offset*/ _neg(i_lookback));
  rt.plotshape((i_showRaw && (!isNa(pl))), /*title*/ 'PL', /*location*/ rt.location.belowbar, /*style*/ rt.shape.triangleup, /*color*/ COL_RAW, /*size*/ rt.size.tiny, /*offset*/ _neg(i_lookback));

  rt.state['ab_lines'] = ab_lines;
  rt.state['ab_levels'] = ab_levels;
  rt.state['ab_supp'] = ab_supp;
  rt.state['id_h'] = id_h;
  rt.state['id_l'] = id_l;
  rt.state['lastH'] = lastH;
  rt.state['lastHB'] = lastHB;
  rt.state['lastHT'] = lastHT;
  rt.state['lastL'] = lastL;
  rt.state['lastLB'] = lastLB;
  rt.state['lastLT'] = lastLT;
  rt.state['anchorH'] = anchorH;
  rt.state['anchorHB'] = anchorHB;
  rt.state['anchorHT'] = anchorHT;
  rt.state['anchorL'] = anchorL;
  rt.state['anchorLB'] = anchorLB;
  rt.state['anchorLT'] = anchorLT;
  rt.state['deepestL'] = deepestL;
  rt.state['highestH'] = highestH;
  rt.state['pb_boxes'] = pb_boxes;
  rt.state['pb_tops'] = pb_tops;
  rt.state['pb_bots'] = pb_bots;
}

const PINE_SETTINGS = {"indicator": "ArpaBox — Pivot Engine", "inputs": [{"key": "▸ Pivot Engine::Swing Lookback", "var": "i_lookback", "group": "▸ Pivot Engine", "title": "Swing Lookback", "type": "int", "value": 1, "default": 1, "min": 1, "tooltip": "Bars on each side to confirm pivot"}, {"key": "▸ Pivot Engine::Show Raw Pivots", "var": "i_showRaw", "group": "▸ Pivot Engine", "title": "Show Raw Pivots", "type": "bool", "value": false, "default": false, "tooltip": "▲▼ triangles at each detected swing"}, {"key": "▸ Pivot Engine::Raw Pivots", "var": "COL_RAW", "group": "▸ Pivot Engine", "title": "Raw Pivots", "type": "color", "value": "#FFFF00CC", "default": "#FFFF00CC"}, {"key": "▸ Pivot Engine::Show Pivot IDs", "var": "i_showIDs", "group": "▸ Pivot Engine", "title": "Show Pivot IDs", "type": "bool", "value": false, "default": false, "tooltip": "Sequential labels H1,H2… / L1,L2…"}, {"key": "▸ Pivot Engine::Show AB Lines", "var": "i_showAB", "group": "▸ Pivot Engine", "title": "Show AB Lines", "type": "bool", "value": false, "default": false, "tooltip": "Horizontal lines from each pivot until price breaks them"}, {"key": "▸ Pivot Engine::Active", "var": "COL_AB_ACTIVE", "group": "▸ Pivot Engine", "title": "Active", "type": "color", "value": "#FFFF007F", "default": "#FFFF007F"}, {"key": "▸ Pivot Engine::Broken", "var": "COL_AB_BROKEN", "group": "▸ Pivot Engine", "title": "Broken", "type": "color", "value": "#FFFFFF33", "default": "#FFFFFF33"}, {"key": "▸ Pivot Engine::Show Links", "var": "i_showLinks", "group": "▸ Pivot Engine", "title": "Show Links", "type": "bool", "value": false, "default": false, "tooltip": "Diagonal lines between opposite pivots"}, {"key": "▸ Pivot Engine::Normal (orange)", "var": "COL_LINK", "group": "▸ Pivot Engine", "title": "Normal (orange)", "type": "color", "value": "#FFA600CC", "default": "#FFA600CC"}, {"key": "▸ Pivot Engine::Inverted H<L (green)", "var": "COL_LINK_INV_H", "group": "▸ Pivot Engine", "title": "Inverted H<L (green)", "type": "color", "value": "#00FF00CC", "default": "#00FF00CC"}, {"key": "▸ Pivot Engine::Inverted L>H (red)", "var": "COL_LINK_INV_L", "group": "▸ Pivot Engine", "title": "Inverted L>H (red)", "type": "color", "value": "#FF0000CC", "default": "#FF0000CC"}, {"key": "▸ Pivot Engine::Anchor (blue)", "var": "COL_LINK_WHITE", "group": "▸ Pivot Engine", "title": "Anchor (blue)", "type": "color", "value": "#0000FFCC", "default": "#0000FFCC"}, {"key": "▸ Pivot Engine::No record (gray)", "var": "COL_LINK_GRAY", "group": "▸ Pivot Engine", "title": "No record (gray)", "type": "color", "value": "#808080CC", "default": "#808080CC"}, {"key": "▸ Pivot Engine::Show Boxes", "var": "i_showBoxes", "group": "▸ Pivot Engine", "title": "Show Boxes", "type": "bool", "value": false, "default": false, "tooltip": "Boxes between H↔L pivots"}, {"key": "▸ Pivot Engine::Normal Border", "var": "COL_PB_BRD", "group": "▸ Pivot Engine", "title": "Normal Border", "type": "color", "value": "#FFFF00B2", "default": "#FFFF00B2"}, {"key": "▸ Pivot Engine::Normal Fill", "var": "COL_PB_BG", "group": "▸ Pivot Engine", "title": "Normal Fill", "type": "color", "value": "#FFFF0019", "default": "#FFFF0019"}, {"key": "▸ Pivot Engine::Anchor Border", "var": "COL_PB_BLUE_BRD", "group": "▸ Pivot Engine", "title": "Anchor Border", "type": "color", "value": "#0000FFB2", "default": "#0000FFB2"}, {"key": "▸ Pivot Engine::Anchor Fill", "var": "COL_PB_BLUE_BG", "group": "▸ Pivot Engine", "title": "Anchor Fill", "type": "color", "value": "#0000FF19", "default": "#0000FF19"}], "styles": []};

module.exports = { pineMain, PINE_SETTINGS };

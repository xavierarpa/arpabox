// Auto-generated from Pine Script v5 by pine2js.
// Do not edit — regenerate from the .pine source.

const {
  PineRuntime, Series,
  isNa, nz, _add, _sub, _mul, _div, _mod, _neg, _cmp, _toNum,
  strTostring, str, format, ta, color, pineMath, array,
  barstate, timeframe, Strategy,
  line: lineStyle, label: labelStyle,
} = require('./pine-runtime');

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

  if (rt.state['bx_boxDraw'] === undefined) {
    rt.state['bx_boxDraw'] = null;
  }
  let bx_boxDraw = rt.state['bx_boxDraw'];
  if (rt.state['bx_midLine'] === undefined) {
    rt.state['bx_midLine'] = null;
  }
  let bx_midLine = rt.state['bx_midLine'];
  if (rt.state['bx_fibLine50'] === undefined) {
    rt.state['bx_fibLine50'] = null;
  }
  let bx_fibLine50 = rt.state['bx_fibLine50'];
  if (rt.state['bx_fibLine618'] === undefined) {
    rt.state['bx_fibLine618'] = null;
  }
  let bx_fibLine618 = rt.state['bx_fibLine618'];
  if (rt.state['bx_fibLine764'] === undefined) {
    rt.state['bx_fibLine764'] = null;
  }
  let bx_fibLine764 = rt.state['bx_fibLine764'];

  let GRP_VIS = '▸ Visual';
  rt.state['GRP_VIS'] = GRP_VIS;
  let i_showBoxes = rt.inputBool(true, 'Show Boxes', /*group*/ GRP_VIS);
  rt.state['i_showBoxes'] = i_showBoxes;
  let i_showMA = rt.inputBool(true, 'Show MA500', /*group*/ GRP_VIS);
  rt.state['i_showMA'] = i_showMA;
  let i_showFib = rt.inputBool(true, 'Show Fib Levels', /*group*/ GRP_VIS);
  rt.state['i_showFib'] = i_showFib;
  if ((bxBreak !== 0)) {
    if ((!isNa(bx_boxDraw))) {
      rt.boxSetBgcolor(bx_boxDraw, color.new(color.gray, 80));
      rt.boxSetBorderColor(bx_boxDraw, color.new(color.gray, 40));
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
  if ((i_showBoxes && (bx_phase !== PHASE_NONE))) {
    let bxCol = ((bx_phase === PHASE_BUILDING) ? color.new(color.purple, 75) : color.new(color.blue, 70));
    let bxBrd = ((bx_phase === PHASE_BUILDING) ? color.new(color.purple, 30) : color.new(color.blue, 20));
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
    let bxMid = _add(bx_bottom, _mul(_sub(bx_top, bx_bottom), 0.5));
    if ((!isNa(bx_midLine))) {
      rt.lineSetXy1(bx_midLine, bx_startIdx, bxMid);
      rt.lineSetXy2(bx_midLine, time, bxMid);
    }
     else {
      bx_midLine = rt.lineNew(bx_startIdx, bxMid, time, bxMid, /*color*/ color.new(color.yellow, 30), /*style*/ lineStyle.style_dashed, /*width*/ 1, /*xloc*/ rt.xloc.bar_time);
    }
  }
  if ((i_showFib && (bx_phase === PHASE_CONFIRMED))) {
    const [f50, f618, f764] = updateFibLevels(bx_top, bx_bottom, bx_dir);
    let fibCol = color.new(color.orange, 40);
    if ((!isNa(bx_fibLine50))) {
      rt.lineSetXy1(bx_fibLine50, bx_startIdx, f50);
      rt.lineSetXy2(bx_fibLine50, time, f50);
      rt.lineSetXy1(bx_fibLine618, bx_startIdx, f618);
      rt.lineSetXy2(bx_fibLine618, time, f618);
      rt.lineSetXy1(bx_fibLine764, bx_startIdx, f764);
      rt.lineSetXy2(bx_fibLine764, time, f764);
    }
     else {
      bx_fibLine50 = rt.lineNew(bx_startIdx, f50, time, f50, /*color*/ fibCol, /*style*/ lineStyle.style_dotted, /*width*/ 1, /*xloc*/ rt.xloc.bar_time);
      bx_fibLine618 = rt.lineNew(bx_startIdx, f618, time, f618, /*color*/ fibCol, /*style*/ lineStyle.style_dotted, /*width*/ 1, /*xloc*/ rt.xloc.bar_time);
      bx_fibLine764 = rt.lineNew(bx_startIdx, f764, time, f764, /*color*/ fibCol, /*style*/ lineStyle.style_dotted, /*width*/ 1, /*xloc*/ rt.xloc.bar_time);
    }
  }
  if (((bx_phase !== PHASE_NONE) && (!isNa(bx_boxDraw)))) {
    let bxLiveTop = ((bx_dir === DIR_UP) ? pineMath.max(bx_top, high) : bx_top);
    let bxLiveBottom = ((bx_dir === DIR_DOWN) ? pineMath.min(bx_bottom, low) : bx_bottom);
    rt.boxSetRight(bx_boxDraw, time);
    rt.boxSetTop(bx_boxDraw, bxLiveTop);
    rt.boxSetBottom(bx_boxDraw, bxLiveBottom);
    if ((!isNa(bx_midLine))) {
      let bxLiveMid = _add(bxLiveBottom, _mul(_sub(bxLiveTop, bxLiveBottom), 0.5));
      rt.lineSetXy1(bx_midLine, bx_startIdx, bxLiveMid);
      rt.lineSetXy2(bx_midLine, time, bxLiveMid);
    }
  }
  rt.plot((i_showMA ? ma500 : null), 'MA500', /*color*/ color.new('#ffffff', 0), /*linewidth*/ 4);
  rt.plotshape((sig_pendingA && (sig_dir === DIR_UP)), 'Sig A Long', /*location*/ rt.location.belowbar, /*style*/ rt.shape.labelup, /*color*/ color.new(color.teal, 20), /*text*/ 'A', /*textcolor*/ color.white, /*size*/ rt.size.small);
  rt.plotshape((sig_pendingA && (sig_dir === DIR_DOWN)), 'Sig A Short', /*location*/ rt.location.abovebar, /*style*/ rt.shape.labeldown, /*color*/ color.new(color.red, 20), /*text*/ 'A', /*textcolor*/ color.white, /*size*/ rt.size.small);
  rt.plotshape((sig_pendingB && (sig_dir === DIR_UP)), 'Sig B Long', /*location*/ rt.location.belowbar, /*style*/ rt.shape.labelup, /*color*/ color.new(color.teal, 40), /*text*/ 'B', /*textcolor*/ color.white, /*size*/ rt.size.small);
  rt.plotshape((sig_pendingB && (sig_dir === DIR_DOWN)), 'Sig B Short', /*location*/ rt.location.abovebar, /*style*/ rt.shape.labeldown, /*color*/ color.new(color.red, 40), /*text*/ 'B', /*textcolor*/ color.white, /*size*/ rt.size.small);

  rt.state['bx_boxDraw'] = bx_boxDraw;
  rt.state['bx_midLine'] = bx_midLine;
  rt.state['bx_fibLine50'] = bx_fibLine50;
  rt.state['bx_fibLine618'] = bx_fibLine618;
  rt.state['bx_fibLine764'] = bx_fibLine764;
}

const PINE_SETTINGS = {"strategy":"Visual","inputs":[{"key":"▸ Visual::Show Boxes","title":"Show Boxes","group":"▸ Visual","type":"bool","defval":true,"value":true},{"key":"▸ Visual::Show MA500","title":"Show MA500","group":"▸ Visual","type":"bool","defval":true,"value":true},{"key":"▸ Visual::Show Fib Levels","title":"Show Fib Levels","group":"▸ Visual","type":"bool","defval":true,"value":true}],"styles":[]};

module.exports = { pineMain, PINE_SETTINGS };
module.exports.PINE_DECL_KIND = "strategy";

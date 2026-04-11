"""Viewer — genera un HTML interactivo para visualizar artefactos del PineEngine.

Produce un chart de velas con lightweight-charts y overlay de boxes, lines, labels.
Incluye panel lateral con settings (Inputs + Styles) tipo TradingView.
"""

from __future__ import annotations

import json
from dataclasses import asdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .pine_engine import PineResult
from .runtime import BoxArtifact, LineArtifact, LabelArtifact


def generate_indicator_html(
    candles: list[dict[str, Any]],
    result: PineResult,
    settings: dict[str, Any],
    symbol: str = "Symbol",
) -> str:
    """Genera HTML self-contained con el chart del indicador."""

    # Preparar datos para JS
    candles_js = _prepare_candles(candles)
    boxes_js = _prepare_boxes(result.boxes, candles)
    lines_js = _prepare_lines(result.lines, candles)
    labels_js = _prepare_labels(result.labels, candles)
    settings_js = json.dumps(settings, ensure_ascii=False)
    title = result.indicator_name or "Pine Indicator"

    return _HTML_TEMPLATE.format(
        title=_esc(title),
        symbol=_esc(symbol),
        bar_count=result.bar_count,
        box_count=len(result.boxes),
        line_count=len(result.lines),
        label_count=len(result.labels),
        candles_json=candles_js,
        boxes_json=boxes_js,
        lines_json=lines_js,
        labels_json=labels_js,
        settings_json=settings_js,
    )


def save_indicator_html(
    candles: list[dict[str, Any]],
    result: PineResult,
    settings: dict[str, Any],
    output_path: Path,
    symbol: str = "Symbol",
) -> Path:
    """Genera y guarda el HTML del indicador."""
    html = generate_indicator_html(candles, result, settings, symbol)
    output_path.write_text(html, encoding="utf-8")
    return output_path


# ─── Data preparation ────────────────────────────────────────────────────────

def _parse_time(t: Any) -> int:
    """Convierte un timestamp a epoch seconds (UTC)."""
    if isinstance(t, (int, float)):
        # Ya es epoch — si es ms, convertir a s
        return int(t) if t > 1e12 else int(t)
    if isinstance(t, str):
        # ISO format
        try:
            dt = datetime.fromisoformat(t.replace("Z", "+00:00"))
            return int(dt.timestamp())
        except ValueError:
            return 0
    return 0


def _prepare_candles(candles: list[dict[str, Any]]) -> str:
    out = []
    for c in candles:
        t = _parse_time(c.get("t", c.get("time", c.get("fromDate", 0))))
        o = c.get("o", c.get("open", 0))
        h = c.get("h", c.get("high", 0))
        l = c.get("l", c.get("low", 0))
        cl = c.get("c", c.get("close", 0))
        out.append({"time": t, "open": o, "high": h, "low": l, "close": cl})
    return json.dumps(out)


def _bar_to_time(bar_idx: int, candles: list[dict[str, Any]]) -> int:
    """Convierte bar_index a timestamp usando las velas."""
    if 0 <= bar_idx < len(candles):
        c = candles[bar_idx]
        return _parse_time(c.get("t", c.get("time", c.get("fromDate", 0))))
    # Extrapolar si está fuera de rango
    if candles:
        last_t = _parse_time(candles[-1].get("t", candles[-1].get("time", candles[-1].get("fromDate", 0))))
        if len(candles) > 1:
            prev_t = _parse_time(candles[-2].get("t", candles[-2].get("time", candles[-2].get("fromDate", 0))))
            delta = last_t - prev_t
        else:
            delta = 86400
        return last_t + delta * (bar_idx - len(candles) + 1)
    return 0


def _resolve_x(value: Any, xloc: str, candles: list[dict[str, Any]]) -> int | None:
    """Resuelve coordenada X a timestamp. Devuelve None si el valor es na."""
    if value is None:
        return None
    if xloc == "bar_time":
        return _parse_time(value)
    # bar_index
    return _bar_to_time(int(value), candles)


def _prepare_boxes(boxes: list[BoxArtifact], candles: list[dict[str, Any]]) -> str:
    out = []
    for b in boxes:
        if b.left is None or b.right is None or b.top is None or b.bottom is None:
            continue
        t1 = _resolve_x(b.left, b.xloc, candles)
        t2 = _resolve_x(b.right, b.xloc, candles)
        if t1 is None or t2 is None:
            continue
        out.append({
            "t1": t1,
            "t2": t2,
            "top": b.top,
            "bottom": b.bottom,
            "borderColor": b.border_color or "rgba(128,128,128,0.5)",
            "bgColor": b.bgcolor or "rgba(128,128,128,0.1)",
            "borderWidth": b.border_width,
        })
    return json.dumps(out)


def _prepare_lines(lines: list[LineArtifact], candles: list[dict[str, Any]]) -> str:
    out = []
    for ln in lines:
        if ln.x1 is None or ln.y1 is None or ln.x2 is None or ln.y2 is None:
            continue
        t1 = _resolve_x(ln.x1, ln.xloc, candles)
        t2 = _resolve_x(ln.x2, ln.xloc, candles)
        if t1 is None or t2 is None:
            continue
        out.append({
            "t1": t1,
            "y1": ln.y1,
            "t2": t2,
            "y2": ln.y2,
            "color": ln.color or "rgba(255,255,255,0.5)",
            "style": ln.style,
            "width": ln.width,
        })
    return json.dumps(out)


def _prepare_labels(labels: list[LabelArtifact], candles: list[dict[str, Any]]) -> str:
    out = []
    for lb in labels:
        if lb.x is None or lb.y is None:
            continue
        t = _resolve_x(lb.x, lb.xloc, candles)
        if t is None:
            continue
        out.append({
            "t": t,
            "y": lb.y,
            "text": lb.text or "",
            "color": lb.color or "rgba(255,255,255,0.8)",
            "textcolor": lb.textcolor or "#ffffff",
            "style": lb.style,
        })
    return json.dumps(out)


def _esc(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


# ─── HTML Template ───────────────────────────────────────────────────────────

_HTML_TEMPLATE = r"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>{title} — PineEngine Viewer</title>
<script src="https://unpkg.com/lightweight-charts@4.2.2/dist/lightweight-charts.standalone.production.js"></script>
<style>
* {{ margin:0; padding:0; box-sizing:border-box; }}
body {{ background:#1a1a2e; color:#e0e0e0; font-family:'Segoe UI',system-ui,sans-serif; display:flex; height:100vh; overflow:hidden; }}

/* ─── Panel lateral ─── */
#sidebar {{ width:300px; background:#16213e; border-right:1px solid #333; display:flex; flex-direction:column; overflow:hidden; flex-shrink:0; }}
#sidebar .header {{ padding:12px 16px; border-bottom:1px solid #333; }}
#sidebar .header h2 {{ font-size:14px; color:#3b82f6; margin-bottom:4px; }}
#sidebar .header .meta {{ font-size:11px; color:#888; }}
.tabs {{ display:flex; border-bottom:1px solid #333; }}
.tab {{ flex:1; padding:8px; text-align:center; cursor:pointer; font-size:12px; color:#888; border-bottom:2px solid transparent; transition:all .2s; }}
.tab.active {{ color:#3b82f6; border-bottom-color:#3b82f6; }}
.tab:hover {{ color:#e0e0e0; }}
.tab-content {{ flex:1; overflow-y:auto; padding:8px 12px; }}
.tab-panel {{ display:none; }}
.tab-panel.active {{ display:block; }}

/* ─── Input groups ─── */
.group-header {{ font-size:11px; font-weight:600; color:#3b82f6; padding:8px 0 4px; border-bottom:1px solid #222; margin-top:8px; }}
.input-row {{ display:flex; align-items:center; justify-content:space-between; padding:4px 0; font-size:12px; }}
.input-row label {{ flex:1; color:#ccc; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }}
.input-row input[type="checkbox"] {{ accent-color:#3b82f6; }}
.input-row input[type="number"] {{ width:70px; background:#0f3460; border:1px solid #444; color:#e0e0e0; padding:2px 4px; border-radius:3px; font-size:11px; }}
.input-row select {{ background:#0f3460; border:1px solid #444; color:#e0e0e0; padding:2px 4px; border-radius:3px; font-size:11px; max-width:120px; }}
.input-row .tooltip {{ cursor:help; color:#666; margin-left:4px; font-size:10px; }}

/* ─── Style rows ─── */
.style-row {{ display:flex; align-items:center; gap:8px; padding:3px 0; font-size:12px; }}
.style-row label {{ flex:1; color:#ccc; }}
.style-row input[type="color"] {{ width:28px; height:22px; border:1px solid #444; border-radius:3px; cursor:pointer; background:transparent; padding:0; }}
.style-row select {{ background:#0f3460; border:1px solid #444; color:#e0e0e0; padding:2px 4px; border-radius:3px; font-size:11px; }}

/* ─── Chart area ─── */
#main {{ flex:1; display:flex; flex-direction:column; overflow:hidden; }}
#toolbar {{ display:flex; align-items:center; padding:6px 12px; gap:12px; background:#16213e; border-bottom:1px solid #333; font-size:12px; }}
#toolbar .stat {{ color:#888; }}
#toolbar .stat b {{ color:#e0e0e0; }}
#chartContainer {{ flex:1; position:relative; }}
#ohlcLegend {{ position:absolute; top:8px; left:12px; z-index:10; font-size:11px; color:#888; pointer-events:none; }}
</style>
</head>
<body>

<!-- Panel lateral con Settings -->
<div id="sidebar">
  <div class="header">
    <h2>{title}</h2>
    <div class="meta">{symbol} · {bar_count} bars</div>
  </div>
  <div class="tabs">
    <div class="tab active" onclick="switchTab('inputs')">Inputs</div>
    <div class="tab" onclick="switchTab('styles')">Styles</div>
  </div>
  <div class="tab-content">
    <div id="inputsPanel" class="tab-panel active"></div>
    <div id="stylesPanel" class="tab-panel"></div>
  </div>
</div>

<!-- Chart principal -->
<div id="main">
  <div id="toolbar">
    <span class="stat">Boxes: <b>{box_count}</b></span>
    <span class="stat">Lines: <b>{line_count}</b></span>
    <span class="stat">Labels: <b>{label_count}</b></span>
  </div>
  <div id="chartContainer">
    <div id="ohlcLegend"></div>
  </div>
</div>

<script>
// ─── Data ───
const CANDLES = {candles_json};
const BOXES = {boxes_json};
const LINES = {lines_json};
const LABELS = {labels_json};
const SETTINGS = {settings_json};

// ─── Settings Panel ───
function switchTab(name) {{
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
  event.target.classList.add('active');
  document.getElementById(name + 'Panel').classList.add('active');
}}

function buildInputsPanel() {{
  const panel = document.getElementById('inputsPanel');
  let html = '';
  let currentGroup = '';
  for (const inp of SETTINGS.inputs || []) {{
    if (inp.group !== currentGroup) {{
      currentGroup = inp.group;
      html += `<div class="group-header">${{currentGroup || 'General'}}</div>`;
    }}
    const tip = inp.tooltip ? `<span class="tooltip" title="${{inp.tooltip}}">&#9432;</span>` : '';
    if (inp.type === 'bool') {{
      const chk = inp.value ? 'checked' : '';
      html += `<div class="input-row"><label>${{inp.title}}${{tip}}</label><input type="checkbox" ${{chk}} data-key="${{inp.key}}"></div>`;
    }} else if (inp.type === 'int' || inp.type === 'float') {{
      const step = inp.step || (inp.type === 'int' ? 1 : 0.01);
      const min = inp.min != null ? `min="${{inp.min}}"` : '';
      const max = inp.max != null ? `max="${{inp.max}}"` : '';
      html += `<div class="input-row"><label>${{inp.title}}${{tip}}</label><input type="number" value="${{inp.value}}" step="${{step}}" ${{min}} ${{max}} data-key="${{inp.key}}"></div>`;
    }} else if (inp.type === 'string' && inp.options) {{
      let opts = inp.options.map(o => `<option value="${{o}}" ${{o === inp.value ? 'selected' : ''}}>${{o}}</option>`).join('');
      html += `<div class="input-row"><label>${{inp.title}}${{tip}}</label><select data-key="${{inp.key}}">${{opts}}</select></div>`;
    }} else {{
      html += `<div class="input-row"><label>${{inp.title}}${{tip}}</label><span style="color:#888">${{inp.value}}</span></div>`;
    }}
  }}
  panel.innerHTML = html;
}}

function buildStylesPanel() {{
  const panel = document.getElementById('stylesPanel');
  let html = '';
  for (const st of SETTINGS.styles || []) {{
    if (st.type === 'color') {{
      // Extraer hex sin alpha para el color picker
      const hex6 = st.value.substring(0, 7);
      html += `<div class="style-row"><label>${{st.name}}</label><input type="color" value="${{hex6}}" data-key="${{st.key}}"></div>`;
    }} else if (st.type === 'string') {{
      html += `<div class="style-row"><label>${{st.name}}</label>
        <select data-key="${{st.key}}">
          <option value="solid" ${{st.value==='solid'?'selected':''}}>Solid</option>
          <option value="dashed" ${{st.value==='dashed'?'selected':''}}>Dashed</option>
          <option value="dotted" ${{st.value==='dotted'?'selected':''}}>Dotted</option>
        </select></div>`;
    }}
  }}
  panel.innerHTML = html;
}}

// ─── Chart ───
const container = document.getElementById('chartContainer');
const chart = LightweightCharts.createChart(container, {{
  width: container.clientWidth,
  height: container.clientHeight,
  layout: {{ background: {{ type: 'solid', color: '#1a1a2e' }}, textColor: '#888' }},
  grid: {{ vertLines: {{ color: '#1f2937' }}, horzLines: {{ color: '#1f2937' }} }},
  crosshair: {{ mode: LightweightCharts.CrosshairMode.Normal }},
  timeScale: {{ timeVisible: true, borderColor: '#333' }},
  rightPriceScale: {{ borderColor: '#333' }},
}});

const candleSeries = chart.addCandlestickSeries({{
  upColor: '#22c55e', downColor: '#ef4444',
  borderUpColor: '#22c55e', borderDownColor: '#ef4444',
  wickUpColor: '#22c55e', wickDownColor: '#ef4444',
}});
candleSeries.setData(CANDLES);

// ─── OHLC Legend ───
const ohlcEl = document.getElementById('ohlcLegend');
chart.subscribeCrosshairMove(param => {{
  if (!param.time || !param.seriesData) {{ ohlcEl.innerHTML = ''; return; }}
  const d = param.seriesData.get(candleSeries);
  if (!d) return;
  const up = d.close >= d.open;
  const c = up ? '#22c55e' : '#ef4444';
  ohlcEl.innerHTML = `<span style="color:${{c}}">O ${{d.open.toFixed(2)}} H ${{d.high.toFixed(2)}} L ${{d.low.toFixed(2)}} C ${{d.close.toFixed(2)}}</span>`;
}});

// ─── Box Primitive (Canvas) ───
class BoxPaneRenderer {{
  constructor(data) {{ this._data = data; }}
  draw(target) {{
    target.useMediaCoordinateSpace(({{ context: ctx }}) => {{
      for (const bx of this._data.boxes) {{
        ctx.fillStyle = bx.bgColor;
        ctx.fillRect(bx.x1, bx.yTop, bx.x2 - bx.x1, bx.yBot - bx.yTop);
        ctx.strokeStyle = bx.borderColor;
        ctx.lineWidth = bx.borderWidth;
        ctx.setLineDash([]);
        ctx.strokeRect(bx.x1, bx.yTop, bx.x2 - bx.x1, bx.yBot - bx.yTop);
      }}
    }});
  }}
}}

class BoxPaneView {{
  constructor(source) {{ this._source = source; this._data = {{ boxes: [] }}; }}
  update() {{
    const ts = this._source._chart?.timeScale();
    const series = this._source._series;
    if (!ts || !series) return;
    this._data.boxes = this._source._boxes.map(bx => ({{
      x1: ts.timeToCoordinate(bx.t1) || 0,
      x2: ts.timeToCoordinate(bx.t2) || 0,
      yTop: series.priceToCoordinate(bx.top) || 0,
      yBot: series.priceToCoordinate(bx.bottom) || 0,
      bgColor: bx.bgColor,
      borderColor: bx.borderColor,
      borderWidth: bx.borderWidth,
    }})).filter(b => b.yTop !== 0 && b.yBot !== 0);
  }}
  renderer() {{ return new BoxPaneRenderer(this._data); }}
  zOrder() {{ return 'bottom'; }}
}}

class BoxPrimitive {{
  constructor(boxes) {{
    this._boxes = boxes;
    this._chart = null;
    this._series = null;
    this._paneViews = [new BoxPaneView(this)];
  }}
  attached(p) {{ this._chart = p.chart; this._series = p.series; this._requestUpdate = p.requestUpdate; }}
  detached() {{ this._chart = null; this._series = null; }}
  updateAllViews() {{ this._paneViews.forEach(v => v.update()); }}
  paneViews() {{ return this._paneViews; }}
}}

// ─── Line Primitive (Canvas) ───
class LinePaneRenderer {{
  constructor(data) {{ this._data = data; }}
  draw(target) {{
    target.useMediaCoordinateSpace(({{ context: ctx }}) => {{
      for (const ln of this._data.lines) {{
        ctx.beginPath();
        ctx.strokeStyle = ln.color;
        ctx.lineWidth = ln.width;
        if (ln.style === 'dashed') ctx.setLineDash([6, 3]);
        else if (ln.style === 'dotted') ctx.setLineDash([2, 2]);
        else ctx.setLineDash([]);
        ctx.moveTo(ln.x1, ln.y1);
        ctx.lineTo(ln.x2, ln.y2);
        ctx.stroke();
      }}
      ctx.setLineDash([]);
    }});
  }}
}}

class LinePaneView {{
  constructor(source) {{ this._source = source; this._data = {{ lines: [] }}; }}
  update() {{
    const ts = this._source._chart?.timeScale();
    const series = this._source._series;
    if (!ts || !series) return;
    this._data.lines = this._source._lines.map(ln => ({{
      x1: ts.timeToCoordinate(ln.t1) || 0,
      y1: series.priceToCoordinate(ln.y1) || 0,
      x2: ts.timeToCoordinate(ln.t2) || 0,
      y2: series.priceToCoordinate(ln.y2) || 0,
      color: ln.color,
      style: ln.style,
      width: ln.width,
    }})).filter(l => l.x1 !== 0 || l.x2 !== 0);
  }}
  renderer() {{ return new LinePaneRenderer(this._data); }}
  zOrder() {{ return 'normal'; }}
}}

class LinePrimitive {{
  constructor(lines) {{
    this._lines = lines;
    this._chart = null;
    this._series = null;
    this._paneViews = [new LinePaneView(this)];
  }}
  attached(p) {{ this._chart = p.chart; this._series = p.series; this._requestUpdate = p.requestUpdate; }}
  detached() {{ this._chart = null; this._series = null; }}
  updateAllViews() {{ this._paneViews.forEach(v => v.update()); }}
  paneViews() {{ return this._paneViews; }}
}}

// ─── Label Primitive (Canvas) ───
class LabelPaneRenderer {{
  constructor(data) {{ this._data = data; }}
  draw(target) {{
    target.useMediaCoordinateSpace(({{ context: ctx }}) => {{
      ctx.textAlign = 'center';
      for (const lb of this._data.labels) {{
        if (lb.x === 0) continue;
        ctx.fillStyle = lb.textcolor;
        ctx.font = '10px Segoe UI, sans-serif';
        const yOff = lb.style === 'label_up' ? 12 : -6;
        ctx.fillText(lb.text, lb.x, lb.y + yOff);
        ctx.beginPath();
        ctx.arc(lb.x, lb.y, 2, 0, Math.PI * 2);
        ctx.fillStyle = lb.color || lb.textcolor;
        ctx.fill();
      }}
    }});
  }}
}}

class LabelPaneView {{
  constructor(source) {{ this._source = source; this._data = {{ labels: [] }}; }}
  update() {{
    const ts = this._source._chart?.timeScale();
    const series = this._source._series;
    if (!ts || !series) return;
    this._data.labels = this._source._labels.map(lb => ({{
      x: ts.timeToCoordinate(lb.t) || 0,
      y: series.priceToCoordinate(lb.y) || 0,
      text: lb.text,
      color: lb.color,
      textcolor: lb.textcolor,
      style: lb.style,
    }})).filter(l => l.x !== 0);
  }}
  renderer() {{ return new LabelPaneRenderer(this._data); }}
  zOrder() {{ return 'top'; }}
}}

class LabelPrimitive {{
  constructor(labels) {{
    this._labels = labels;
    this._chart = null;
    this._series = null;
    this._paneViews = [new LabelPaneView(this)];
  }}
  attached(p) {{ this._chart = p.chart; this._series = p.series; this._requestUpdate = p.requestUpdate; }}
  detached() {{ this._chart = null; this._series = null; }}
  updateAllViews() {{ this._paneViews.forEach(v => v.update()); }}
  paneViews() {{ return this._paneViews; }}
}}

// ─── Attach primitives ───
if (BOXES.length > 0) {{
  candleSeries.attachPrimitive(new BoxPrimitive(BOXES));
}}
if (LINES.length > 0) {{
  candleSeries.attachPrimitive(new LinePrimitive(LINES));
}}
if (LABELS.length > 0) {{
  candleSeries.attachPrimitive(new LabelPrimitive(LABELS));
}}

// ─── Build panels ───
buildInputsPanel();
buildStylesPanel();

// ─── Resize ───
const ro = new ResizeObserver(() => {{
  chart.applyOptions({{ width: container.clientWidth, height: container.clientHeight }});
}});
ro.observe(container);

// Fit content
chart.timeScale().fitContent();
</script>
</body>
</html>"""

/**
 * DrawingManager — handles drawing tools, canvas overlay, undo/redo,
 * hit testing, dragging, and magnet snap.
 *
 * Operates on a transparent canvas overlaid on the chart container.
 * Drawings are stored per-trade in an in-memory map.
 */
import { signal, Signal, WritableSignal } from '@angular/core';
import { IChartApi, ISeriesApi, SeriesType, Time } from 'lightweight-charts';
import {
  DrawingObject,
  DrawingToolType,
  DrawingPoints,
  DrawingSnapshot,
  MagnetSnap,
  ChartCandle,
  DRAWING_TOOL_COLORS,
} from '../models/trade-viewer.models';

const UNDO_MAX = 50;
const HANDLE_RADIUS = 6;

export class DrawingManager {
  private chart: IChartApi | null = null;
  private series: ISeriesApi<SeriesType> | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private candles: ChartCandle[] = [];

  /** All drawings keyed by trade index */
  private drawingsByTrade = new Map<number, DrawingObject[]>();
  private undoStacks = new Map<number, DrawingSnapshot[]>();
  private redoStacks = new Map<number, DrawingSnapshot[]>();

  private currentTradeIdx = -1;
  private nextObjId = 1;

  // Reactive signals for UI binding
  readonly activeTool: WritableSignal<DrawingToolType | null> = signal(null);
  readonly selectedId: WritableSignal<string | null> = signal(null);
  readonly drawings: WritableSignal<DrawingObject[]> = signal([]);
  readonly magnetActive: WritableSignal<boolean> = signal(false);
  readonly magnetSnap: WritableSignal<MagnetSnap | null> = signal(null);

  // Drawing in progress
  private drawStart: { time: Time; price: number } | null = null;
  private drawPreview: { time: Time; price: number } | null = null;

  // Dragging state
  private dragging = false;
  private dragHandle: string | null = null;
  private dragOrigin: Record<string, number | Time> = {};

  // Redraw scheduling
  private redrawScheduled = false;

  attach(
    chart: IChartApi,
    series: ISeriesApi<SeriesType>,
    canvas: HTMLCanvasElement,
    candles: ChartCandle[],
  ): void {
    this.chart = chart;
    this.series = series;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.candles = candles;
    this.resizeCanvas();
  }

  detach(): void {
    this.chart = null;
    this.series = null;
    this.canvas = null;
    this.ctx = null;
  }

  setTradeIndex(idx: number): void {
    this.currentTradeIdx = idx;
    this.selectedId.set(null);
    this.drawStart = null;
    this.drawPreview = null;
    this.syncDrawingsSignal();
    this.scheduleRedraw();
  }

  setCandles(candles: ChartCandle[]): void {
    this.candles = candles;
  }

  // ── Tool selection ─────────────────────────────────────────────

  setTool(tool: DrawingToolType | null): void {
    this.activeTool.set(tool);
    this.drawStart = null;
    this.drawPreview = null;
    if (tool) {
      this.selectedId.set(null);
    }
    this.scheduleRedraw();
  }

  // ── Drawing CRUD ───────────────────────────────────────────────

  private getCurrentDrawings(): DrawingObject[] {
    if (!this.drawingsByTrade.has(this.currentTradeIdx)) {
      this.drawingsByTrade.set(this.currentTradeIdx, []);
    }
    return this.drawingsByTrade.get(this.currentTradeIdx)!;
  }

  private syncDrawingsSignal(): void {
    this.drawings.set([...this.getCurrentDrawings()]);
  }

  private genId(): string {
    return `obj_${this.nextObjId++}`;
  }

  private countByType(type: DrawingToolType): number {
    return this.getCurrentDrawings().filter(d => d.type === type).length;
  }

  private toolName(type: DrawingToolType): string {
    const names: Record<DrawingToolType, string> = {
      hline: 'H-Line', box: 'Box', trendline: 'Trendline',
      metric: 'Metric', long_op: 'Long Op', short_op: 'Short Op',
    };
    return `${names[type]} ${this.countByType(type) + 1}`;
  }

  deleteDrawing(id: string): void {
    this.saveUndoSnapshot();
    const list = this.getCurrentDrawings();
    const idx = list.findIndex(d => d.id === id);
    if (idx < 0) return;
    if (this.selectedId() === id) this.selectedId.set(null);
    list.splice(idx, 1);
    this.syncDrawingsSignal();
    this.scheduleRedraw();
  }

  toggleVisibility(id: string): void {
    const d = this.getCurrentDrawings().find(x => x.id === id);
    if (!d) return;
    d.visible = !d.visible;
    this.syncDrawingsSignal();
    this.scheduleRedraw();
  }

  selectDrawing(id: string | null): void {
    const prev = this.selectedId();
    for (const d of this.getCurrentDrawings()) {
      d.selected = d.id === id;
    }
    this.selectedId.set(id);
    if (prev !== id) this.scheduleRedraw();
  }

  clearAll(): void {
    this.saveUndoSnapshot();
    this.drawingsByTrade.set(this.currentTradeIdx, []);
    this.selectedId.set(null);
    this.syncDrawingsSignal();
    this.scheduleRedraw();
  }

  // ── Undo / Redo ────────────────────────────────────────────────

  private saveUndoSnapshot(): void {
    if (!this.undoStacks.has(this.currentTradeIdx)) {
      this.undoStacks.set(this.currentTradeIdx, []);
    }
    const stack = this.undoStacks.get(this.currentTradeIdx)!;
    const snap = this.getCurrentDrawings().map(d => ({
      id: d.id, type: d.type, name: d.name, visible: d.visible,
      locked: d.locked, tradeIndex: d.tradeIndex,
      points: JSON.parse(JSON.stringify(d.points)),
      style: JSON.parse(JSON.stringify(d.style)),
    }));
    stack.push(snap);
    if (stack.length > UNDO_MAX) stack.shift();
    this.redoStacks.set(this.currentTradeIdx, []);
  }

  undo(): void {
    const stack = this.undoStacks.get(this.currentTradeIdx);
    if (!stack?.length) {
      // Fallback: remove last drawing
      const list = this.getCurrentDrawings();
      if (list.length) list.pop();
      this.syncDrawingsSignal();
      this.scheduleRedraw();
      return;
    }
    // Save current to redo
    if (!this.redoStacks.has(this.currentTradeIdx)) {
      this.redoStacks.set(this.currentTradeIdx, []);
    }
    const redoStack = this.redoStacks.get(this.currentTradeIdx)!;
    redoStack.push(this.getCurrentDrawings().map(d => ({
      id: d.id, type: d.type, name: d.name, visible: d.visible,
      locked: d.locked, tradeIndex: d.tradeIndex,
      points: JSON.parse(JSON.stringify(d.points)),
      style: JSON.parse(JSON.stringify(d.style)),
    })));

    const snap = stack.pop()!;
    this.drawingsByTrade.set(this.currentTradeIdx, snap.map(d => ({
      ...d, selected: false, runtime: {},
    } as unknown as DrawingObject)));
    this.selectedId.set(null);
    this.syncDrawingsSignal();
    this.scheduleRedraw();
  }

  redo(): void {
    const stack = this.redoStacks.get(this.currentTradeIdx);
    if (!stack?.length) return;

    // Save current to undo
    if (!this.undoStacks.has(this.currentTradeIdx)) {
      this.undoStacks.set(this.currentTradeIdx, []);
    }
    this.undoStacks.get(this.currentTradeIdx)!.push(
      this.getCurrentDrawings().map(d => ({
        id: d.id, type: d.type, name: d.name, visible: d.visible,
        locked: d.locked, tradeIndex: d.tradeIndex,
        points: JSON.parse(JSON.stringify(d.points)),
        style: JSON.parse(JSON.stringify(d.style)),
      }))
    );

    const snap = stack.pop()!;
    this.drawingsByTrade.set(this.currentTradeIdx, snap.map(d => ({
      ...d, selected: false,
    } as unknown as DrawingObject)));
    this.selectedId.set(null);
    this.syncDrawingsSignal();
    this.scheduleRedraw();
  }

  // ── Magnet snap ────────────────────────────────────────────────

  snapToCandle(time: Time, cursorPrice: number): MagnetSnap | null {
    const bar = this.candles.find(c => c.time === time);
    if (!bar) return null;

    const levels = [
      { price: bar.open, label: 'O' },
      { price: bar.high, label: 'H' },
      { price: bar.low, label: 'L' },
      { price: bar.close, label: 'C' },
    ];

    let best = levels[0];
    let bestDist = Math.abs(cursorPrice - best.price);
    for (const lvl of levels) {
      const dist = Math.abs(cursorPrice - lvl.price);
      if (dist < bestDist) {
        bestDist = dist;
        best = lvl;
      }
    }
    return { time, price: best.price, label: best.label };
  }

  // ── Mouse event handlers ───────────────────────────────────────

  handleClick(time: Time, price: number): void {
    const tool = this.activeTool();
    if (!tool) {
      // Try selecting a drawing via hit test
      const hitId = this.hitTest(time, price);
      this.selectDrawing(hitId);
      return;
    }

    if (this.magnetActive()) {
      const snap = this.snapToCandle(time, price);
      if (snap) {
        time = snap.time;
        price = snap.price;
      }
    }

    if (tool === 'hline') {
      this.createHLine(price);
      return;
    }

    // Two-point tools
    if (!this.drawStart) {
      this.drawStart = { time, price };
      return;
    }

    this.createTwoPointDrawing(tool, this.drawStart.time, this.drawStart.price, time, price);
    this.drawStart = null;
    this.drawPreview = null;
    this.activeTool.set(null);
  }

  handleMove(time: Time, price: number): void {
    if (this.magnetActive() && (this.activeTool() || this.dragging)) {
      const snap = this.snapToCandle(time, price);
      if (snap) {
        this.magnetSnap.set({
          ...snap,
          x: this.timeToCoord(snap.time) ?? undefined,
          y: this.priceToCoord(snap.price) ?? undefined,
        });
        time = snap.time;
        price = snap.price;
      } else {
        this.magnetSnap.set(null);
      }
    } else {
      this.magnetSnap.set(null);
    }

    if (this.drawStart) {
      this.drawPreview = { time, price };
      this.scheduleRedraw();
      return;
    }

    if (this.dragging && this.selectedId()) {
      this.handleDrag(time, price);
      return;
    }
  }

  handleMouseDown(time: Time, price: number): void {
    if (this.activeTool()) return;

    const hitId = this.hitTest(time, price);
    if (hitId) {
      this.selectDrawing(hitId);
      const d = this.getCurrentDrawings().find(x => x.id === hitId);
      if (d) {
        this.saveUndoSnapshot();
        this.dragging = true;
        this.dragHandle = this.detectHandle(d, time, price);
        this.dragOrigin = {
          cursorTime: time as number,
          cursorPrice: price,
          ...(d.points.price != null && { price: d.points.price }),
          ...(d.points.time1 != null && { time1: d.points.time1 as number }),
          ...(d.points.price1 != null && { price1: d.points.price1 }),
          ...(d.points.time2 != null && { time2: d.points.time2 as number }),
          ...(d.points.price2 != null && { price2: d.points.price2 }),
        };
      }
    }
  }

  handleMouseUp(): void {
    this.dragging = false;
    this.dragHandle = null;
    this.dragOrigin = {};
  }

  // ── Creation helpers ───────────────────────────────────────────

  private createHLine(price: number): void {
    this.saveUndoSnapshot();
    const obj: DrawingObject = {
      id: this.genId(),
      type: 'hline',
      name: this.toolName('hline'),
      visible: true,
      locked: false,
      selected: false,
      tradeIndex: this.currentTradeIdx,
      points: { price },
      style: { color: DRAWING_TOOL_COLORS.hline, lineWidth: 1, lineStyle: 'dashed' },
    };
    this.getCurrentDrawings().push(obj);
    this.syncDrawingsSignal();
    this.activeTool.set(null);
    this.scheduleRedraw();
  }

  private createTwoPointDrawing(
    type: DrawingToolType, t1: Time, p1: number, t2: Time, p2: number,
  ): void {
    this.saveUndoSnapshot();
    const style = {
      color: DRAWING_TOOL_COLORS[type],
      lineWidth: type === 'metric' ? 1 : 1.5,
      lineStyle: 'solid' as const,
      ...(type === 'long_op' && { direction: 'long' as const }),
      ...(type === 'short_op' && { direction: 'short' as const }),
    };
    const obj: DrawingObject = {
      id: this.genId(),
      type,
      name: this.toolName(type),
      visible: true,
      locked: false,
      selected: false,
      tradeIndex: this.currentTradeIdx,
      points: { time1: t1, price1: p1, time2: t2, price2: p2 },
      style,
    };
    this.getCurrentDrawings().push(obj);
    this.syncDrawingsSignal();
    this.scheduleRedraw();
  }

  // ── Hit testing ────────────────────────────────────────────────

  private hitTest(time: Time, price: number): string | null {
    const x = this.timeToCoord(time);
    const y = this.priceToCoord(price);
    if (x == null || y == null) return null;

    // Iterate in reverse (top-most first)
    const drawings = this.getCurrentDrawings();
    for (let i = drawings.length - 1; i >= 0; i--) {
      const d = drawings[i];
      if (!d.visible) continue;
      if (this.isHit(d, x, y)) return d.id;
    }
    return null;
  }

  private isHit(d: DrawingObject, x: number, y: number): boolean {
    const threshold = 8;

    if (d.type === 'hline') {
      const py = this.priceToCoord(d.points.price!);
      return py != null && Math.abs(y - py) < threshold;
    }

    const x1 = this.timeToCoord(d.points.time1!);
    const y1 = this.priceToCoord(d.points.price1!);
    const x2 = this.timeToCoord(d.points.time2!);
    const y2 = this.priceToCoord(d.points.price2!);
    if (x1 == null || y1 == null || x2 == null || y2 == null) return false;

    if (d.type === 'box' || d.type === 'metric' || d.type === 'long_op' || d.type === 'short_op') {
      const minX = Math.min(x1, x2) - threshold;
      const maxX = Math.max(x1, x2) + threshold;
      const minY = Math.min(y1, y2) - threshold;
      const maxY = Math.max(y1, y2) + threshold;
      return x >= minX && x <= maxX && y >= minY && y <= maxY;
    }

    if (d.type === 'trendline') {
      return this.distToSegment(x, y, x1, y1, x2, y2) < threshold;
    }

    return false;
  }

  private distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  private detectHandle(d: DrawingObject, time: Time, price: number): string {
    const threshold = 12;

    if (d.type === 'hline') {
      return 'price';
    }

    const x = this.timeToCoord(time);
    const y = this.priceToCoord(price);
    const x1 = this.timeToCoord(d.points.time1!);
    const y1 = this.priceToCoord(d.points.price1!);
    const x2 = this.timeToCoord(d.points.time2!);
    const y2 = this.priceToCoord(d.points.price2!);

    if (x != null && y != null && x1 != null && y1 != null && x2 != null && y2 != null) {
      if (Math.hypot(x - x1, y - y1) < threshold) return 'p1';
      if (Math.hypot(x - x2, y - y2) < threshold) return 'p2';
    }
    return 'body';
  }

  // ── Dragging ───────────────────────────────────────────────────

  private handleDrag(time: Time, price: number): void {
    const d = this.getCurrentDrawings().find(x => x.id === this.selectedId());
    if (!d) return;

    if (this.magnetActive()) {
      const snap = this.snapToCandle(time, price);
      if (snap) {
        time = snap.time;
        price = snap.price;
      }
    }

    if (d.type === 'hline') {
      d.points.price = price;
    } else if (this.dragHandle === 'p1') {
      d.points.time1 = time;
      d.points.price1 = price;
    } else if (this.dragHandle === 'p2') {
      d.points.time2 = time;
      d.points.price2 = price;
    } else {
      // Body drag — translate all points
      const dt = (time as number) - (this.dragOrigin['cursorTime'] as number);
      const dp = price - (this.dragOrigin['cursorPrice'] as number);
      if (d.points.time1 != null) d.points.time1 = ((this.dragOrigin['time1'] as number) + dt) as Time;
      if (d.points.price1 != null) d.points.price1 = (this.dragOrigin['price1'] as number) + dp;
      if (d.points.time2 != null) d.points.time2 = ((this.dragOrigin['time2'] as number) + dt) as Time;
      if (d.points.price2 != null) d.points.price2 = (this.dragOrigin['price2'] as number) + dp;
    }

    this.syncDrawingsSignal();
    this.scheduleRedraw();
  }

  // ── Canvas rendering ───────────────────────────────────────────

  resizeCanvas(): void {
    if (!this.canvas) return;
    const parent = this.canvas.parentElement;
    if (!parent) return;
    this.canvas.width = parent.clientWidth;
    this.canvas.height = parent.clientHeight;
    this.scheduleRedraw();
  }

  scheduleRedraw(): void {
    if (this.redrawScheduled) return;
    this.redrawScheduled = true;
    requestAnimationFrame(() => {
      this.redrawScheduled = false;
      this.render();
    });
  }

  private render(): void {
    if (!this.ctx || !this.canvas) return;
    const { width: w, height: h } = this.canvas;
    this.ctx.clearRect(0, 0, w, h);

    for (const d of this.getCurrentDrawings()) {
      if (!d.visible) continue;
      const sel = d.id === this.selectedId();
      this.renderDrawing(d, sel);
    }

    // Drawing preview
    if (this.drawStart && this.drawPreview && this.activeTool()) {
      this.renderPreview();
    }

    // Magnet indicator
    if (this.magnetActive() && this.magnetSnap()) {
      this.renderMagnet();
    }
  }

  private renderDrawing(d: DrawingObject, selected: boolean): void {
    const ctx = this.ctx!;

    if (d.type === 'hline') {
      // Render as price line on canvas
      const y = this.priceToCoord(d.points.price!);
      if (y == null) return;
      ctx.strokeStyle = d.style.color;
      ctx.lineWidth = d.style.lineWidth;
      this.applyLineDash(ctx, d.style.lineStyle);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.canvas!.width, y);
      ctx.stroke();
      ctx.setLineDash([]);

      if (selected) this.drawHandle(ctx, 40, y);
      return;
    }

    const x1 = this.timeToCoord(d.points.time1!);
    const y1 = this.priceToCoord(d.points.price1!);
    const x2 = this.timeToCoord(d.points.time2!);
    const y2 = this.priceToCoord(d.points.price2!);
    if (x1 == null || y1 == null || x2 == null || y2 == null) return;

    if (d.type === 'trendline') {
      this.drawTrendline(ctx, x1, y1, x2, y2, d.style, selected);
    } else if (d.type === 'box') {
      this.drawBox(ctx, x1, y1, x2, y2, d.style, selected);
    } else if (d.type === 'metric') {
      this.drawMetric(ctx, x1, y1, x2, y2, d);
    } else if (d.type === 'long_op' || d.type === 'short_op') {
      this.drawManualOp(ctx, x1, y1, x2, y2, d);
    }
  }

  private drawTrendline(
    ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number,
    style: DrawingObject['style'], selected: boolean,
  ): void {
    ctx.strokeStyle = style.color;
    ctx.lineWidth = style.lineWidth;
    this.applyLineDash(ctx, style.lineStyle);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    if (selected) {
      this.drawHandle(ctx, x1, y1);
      this.drawHandle(ctx, x2, y2);
    }
  }

  private drawBox(
    ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number,
    style: DrawingObject['style'], selected: boolean,
  ): void {
    const left = Math.min(x1, x2);
    const top = Math.min(y1, y2);
    const w = Math.abs(x2 - x1);
    const h = Math.abs(y2 - y1);

    ctx.fillStyle = style.color + '33'; // 20% alpha
    ctx.fillRect(left, top, w, h);
    ctx.strokeStyle = style.color;
    ctx.lineWidth = style.lineWidth;
    this.applyLineDash(ctx, style.lineStyle);
    ctx.strokeRect(left, top, w, h);
    ctx.setLineDash([]);

    if (selected) {
      this.drawHandle(ctx, x1, y1);
      this.drawHandle(ctx, x2, y2);
      this.drawHandle(ctx, x1, y2);
      this.drawHandle(ctx, x2, y1);
    }
  }

  private drawMetric(
    ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number,
    d: DrawingObject,
  ): void {
    const p1 = d.points.price1!;
    const p2 = d.points.price2!;
    const priceDiff = p2 - p1;
    const pctChange = p1 !== 0 ? ((p2 - p1) / p1 * 100) : 0;
    const isUp = priceDiff >= 0;

    // Count bars
    let bars = 0;
    const t1 = d.points.time1 as number;
    const t2 = d.points.time2 as number;
    for (const c of this.candles) {
      const ct = c.time as number;
      if (ct >= Math.min(t1, t2) && ct <= Math.max(t1, t2)) bars++;
    }

    // Shaded rectangle
    const left = Math.min(x1, x2);
    const top = Math.min(y1, y2);
    const w = Math.abs(x2 - x1);
    const h = Math.abs(y2 - y1);
    ctx.fillStyle = isUp ? 'rgba(34,197,94,0.12)' : 'rgba(239,68,68,0.12)';
    ctx.fillRect(left, top, w, h);

    // Diagonal line
    ctx.strokeStyle = isUp ? '#22c55e' : '#ef4444';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Label box
    const sign = priceDiff >= 0 ? '+' : '';
    const line1 = `${sign}${priceDiff.toFixed(5)} (${sign}${pctChange.toFixed(2)}%)`;
    const line2 = `${bars} bars`;
    const labelX = (x1 + x2) / 2;
    const labelY = Math.min(y1, y2) - 10;

    ctx.font = 'bold 11px sans-serif';
    ctx.fillStyle = isUp ? '#22c55e' : '#ef4444';
    ctx.textAlign = 'center';
    ctx.fillText(line1, labelX, labelY - 12);
    ctx.font = '10px sans-serif';
    ctx.fillStyle = '#888';
    ctx.fillText(line2, labelX, labelY);
  }

  private drawManualOp(
    ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number,
    d: DrawingObject,
  ): void {
    const isLong = d.type === 'long_op';
    const left = Math.min(x1, x2);
    const top = Math.min(y1, y2);
    const w = Math.abs(x2 - x1);
    const h = Math.abs(y2 - y1);

    ctx.fillStyle = isLong ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)';
    ctx.fillRect(left, top, w, h);
    ctx.strokeStyle = isLong ? '#22c55e' : '#ef4444';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(left, top, w, h);

    // Arrow
    const mx = (x1 + x2) / 2;
    ctx.beginPath();
    ctx.moveTo(mx, y1);
    ctx.lineTo(mx, y2);
    ctx.stroke();

    // Arrow head
    const dir = y2 < y1 ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(mx - 5, y2 - dir * 8);
    ctx.lineTo(mx, y2);
    ctx.lineTo(mx + 5, y2 - dir * 8);
    ctx.stroke();

    // Labels
    ctx.font = 'bold 10px sans-serif';
    ctx.fillStyle = isLong ? '#22c55e' : '#ef4444';
    ctx.textAlign = 'center';
    ctx.fillText(isLong ? 'LONG' : 'SHORT', mx, Math.min(y1, y2) - 6);
  }

  private renderPreview(): void {
    const tool = this.activeTool()!;
    const ctx = this.ctx!;
    const t1 = this.drawStart!.time;
    const p1 = this.drawStart!.price;
    const t2 = this.drawPreview!.time;
    const p2 = this.drawPreview!.price;

    const x1 = this.timeToCoord(t1);
    const y1 = this.priceToCoord(p1);
    const x2 = this.timeToCoord(t2);
    const y2 = this.priceToCoord(p2);
    if (x1 == null || y1 == null || x2 == null || y2 == null) return;

    ctx.globalAlpha = 0.6;
    const previewStyle = {
      color: DRAWING_TOOL_COLORS[tool],
      lineWidth: 1.5,
      lineStyle: 'dashed' as const,
    };

    if (tool === 'trendline') {
      this.drawTrendline(ctx, x1, y1, x2, y2, previewStyle, false);
    } else if (tool === 'box') {
      this.drawBox(ctx, x1, y1, x2, y2, previewStyle, false);
    } else if (tool === 'metric') {
      const previewDrawing: DrawingObject = {
        id: '', type: 'metric', name: '', visible: true, locked: false, selected: false,
        tradeIndex: 0, points: { time1: t1, price1: p1, time2: t2, price2: p2 },
        style: previewStyle,
      };
      this.drawMetric(ctx, x1, y1, x2, y2, previewDrawing);
    } else if (tool === 'long_op' || tool === 'short_op') {
      const previewDrawing: DrawingObject = {
        id: '', type: tool, name: '', visible: true, locked: false, selected: false,
        tradeIndex: 0, points: { time1: t1, price1: p1, time2: t2, price2: p2 },
        style: { ...previewStyle, direction: tool === 'long_op' ? 'long' : 'short' },
      };
      this.drawManualOp(ctx, x1, y1, x2, y2, previewDrawing);
    }
    ctx.globalAlpha = 1;
  }

  private renderMagnet(): void {
    const snap = this.magnetSnap();
    if (!snap?.x || !snap.y) return;
    const ctx = this.ctx!;
    const { width: w, height: h } = this.canvas!;

    ctx.strokeStyle = 'rgba(34,197,94,0.5)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(snap.x, 0);
    ctx.lineTo(snap.x, h);
    ctx.moveTo(0, snap.y);
    ctx.lineTo(w, snap.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // Green dot + label
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(snap.x, snap.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(`${snap.label} ${snap.price.toFixed(5)}`, snap.x + 10, snap.y - 8);
  }

  // ── Coordinate helpers ─────────────────────────────────────────

  private timeToCoord(time: Time): number | null {
    if (!this.chart) return null;
    return this.chart.timeScale().timeToCoordinate(time);
  }

  private priceToCoord(price: number): number | null {
    if (!this.series) return null;
    return this.series.priceToCoordinate(price);
  }

  coordToTime(x: number): Time | null {
    if (!this.chart) return null;
    const ts = this.chart.timeScale();
    const logical = ts.coordinateToLogical(x);
    if (logical == null) return null;
    const idx = Math.round(logical);
    if (idx >= 0 && idx < this.candles.length) {
      return this.candles[idx].time;
    }
    return null;
  }

  coordToPrice(y: number): number | null {
    if (!this.series) return null;
    return this.series.coordinateToPrice(y);
  }

  // ── Util ───────────────────────────────────────────────────────

  private drawHandle(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, HANDLE_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private applyLineDash(ctx: CanvasRenderingContext2D, style: string): void {
    if (style === 'dashed') ctx.setLineDash([6, 3]);
    else if (style === 'dotted') ctx.setLineDash([2, 2]);
    else ctx.setLineDash([]);
  }

  // ── Export ─────────────────────────────────────────────────────

  exportDrawings(): DrawingSnapshot {
    return this.getCurrentDrawings().map(d => ({
      id: d.id,
      type: d.type,
      name: d.name,
      visible: d.visible,
      locked: d.locked,
      tradeIndex: d.tradeIndex,
      points: JSON.parse(JSON.stringify(d.points)),
      style: JSON.parse(JSON.stringify(d.style)),
    }));
  }
}

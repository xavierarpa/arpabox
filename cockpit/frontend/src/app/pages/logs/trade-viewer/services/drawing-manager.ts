/**
 * DrawingManager — handles drawing tools, canvas overlay, undo/redo,
 * hit testing, dragging, magnet snap, and cursor feedback.
 *
 * Operates on a transparent canvas overlaid on the chart container.
 * Drawings are stored per-trade in an in-memory map.
 * Redraws on pan/zoom via subscribeVisibleLogicalRangeChange (matching charts.html).
 */
import { signal, WritableSignal } from '@angular/core';
import { IChartApi, ISeriesApi, Logical, SeriesType, Time } from 'lightweight-charts';
import {
  DrawingObject,
  DrawingToolType,
  DrawingSnapshot,
  MagnetSnap,
  ChartCandle,
  DRAWING_TOOL_COLORS,
} from '../models/trade-viewer.models';

const UNDO_MAX = 50;
const HANDLE_RADIUS = 5;
const HANDLE_HIT = 12;

/** 8 handle types matching charts.html */
type HandleType = 'body' | 'price' | 'p1' | 'p2' | 'c3' | 'c4' | 'mt1' | 'mt2' | 'mp1' | 'mp2';

export class DrawingManager {
  private chart: IChartApi | null = null;
  private series: ISeriesApi<SeriesType> | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private candles: ChartCandle[] = [];
  private barInterval = 60; // seconds between bars

  /** All drawings keyed by trade index */
  private drawingsByTrade = new Map<number, DrawingObject[]>();
  private undoStacks = new Map<number, DrawingSnapshot[]>();
  private redoStacks = new Map<number, DrawingSnapshot[]>();

  private currentTradeIdx = -1;
  private nextObjId = 1;

  // Chart subscription cleanup
  private rangeUnsub: (() => void) | null = null;

  // Reactive signals for UI binding
  readonly activeTool: WritableSignal<DrawingToolType | null> = signal(null);
  readonly selectedId: WritableSignal<string | null> = signal(null);
  readonly drawings: WritableSignal<DrawingObject[]> = signal([]);
  readonly magnetActive: WritableSignal<boolean> = signal(false);
  readonly magnetSnap: WritableSignal<MagnetSnap | null> = signal(null);
  readonly cursorStyle: WritableSignal<string> = signal('default');

  // Drawing in progress
  private drawStart: { time: Time; price: number } | null = null;
  private drawPreview: { time: Time; price: number } | null = null;

  // Dragging state
  private dragging = false;
  private dragHandle: HandleType = 'body';
  private dragOrigin: Record<string, number | Time> = {};
  private dragJustEnded = false;
  private interacting = false;
  private interactingRafId = 0;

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
    this.computeBarInterval();
    this.resizeCanvas();

    // Redraw on pan/zoom (matching charts.html subscribeVisibleLogicalRangeChange)
    const redrawCb = () => this.scheduleRedraw();
    chart.timeScale().subscribeVisibleLogicalRangeChange(redrawCb);
    this.rangeUnsub = () => chart.timeScale().unsubscribeVisibleLogicalRangeChange(redrawCb);
  }

  detach(): void {
    this.rangeUnsub?.();
    this.rangeUnsub = null;
    this.stopInteracting();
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
    this.computeBarInterval();
  }

  private computeBarInterval(): void {
    if (this.candles.length < 2) return;
    const count = Math.min(10, this.candles.length - 1);
    const first = this.candles[0].time as number;
    const last = this.candles[count].time as number;
    this.barInterval = Math.max(1, (last - first) / count);
  }

  // ── Tool selection ─────────────────────────────────────────────

  setTool(tool: DrawingToolType | null): void {
    this.activeTool.set(tool);
    if (this.drawStart) {
      this.chart?.applyOptions({ handleScroll: true, handleScale: true });
    }
    this.drawStart = null;
    this.drawPreview = null;
    if (tool) {
      this.selectedId.set(null);
      this.cursorStyle.set('crosshair');
    } else {
      this.cursorStyle.set('default');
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

  toggleAllVisibility(visible: boolean): void {
    for (const d of this.getCurrentDrawings()) {
      d.visible = visible;
    }
    this.syncDrawingsSignal();
    this.scheduleRedraw();
  }

  clearAll(): void {
    this.saveUndoSnapshot();
    this.drawingsByTrade.set(this.currentTradeIdx, []);
    this.selectedId.set(null);
    this.syncDrawingsSignal();
    this.scheduleRedraw();
  }

  // ── Public accessors for UI components ─────────────────────────

  getSelectedDrawing(): DrawingObject | null {
    const id = this.selectedId();
    if (!id) return null;
    return this.getCurrentDrawings().find(d => d.id === id) ?? null;
  }

  updateDrawing(id: string, patch: Partial<Pick<DrawingObject, 'name' | 'visible' | 'locked' | 'style' | 'points'>>): void {
    const d = this.getCurrentDrawings().find(x => x.id === id);
    if (!d) return;
    this.saveUndoSnapshot();
    if (patch.name != null) d.name = patch.name;
    if (patch.visible != null) d.visible = patch.visible;
    if (patch.locked != null) d.locked = patch.locked;
    if (patch.style) Object.assign(d.style, patch.style);
    if (patch.points) Object.assign(d.points, patch.points);
    this.syncDrawingsSignal();
    this.scheduleRedraw();
  }

  /** Get pixel bounds of a drawing for positioning UI overlays */
  getDrawingScreenBounds(id: string): { x: number; y: number; x2: number; y2: number } | null {
    const d = this.getCurrentDrawings().find(x => x.id === id);
    if (!d) return null;

    if (d.type === 'hline') {
      const py = this.priceToCoord(d.points.price!);
      if (py == null) return null;
      const w = this.canvas ? this.canvas.width / (window.devicePixelRatio || 1) : 800;
      return { x: 0, y: py, x2: w, y2: py };
    }

    const x1 = this.timeToCoord(d.points.time1!);
    const y1 = this.priceToCoord(d.points.price1!);
    const x2 = this.timeToCoord(d.points.time2!);
    const y2 = this.priceToCoord(d.points.price2!);
    if (x1 == null || y1 == null || x2 == null || y2 == null) return null;
    return {
      x: Math.min(x1, x2),
      y: Math.min(y1, y2),
      x2: Math.max(x1, x2),
      y2: Math.max(y1, y2),
    };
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
      const list = this.getCurrentDrawings();
      if (list.length) list.pop();
      this.syncDrawingsSignal();
      this.scheduleRedraw();
      return;
    }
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

  // ── Continuous redraw during pointer interaction ───────────────

  startInteracting(): void {
    if (this.interacting) return;
    this.interacting = true;
    const loop = (): void => {
      if (!this.interacting) return;
      this.render();
      this.interactingRafId = requestAnimationFrame(loop);
    };
    this.interactingRafId = requestAnimationFrame(loop);
  }

  stopInteracting(): void {
    this.interacting = false;
    if (this.interactingRafId) {
      cancelAnimationFrame(this.interactingRafId);
      this.interactingRafId = 0;
    }
  }

  // ── Mouse event handlers ───────────────────────────────────────

  handleClick(time: Time, price: number): void {
    if (this.dragJustEnded) {
      this.dragJustEnded = false;
      return;
    }

    const tool = this.activeTool();
    if (!tool) {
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
      this.chart?.applyOptions({ handleScroll: false, handleScale: false });
      return;
    }

    this.createTwoPointDrawing(tool, this.drawStart.time, this.drawStart.price, time, price);
    this.drawStart = null;
    this.drawPreview = null;
    this.chart?.applyOptions({ handleScroll: true, handleScale: true });
    this.activeTool.set(null);
    this.cursorStyle.set('default');
  }

  handleMove(time: Time, price: number, rawX?: number, rawY?: number): void {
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

    // Cursor feedback on hover using raw pixel coords (matching charts.html pointermove)
    if (!this.activeTool() && rawX != null && rawY != null) {
      this.updateHoverCursorRaw(rawX, rawY);
    }
  }

  handleMouseDown(time: Time, price: number): void {
    this.startInteracting();

    if (this.activeTool()) return;

    const hitId = this.hitTest(time, price);
    if (hitId) {
      this.selectDrawing(hitId);
      const d = this.getCurrentDrawings().find(x => x.id === hitId);
      if (d) {
        this.saveUndoSnapshot();
        this.dragging = true;
        this.dragHandle = this.detectHandle(d, time, price);
        this.cursorStyle.set(this.getCursorForHandle(this.dragHandle));
        this.dragOrigin = {
          cursorTime: time as number,
          cursorPrice: price,
          ...(d.points.price != null && { price: d.points.price }),
          ...(d.points.time1 != null && { time1: d.points.time1 as number }),
          ...(d.points.price1 != null && { price1: d.points.price1 }),
          ...(d.points.time2 != null && { time2: d.points.time2 as number }),
          ...(d.points.price2 != null && { price2: d.points.price2 }),
        };
        this.chart?.applyOptions({ handleScroll: false, handleScale: false });
      }
    }
  }

  handleMouseUp(): void {
    this.stopInteracting();
    if (this.dragging) {
      this.dragJustEnded = true;
      this.chart?.applyOptions({ handleScroll: true, handleScale: true });
    }
    this.dragging = false;
    this.dragHandle = 'body';
    this.dragOrigin = {};
    if (!this.activeTool()) {
      this.cursorStyle.set('default');
    }
  }

  // ── Cursor feedback (raw pixel coords, matching charts.html) ────

  private updateHoverCursorRaw(mx: number, my: number): void {
    const drawings = this.getCurrentDrawings();
    const selId = this.selectedId();

    // 1) If a drawing is selected, test its handles first
    if (selId) {
      const sel = drawings.find(d => d.id === selId);
      if (sel?.visible) {
        const handle = this.detectHandleByCoord(sel, mx, my);
        if (handle !== 'body' || this.isHit(sel, mx, my)) {
          this.cursorStyle.set(this.getCursorForHandle(handle));
          return;
        }
      }
    }

    // 2) Test any drawing under cursor → show 'pointer'
    for (let i = drawings.length - 1; i >= 0; i--) {
      const d = drawings[i];
      if (!d.visible) continue;
      if (this.isHit(d, mx, my)) {
        this.cursorStyle.set('pointer');
        return;
      }
    }
    this.cursorStyle.set('default');
  }

  private getCursorForHandle(handle: HandleType): string {
    switch (handle) {
      case 'p1': case 'p2': case 'c3': case 'c4': return 'crosshair';
      case 'mt1': case 'mt2': return 'ew-resize';
      case 'mp1': case 'mp2': return 'ns-resize';
      case 'price': return 'ns-resize';
      case 'body': return 'grab';
      default: return 'default';
    }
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
    this.selectDrawing(obj.id);
    this.syncDrawingsSignal();
    this.activeTool.set(null);
    this.cursorStyle.set('default');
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
    this.selectDrawing(obj.id);
    this.syncDrawingsSignal();
    this.scheduleRedraw();
  }

  // ── Hit testing ────────────────────────────────────────────────

  private hitTest(time: Time, price: number): string | null {
    const x = this.timeToCoord(time);
    const y = this.priceToCoord(price);
    if (x == null || y == null) return null;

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

  // ── Handle detection (8 types matching charts.html) ────────────

  private detectHandle(d: DrawingObject, time: Time, price: number): HandleType {
    if (d.type === 'hline') return 'price';

    const x = this.timeToCoord(time);
    const y = this.priceToCoord(price);
    if (x == null || y == null) return 'body';
    return this.detectHandleByCoord(d, x, y);
  }

  private detectHandleByCoord(d: DrawingObject, x: number, y: number): HandleType {
    if (d.type === 'hline') return 'price';

    const x1 = this.timeToCoord(d.points.time1!);
    const y1 = this.priceToCoord(d.points.price1!);
    const x2 = this.timeToCoord(d.points.time2!);
    const y2 = this.priceToCoord(d.points.price2!);
    if (x1 == null || y1 == null || x2 == null || y2 == null) return 'body';

    // Trendline: only p1, p2
    if (d.type === 'trendline') {
      if (Math.hypot(x - x1, y - y1) < HANDLE_HIT) return 'p1';
      if (Math.hypot(x - x2, y - y2) < HANDLE_HIT) return 'p2';
      return 'body';
    }

    // Box-like: 4 corners + 4 midpoints
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;

    // Corners first (higher priority)
    if (Math.hypot(x - x1, y - y1) < HANDLE_HIT) return 'p1';
    if (Math.hypot(x - x2, y - y2) < HANDLE_HIT) return 'p2';
    if (Math.hypot(x - x1, y - y2) < HANDLE_HIT) return 'c3';
    if (Math.hypot(x - x2, y - y1) < HANDLE_HIT) return 'c4';

    // Edge midpoints
    if (Math.hypot(x - x1, y - my) < HANDLE_HIT) return 'mt1';
    if (Math.hypot(x - x2, y - my) < HANDLE_HIT) return 'mt2';
    if (Math.hypot(x - mx, y - y1) < HANDLE_HIT) return 'mp1';
    if (Math.hypot(x - mx, y - y2) < HANDLE_HIT) return 'mp2';

    return 'body';
  }

  // ── Dragging (all 8 handle types) ──────────────────────────────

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

    const handle = this.dragHandle;

    if (d.type === 'hline') {
      d.points.price = price;
    } else if (handle === 'p1') {
      d.points.time1 = time;
      d.points.price1 = price;
    } else if (handle === 'p2') {
      d.points.time2 = time;
      d.points.price2 = price;
    } else if (handle === 'c3') {
      // Corner (x1, y2) → move time1, price2
      d.points.time1 = time;
      d.points.price2 = price;
    } else if (handle === 'c4') {
      // Corner (x2, y1) → move time2, price1
      d.points.time2 = time;
      d.points.price1 = price;
    } else if (handle === 'mt1') {
      // Left edge midpoint → move only time1
      d.points.time1 = time;
    } else if (handle === 'mt2') {
      // Right edge midpoint → move only time2
      d.points.time2 = time;
    } else if (handle === 'mp1') {
      // Top edge midpoint → move only price1
      d.points.price1 = price;
    } else if (handle === 'mp2') {
      // Bottom edge midpoint → move only price2
      d.points.price2 = price;
    } else {
      // Body drag — translate all points using origin delta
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
    const dpr = window.devicePixelRatio || 1;
    const rect = parent.getBoundingClientRect();
    this.canvas.width = rect.width * dpr;
    this.canvas.height = rect.height * dpr;
    this.canvas.style.width = `${rect.width}px`;
    this.canvas.style.height = `${rect.height}px`;
    if (this.ctx) {
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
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
    const dpr = window.devicePixelRatio || 1;
    const w = this.canvas.width / dpr;
    const h = this.canvas.height / dpr;
    this.ctx.clearRect(0, 0, w, h);

    for (const d of this.getCurrentDrawings()) {
      if (!d.visible) continue;
      const sel = d.id === this.selectedId();
      this.renderDrawing(d, sel);
    }

    if (this.drawStart && this.drawPreview && this.activeTool()) {
      this.renderPreview();
    }

    if (this.magnetActive() && this.magnetSnap()) {
      this.renderMagnet();
    }
  }

  private renderDrawing(d: DrawingObject, selected: boolean): void {
    const ctx = this.ctx!;

    if (d.type === 'hline') {
      const y = this.priceToCoord(d.points.price!);
      if (y == null) return;
      ctx.save();
      ctx.strokeStyle = selected ? '#ffffff' : d.style.color;
      ctx.lineWidth = selected ? 2 : d.style.lineWidth;
      this.applyLineDash(ctx, d.style.lineStyle);
      ctx.beginPath();
      ctx.moveTo(0, y);
      const canvasW = this.canvas!.width / (window.devicePixelRatio || 1);
      ctx.lineTo(canvasW, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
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
      this.drawMetric(ctx, x1, y1, x2, y2, d, selected);
    } else if (d.type === 'long_op' || d.type === 'short_op') {
      this.drawManualOp(ctx, x1, y1, x2, y2, d, selected);
    }
  }

  private drawTrendline(
    ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number,
    style: DrawingObject['style'], selected: boolean,
  ): void {
    ctx.save();
    ctx.strokeStyle = selected ? '#ffffff' : style.color;
    ctx.lineWidth = selected ? 2.5 : style.lineWidth;
    this.applyLineDash(ctx, style.lineStyle);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Endpoint dots (matching charts.html)
    ctx.fillStyle = selected ? '#ffffff' : style.color;
    ctx.beginPath(); ctx.arc(x1, y1, selected ? 5 : 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x2, y2, selected ? 5 : 3, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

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

    ctx.save();
    ctx.fillStyle = 'rgba(59,130,246,0.15)';
    ctx.fillRect(left, top, w, h);
    ctx.strokeStyle = selected ? '#ffffff' : '#3b82f6';
    ctx.lineWidth = selected ? 2 : 1.5;
    this.applyLineDash(ctx, style.lineStyle);
    ctx.strokeRect(left, top, w, h);
    ctx.setLineDash([]);
    ctx.restore();

    if (selected) {
      this.drawBoxHandles(ctx, x1, y1, x2, y2);
    }
  }

  private drawMetric(
    ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number,
    d: DrawingObject, selected: boolean,
  ): void {
    const p1 = d.points.price1!;
    const p2 = d.points.price2!;
    const priceDiff = p2 - p1;
    const pctChange = p1 !== 0 ? ((p2 - p1) / p1 * 100) : 0;
    const isUp = priceDiff >= 0;
    const color = isUp ? '#3b82f6' : '#ef4444';

    // Count bars
    let bars = 0;
    const t1Num = d.points.time1 as number;
    const t2Num = d.points.time2 as number;
    const tMin = Math.min(t1Num, t2Num);
    const tMax = Math.max(t1Num, t2Num);
    for (const c of this.candles) {
      const ct = c.time as number;
      if (ct >= tMin && ct <= tMax) bars++;
    }

    // Duration string
    const durationStr = this.formatDuration(Math.abs(t2Num - t1Num));

    const left = Math.min(x1, x2);
    const top = Math.min(y1, y2);
    const w = Math.abs(x2 - x1);
    const h = Math.abs(y2 - y1);

    ctx.save();

    // Shaded rectangle
    ctx.fillStyle = isUp ? 'rgba(59,130,246,0.18)' : 'rgba(239,68,68,0.18)';
    ctx.fillRect(left, top, w, h);

    // Stroke border (matching charts.html)
    ctx.strokeStyle = selected ? '#ffffff' : color;
    ctx.lineWidth = selected ? 2 : 1.5;
    ctx.strokeRect(left, top, w, h);

    // Horizontal midline at visual center (matching charts.html)
    const midY = (y1 + y2) / 2;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(left, midY);
    ctx.lineTo(left + w, midY);
    ctx.stroke();

    // Diagonal line with arrow
    ctx.strokeStyle = selected ? '#ffffff' : color;
    ctx.lineWidth = selected ? 2 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();

    // Arrowhead at (x2, y2)
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.fillStyle = selected ? '#ffffff' : color;
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - 10 * Math.cos(angle - 0.4), y2 - 10 * Math.sin(angle - 0.4));
    ctx.lineTo(x2 - 10 * Math.cos(angle + 0.4), y2 - 10 * Math.sin(angle + 0.4));
    ctx.closePath();
    ctx.fill();

    // Label box with statistics (matching charts.html — positioned OUTSIDE rect)
    const precDecimals = priceDiff >= 1 ? 2 : 5;
    const absDiff = Math.abs(priceDiff);
    const absPct = Math.abs(pctChange);
    const sign = priceDiff >= 0 ? '+' : '-';
    const line1 = `${priceDiff >= 0 ? '+' : ''}${absDiff.toFixed(precDecimals)} (${sign}${absPct.toFixed(2)}%)`;
    const line2 = `${bars} bars, ${durationStr}`;
    const labelX = (x1 + x2) / 2;
    const lineH = 14;
    const labelPad = 6;

    ctx.font = 'bold 11px sans-serif';
    const tw1 = ctx.measureText(line1).width;
    ctx.font = '10px sans-serif';
    const tw2 = ctx.measureText(line2).width;
    const boxW = Math.max(tw1, tw2) + 14;
    const boxH = 36;

    // Position outside rectangle: above if fits, below otherwise
    const topEdge = Math.min(y1, y2);
    const bottomEdge = Math.max(y1, y2);
    const boxY = (topEdge - boxH - labelPad > 0)
      ? topEdge - boxH - labelPad
      : bottomEdge + labelPad;
    const boxX = labelX - boxW / 2;

    // Rounded background
    this.roundedRect(ctx, boxX, boxY, boxW, boxH, 4);
    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();

    // Text
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillStyle = color;
    ctx.fillText(line1, labelX, boxY + 5);
    ctx.font = '10px sans-serif';
    ctx.fillStyle = '#aaaaaa';
    ctx.fillText(line2, labelX, boxY + 20);
    ctx.textBaseline = 'alphabetic';

    ctx.restore();

    if (selected) {
      this.drawBoxHandles(ctx, x1, y1, x2, y2);
    }
  }

  private drawManualOp(
    ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number,
    d: DrawingObject, selected: boolean,
  ): void {
    const isLong = d.type === 'long_op';
    const color = isLong ? '#22c55e' : '#ef4444';
    const left = Math.min(x1, x2);
    const top = Math.min(y1, y2);
    const w = Math.abs(x2 - x1);
    const h = Math.abs(y2 - y1);

    ctx.save();

    // Shaded zone
    const alpha = '0.1';
    ctx.fillStyle = isLong ? `rgba(34,197,94,${alpha})` : `rgba(239,68,68,${alpha})`;
    ctx.fillRect(left, top, w, h);

    // Dashed diagonal entry→exit
    ctx.strokeStyle = selected ? '#ffffff' : color;
    ctx.lineWidth = selected ? 2.5 : 2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Arrowhead at exit (x2, y2)
    const angle = Math.atan2(y2 - y1, x2 - x1);
    ctx.fillStyle = selected ? '#ffffff' : color;
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - 10 * Math.cos(angle - 0.4), y2 - 10 * Math.sin(angle - 0.4));
    ctx.lineTo(x2 - 10 * Math.cos(angle + 0.4), y2 - 10 * Math.sin(angle + 0.4));
    ctx.closePath();
    ctx.fill();

    // Entry dot with "E"
    ctx.fillStyle = selected ? '#ffffff' : color;
    ctx.beginPath();
    ctx.arc(x1, y1, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000000';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('E', x1, y1);
    ctx.textBaseline = 'alphabetic';

    // Direction label
    ctx.fillStyle = selected ? '#ffffff' : color;
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(
      isLong ? '▲ LONG' : '▼ SHORT',
      left + 4,
      top - 4,
    );

    ctx.restore();

    if (selected) {
      this.drawBoxHandles(ctx, x1, y1, x2, y2);
    }
  }

  /** Draw 8 handles for box-like drawings (4 corners + 4 midpoints) */
  private drawBoxHandles(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number): void {
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    // 4 corners
    this.drawHandle(ctx, x1, y1);
    this.drawHandle(ctx, x2, y2);
    this.drawHandle(ctx, x1, y2);
    this.drawHandle(ctx, x2, y1);
    // 4 edge midpoints
    this.drawHandle(ctx, x1, my);
    this.drawHandle(ctx, x2, my);
    this.drawHandle(ctx, mx, y1);
    this.drawHandle(ctx, mx, y2);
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
      this.drawMetric(ctx, x1, y1, x2, y2, previewDrawing, false);
    } else if (tool === 'long_op' || tool === 'short_op') {
      const previewDrawing: DrawingObject = {
        id: '', type: tool, name: '', visible: true, locked: false, selected: false,
        tradeIndex: 0, points: { time1: t1, price1: p1, time2: t2, price2: p2 },
        style: { ...previewStyle, direction: tool === 'long_op' ? 'long' : 'short' },
      };
      this.drawManualOp(ctx, x1, y1, x2, y2, previewDrawing, false);
    }
    ctx.globalAlpha = 1;
  }

  private renderMagnet(): void {
    const snap = this.magnetSnap();
    if (!snap?.x || !snap.y) return;
    const ctx = this.ctx!;
    const dpr = window.devicePixelRatio || 1;
    const w = this.canvas!.width / dpr;
    const h = this.canvas!.height / dpr;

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

    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(snap.x, snap.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(`${snap.label} ${snap.price.toFixed(5)}`, snap.x + 10, snap.y - 8);
  }

  // ── Coordinate helpers (with extrapolation) ────────────────────

  private timeToCoord(time: Time): number | null {
    if (!this.chart) return null;
    const coord = this.chart.timeScale().timeToCoordinate(time);
    if (coord != null) return coord;

    // Extrapolation beyond data range (matching charts.html)
    if (!this.candles.length) return null;
    const ts = this.chart.timeScale();
    const t = time as number;
    const first = this.candles[0].time as number;
    const last = this.candles[this.candles.length - 1].time as number;
    const bi = this.barInterval;

    if (t < first) {
      const barsOffset = (first - t) / bi;
      const firstCoord = ts.timeToCoordinate(this.candles[0].time);
      if (firstCoord == null) return null;
      const logFirst = ts.coordinateToLogical(firstCoord);
      if (logFirst == null) return null;
      return ts.logicalToCoordinate((logFirst - barsOffset) as unknown as Logical);
    }
    if (t > last) {
      const barsOffset = (t - last) / bi;
      const lastCoord = ts.timeToCoordinate(this.candles[this.candles.length - 1].time);
      if (lastCoord == null) return null;
      const logLast = ts.coordinateToLogical(lastCoord);
      if (logLast == null) return null;
      return ts.logicalToCoordinate((logLast + barsOffset) as unknown as Logical);
    }
    return null;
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

    // Extrapolation beyond data range (matching charts.html)
    if (!this.candles.length) return null;
    const bi = this.barInterval;
    if (idx < 0) {
      return ((this.candles[0].time as number) + idx * bi) as Time;
    }
    return ((this.candles[this.candles.length - 1].time as number) + (idx - this.candles.length + 1) * bi) as Time;
  }

  coordToPrice(y: number): number | null {
    if (!this.series) return null;
    return this.series.coordinateToPrice(y);
  }

  // ── Util ───────────────────────────────────────────────────────

  private drawHandle(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.save();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, HANDLE_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private roundedRect(
    ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number,
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  private formatDuration(seconds: number): string {
    if (seconds < 60) return `${Math.round(seconds)}s`;
    if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
    if (seconds < 86400) {
      const h = Math.floor(seconds / 3600);
      const m = Math.round((seconds % 3600) / 60);
      return m > 0 ? `${h}h ${m}m` : `${h}h`;
    }
    const d = Math.floor(seconds / 86400);
    const h = Math.round((seconds % 86400) / 3600);
    return h > 0 ? `${d}d ${h}h` : `${d}d`;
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

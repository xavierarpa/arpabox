import { Time } from 'lightweight-charts';
import { PineRuntimeMetadata } from '../../../../shared/models/backtest.models';

/** Raw candle from backend (candles.json) */
export interface RawCandle {
  t: string;   // ISO timestamp "2026-04-13T10:48:00Z"
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

/** Candle formatted for lightweight-charts */
export interface ChartCandle {
  time: Time;
  open: number;
  high: number;
  low: number;
  close: number;
}

/** Volume bar for histogram series */
export interface VolumeBar {
  time: Time;
  value: number;
  color: string;
}

/** Pine artifacts from pine_artifacts.json */
export interface PineArtifacts {
  boxes: PineBox[];
  lines: PineLine[];
  labels: PineLabel[];
  plots: Record<string, PinePlot>;
  shapes?: PineShape[];
}

/** A plotshape / plotchar / plotarrow entry — rendered as a marker on the chart. */
export interface PineShape {
  t: string;           // ISO time (bar time)
  y: number;           // price coordinate; ignored when location is abovebar/belowbar/top/bottom
  shape: string;       // triangleup | triangledown | circle | cross | xcross | arrowup | arrowdown | square | diamond | flag
  location: string;    // abovebar | belowbar | absolute | top | bottom
  color: string;
  text: string;
}

export interface PineBox {
  t1: string;
  t2: string;
  top: number;
  bottom: number;
  bgColor: string;
  borderColor: string;
  borderWidth: number;
}

export interface PineLine {
  t1: string;
  t2: string;
  y1: number;
  y2: number;
  color: string;
  style: string;
  width: number;
}

export interface PineLabel {
  t: string;
  y: number;
  text: string;
  color: string;
  textcolor: string;
  style: string;
}

export interface PinePlot {
  color?: string;
  linewidth?: number;
  data: { time: string; value: number }[];
}

/** Pine settings from pine_settings.json */
export interface PineSettings {
  indicator: string;
  inputs: PineInput[];
  styles: PineStyle[];
}

export interface PineInput {
  key: string;
  var: string;
  group: string;
  title: string;
  type: string;
  value: unknown;
  default?: unknown;
  min?: number;
  max?: number;
  step?: number;
  tooltip?: string;
  /** Allowed values for dropdown-style string inputs (`input.string(..., options=[...])`). */
  options?: string[];
}

export interface PineStyle {
  key: string;
  name: string;
  type: string;
  value: string;
  default?: string;
}

/** Backend response for /tradeviewer/{symbol} */
export interface TradeViewerSymbolData {
  symbol: string;
  candles: RawCandle[];
  pine_artifacts: PineArtifacts | null;
  indicator_config: IndicatorConfig | null;
  pine_runtime?: PineRuntimeMetadata;
}

/** Saved indicator configuration per symbol in a backtest */
export interface IndicatorConfig {
  pine: string;
  inputs: Record<string, unknown>;
}

/** Drawing tool types */
export type DrawingToolType = 'hline' | 'box' | 'trendline' | 'metric' | 'long_op' | 'short_op';

/** A user drawing object */
export interface DrawingObject {
  id: string;
  type: DrawingToolType;
  name: string;
  visible: boolean;
  locked: boolean;
  selected: boolean;
  tradeIndex: number;
  points: DrawingPoints;
  style: DrawingStyle;
}

export interface DrawingPoints {
  price?: number;
  time1?: Time;
  price1?: number;
  time2?: Time;
  price2?: number;
}

export interface DrawingStyle {
  color: string;
  lineWidth: number;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  direction?: 'long' | 'short';
}

/** Snapshot for undo/redo (same as DrawingObject but without runtime refs) */
export type DrawingSnapshot = Omit<DrawingObject, 'selected'>[];

/** Magnet snap result */
export interface MagnetSnap {
  time: Time;
  price: number;
  label: string;
  x?: number;
  y?: number;
}

/** Drawing tool icon map (Material Icon names) */
export const DRAWING_TOOL_ICONS: Record<DrawingToolType, string> = {
  hline: 'horizontal_rule',
  box: 'check_box_outline_blank',
  trendline: 'show_chart',
  metric: 'straighten',
  long_op: 'arrow_upward',
  short_op: 'arrow_downward',
};

/** Default colors by tool type */
export const DRAWING_TOOL_COLORS: Record<DrawingToolType, string> = {
  hline: '#f59e0b',
  box: '#3b82f6',
  trendline: '#8b5cf6',
  metric: '#3b82f6',
  long_op: '#22c55e',
  short_op: '#ef4444',
};

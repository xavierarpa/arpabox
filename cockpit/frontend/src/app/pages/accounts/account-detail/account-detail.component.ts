import { Component, ChangeDetectionStrategy, inject, signal, computed, effect, OnInit, OnDestroy } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ChartConfiguration, Plugin } from 'chart.js';
import { catchError, forkJoin, of, Subscription } from 'rxjs';
import { ApiService } from '../../../core/api.service';
import { Mt5StreamService, MT5Tick } from '../../../core/mt5-stream.service';
import {
  AccountEntry,
  AccountInfoResponse,
  EtoroClientPortfolio,
  EtoroClosedTrade,
  EtoroClosedTradesResponse,
  EtoroPosition,
  MT5AccountInfo,
  MT5InfoResponse,
  MT5Position,
  MT5Order,
  MT5ClosedDeal,
  getPlatformDef,
} from '../models/account.models';
import { ManualTradeDialogComponent } from '../manual-trade-dialog/manual-trade-dialog.component';
import { DataTableComponent, DataTableColumn, DataTablePreset } from '../../../shared/components/data-table';
import { ChartCardComponent } from '../../../shared/components/chart-card/chart-card.component';
import { AccountHistoryHeatmapComponent, AccountHistoryHeatmapCell } from './account-history-heatmap.component';
import { AccountHistoryCalendarDay } from './account-history-calendar.component';
import { AccountTradingDiaryComponent, TradingDiaryTrade } from './account-trading-diary.component';

// ── Formatting helpers ─────────────────────────────────────────────────────
function fmtNum(value: number | null | undefined, digits = 2, sign = false): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const s = value.toFixed(digits);
  return sign && value >= 0 ? `+${s}` : s;
}
function fmtMoney(value: number | null | undefined, sign = false): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const prefix = sign && value >= 0 ? '+$' : value < 0 ? '-$' : '$';
  return `${prefix}${Math.abs(value).toFixed(2)}`;
}
function fmtMoneyGrouped(value: number | null | undefined, sign = false): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const prefix = sign && value >= 0 ? '+$' : value < 0 ? '-$' : '$';
  return `${prefix}${new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(value))}`;
}
function fmtPct(value: number | null | undefined, digits = 2, sign = false): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const s = value.toFixed(digits);
  return `${sign && value >= 0 ? '+' : ''}${s}%`;
}
function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '—';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${String(d.getFullYear()).slice(2)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function parseUtcDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}
function toIsoWeekKey(iso: string | null | undefined): string | null {
  const date = parseUtcDate(iso);
  if (!date) return null;

  const utcDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const isoDay = utcDate.getUTCDay() || 7;
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - isoDay);

  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1));
  const weekNumber = Math.ceil((((utcDate.getTime() - yearStart.getTime()) / 86_400_000) + 1) / 7);
  return `${utcDate.getUTCFullYear()}-W${String(weekNumber).padStart(2, '0')}`;
}
function toMonthKey(iso: string | null | undefined): string | null {
  const date = parseUtcDate(iso);
  if (!date) return null;
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
}
function averageGroupedPnl(
  trades: TradingDiaryTrade[],
  keySelector: (trade: TradingDiaryTrade) => string | null,
): number {
  const totalsByKey = new Map<string, number>();

  for (const trade of trades) {
    const key = keySelector(trade);
    if (!key) continue;
    totalsByKey.set(key, (totalsByKey.get(key) ?? 0) + trade.pnl);
  }

  return totalsByKey.size
    ? Array.from(totalsByKey.values()).reduce((sum, value) => sum + value, 0) / totalsByKey.size
    : 0;
}
function fmtUnixDate(unix: number | null | undefined): string {
  if (unix == null || !Number.isFinite(unix)) return '—';
  return fmtDate(new Date(unix * 1000).toISOString());
}
function fmtDuration(startIso: string, endIso: string): string {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (!isFinite(start) || !isFinite(end)) return '—';
  const ms = Math.max(0, end - start);
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m`;
  const days = Math.floor(hrs / 24);
  return `${days}d ${hrs % 24}h`;
}
function fmtMs(ms: number): string {
  if (!isFinite(ms) || ms <= 0) return '—';
  const mins = Math.floor(ms / 60_000);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m`;
  const days = Math.floor(hrs / 24);
  return `${days}d ${hrs % 24}h`;
}
function durationHours(startIso: string, endIso: string): number {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (!isFinite(start) || !isFinite(end)) return 0;
  return Math.max(0, end - start) / 3_600_000;
}
/** Returns the most meaningful time unit for rate display based on trade duration. */
function tradeTimeUnit(startIso: string, endIso: string): { divisor: number; unit: string } | null {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (!isFinite(start) || !isFinite(end)) return null;
  const ms = Math.max(0, end - start);
  if (ms <= 0) return null;
  const hours = ms / 3_600_000;
  if (hours < 1)  return { divisor: ms / 60_000,  unit: 'min' };
  if (hours < 24) return { divisor: hours,         unit: 'h'   };
                  return { divisor: hours / 24,     unit: 'd'   };
}
/**
 * Risk/Reward/Time score. Higher = better risk-adjusted, time-adjusted return.
 *  score = (Return% / hours) / sqrt(leverage)
 * Rewards fast, profitable trades; penalizes high leverage and long durations.
 * Returns null when inputs are insufficient (no investment or zero duration).
 */
function tradeScore(t: {
  netProfit: number;
  initialInvestment: number;
  leverage: number;
  openDateTime: string;
  closeDateTime: string;
}): number | null {
  if (!t.initialInvestment) return null;
  const hours = durationHours(t.openDateTime, t.closeDateTime);
  if (hours <= 0) return null;
  const returnPctPerHour = (t.netProfit / t.initialInvestment * 100) / hours;
  const riskFactor = Math.sqrt(Math.max(t.leverage || 1, 1));
  return returnPctPerHour / riskFactor;
}
function colorMoney(v: number | null | undefined): 'profit' | 'loss' | null {
  if (v == null || !Number.isFinite(v) || v === 0) return null;
  return v > 0 ? 'profit' : 'loss';
}

interface ExposureSlice {
  symbol: string;
  invested: number;
  pnl: number;
  positions: number;
  weightPct: number;
}

interface HistoryTradePoint {
  id: string;
  symbol: string;
  pnl: number;
  closedAt: string;
}

interface HistoryMetricCard {
  label: string;
  value: string;
  tone: 'profit' | 'loss' | 'neutral';
}

type DetailViewTab =
  | 'general'
  | 'analytics'
  | 'journal';

type SessionBucket = 'Asia' | 'London' | 'New York' | 'Off-hours';

const SESSION_LABELS: Record<SessionBucket, string> = {
  Asia: 'Asia',
  London: 'London',
  'New York': 'New York',
  'Off-hours': 'Off-hours',
};

function drawJapanFlag(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, width, height);
  ctx.strokeStyle = 'rgba(255,255,255,0.24)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
  ctx.fillStyle = '#bc002d';
  ctx.beginPath();
  ctx.arc(x + width / 2, y + height / 2, Math.min(width, height) * 0.26, 0, Math.PI * 2);
  ctx.fill();
}

function drawUkFlag(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();

  ctx.fillStyle = '#012169';
  ctx.fillRect(x, y, width, height);

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = height * 0.36;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + width, y + height);
  ctx.moveTo(x + width, y);
  ctx.lineTo(x, y + height);
  ctx.stroke();

  ctx.strokeStyle = '#c8102e';
  ctx.lineWidth = height * 0.18;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + width, y + height);
  ctx.moveTo(x + width, y);
  ctx.lineTo(x, y + height);
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + width * 0.4, y, width * 0.2, height);
  ctx.fillRect(x, y + height * 0.4, width, height * 0.2);

  ctx.fillStyle = '#c8102e';
  ctx.fillRect(x + width * 0.45, y, width * 0.1, height);
  ctx.fillRect(x, y + height * 0.45, width, height * 0.1);

  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.24)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
}

function drawUsFlag(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, width, height);

  const stripeHeight = height / 13;
  ctx.fillStyle = '#b22234';
  for (let stripe = 0; stripe < 13; stripe += 2) {
    ctx.fillRect(x, y + stripe * stripeHeight, width, stripeHeight);
  }

  ctx.fillStyle = '#3c3b6e';
  ctx.fillRect(x, y, width * 0.42, stripeHeight * 7);

  ctx.fillStyle = '#ffffff';
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      ctx.beginPath();
      ctx.arc(
        x + width * 0.09 + col * width * 0.1,
        y + stripeHeight * 0.7 + row * stripeHeight * 1.5,
        0.7,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }
  }

  ctx.strokeStyle = 'rgba(255,255,255,0.24)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, width - 1, height - 1);
}

function drawMoonIcon(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, height: number): void {
  const radius = Math.min(width, height) * 0.45;
  const centerX = x + width / 2;
  const centerY = y + height / 2;

  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#0b0b0c';
  ctx.beginPath();
  ctx.arc(centerX + radius * 0.45, centerY - radius * 0.1, radius * 0.9, 0, Math.PI * 2);
  ctx.fill();
}

const CHART_TIME_DISPLAY_FORMATS = {
  hour: 'dd MMM yyyy HH:mm',
  day: 'dd MMM yyyy',
  week: 'dd MMM yyyy',
  month: 'MMM yyyy',
  year: 'yyyy',
};

function grayscalePaletteColor(index: number, total: number): string {
  if (total <= 1) return 'rgb(245, 245, 245)';
  const normalized = index / Math.max(total - 1, 1);
  const channel = Math.round(245 - normalized * 201);
  return `rgb(${channel}, ${channel}, ${channel})`;
}

function toUtcDayIndex(iso: string): number {
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) ? (date.getUTCDay() + 6) % 7 : 0;
}

function toUtcHour(iso: string): number {
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) ? date.getUTCHours() : 0;
}

function toUtcDateKey(iso: string): string {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return '';
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())).toISOString().slice(0, 10);
}

function toSessionBucket(iso: string): SessionBucket {
  const date = new Date(iso);
  if (!Number.isFinite(date.getTime())) return 'Off-hours';

  const totalMinutes = date.getUTCHours() * 60 + date.getUTCMinutes();

  if (totalMinutes < 8 * 60) return 'Asia';
  if (totalMinutes < 15 * 60) return 'London';
  if (totalMinutes < 22 * 60) return 'New York';
  return 'Off-hours';
}

@Component({
  selector: 'app-account-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatIconModule,
    MatButtonModule,
    MatProgressSpinnerModule,
    MatTooltipModule,
    MatSnackBarModule,
    DecimalPipe,
    FormsModule,
    DataTableComponent,
    ChartCardComponent,
    AccountHistoryHeatmapComponent,
    AccountTradingDiaryComponent,
  ],
  templateUrl: './account-detail.component.html',
  styleUrl: './account-detail.component.scss',
})
export class AccountDetailComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ApiService);
  private readonly snackBar = inject(MatSnackBar);
  private readonly dialog = inject(MatDialog);
  private readonly stream = inject(Mt5StreamService);

  private refreshTimer: ReturnType<typeof setInterval> | null = null;
  private refreshSub: Subscription | null = null;
  private accountId = '';
  private streamAcquired = false;

  /** Latest live ticks for the current account (MT5 only). Populated via WebSocket. */
  liveTicks = signal<Map<string, MT5Tick>>(new Map());
  /** Connection status for the live tick stream. */
  streamStatus = signal<'idle' | 'connecting' | 'open' | 'closed'>('idle');
  /** Live ticks as a sorted array, for template iteration. */
  liveTicksList = computed(() => {
    const arr = Array.from(this.liveTicks().values());
    arr.sort((a, b) => a.symbol.localeCompare(b.symbol));
    return arr;
  });

  readonly refreshOptions = [
    { label: '5s', value: 5_000 },
    { label: '10s', value: 10_000 },
    { label: '30s', value: 30_000 },
    { label: '60s', value: 60_000 },
    { label: 'Off', value: 0 },
  ];
  refreshInterval = signal(+(localStorage.getItem('arpabox.refreshInterval') ?? 30_000));
  lastUpdated = signal<Date | null>(null);
  lastUpdatedText = signal('');
  detailViewTab = signal<DetailViewTab>('general');
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  readonly chartInfo = {
    currentAllocation: 'Breakdown of the current open exposure by symbol. Slice size represents invested notional, while the tooltip shows exact weight, unrealized P&L, and the number of open positions behind that slice.',
    symbolConcentration: 'Pareto-style concentration view of the current open exposure. Bars show each symbol share, while the line shows how quickly the top symbols accumulate concentration.',
    closedTradeOutcome: 'Distribution of available closed trades by outcome: wins, losses, and break-even results.',
    sessionPerformance: 'Net realized P&L by UTC session bucket. The line shows how many closed trades were recorded in each session.',
    equityCurve: 'Combined daily equity overview built from the available closed-trade history. It shows estimated total money, end-of-day realized equity, daily gross gains, and daily gross losses so large winning or losing days stand out immediately.',
    pnlBySymbol: 'Realized P&L aggregated by symbol over the current closed-trade history window.',
    avgTradeSizeVsResult: 'Compares average trade size and average realized result per symbol using only the history already loaded on the page.',
    heatmap: 'UTC day/hour heatmap of realized P&L. Cell color intensity reflects the result magnitude, and the number inside the cell is the count of closed trades in that slot.',
    timeline: 'Time-bucketed timeline of closed-trade results. Switch the grouping unit to inspect hourly, daily, weekly, monthly, or yearly clustering of outcomes.',
  };

  loading = signal(true);
  error = signal('');
  account = signal<AccountEntry | null>(null);
  pnlEnv = signal('');
  isReadonly = signal(false);
  portfolio = signal<EtoroClientPortfolio | null>(null);
  etoroClosedTrades = signal<EtoroClosedTrade[]>([]);
  etoroHistoryAvailable = signal(true);
  etoroHistoryNote = signal('');

  // MT5-specific state
  mt5AccountInfo = signal<MT5AccountInfo | null>(null);
  mt5Positions = signal<MT5Position[]>([]);
  mt5Orders = signal<MT5Order[]>([]);
  mt5ClosedDeals = signal<MT5ClosedDeal[]>([]);
  closingTicket = signal<number | null>(null);
  closingAll = signal(false);
  cancelingOrderId = signal<number | null>(null);

  /** Which platform is this account? */
  isMT5 = computed(() => this.account()?.platform === 'mt5');

  platformDef = computed(() => {
    const acc = this.account();
    return acc ? getPlatformDef(acc.platform) : undefined;
  });

  /** Available Cash = credit - pending order amounts (eToro) or marginFree (MT5) */
  availableCash = computed(() => {
    if (this.isMT5()) return this.mt5AccountInfo()?.marginFree ?? null;
    const p = this.portfolio();
    if (!p) return null;
    let pending = 0;
    for (const o of p.ordersForOpen ?? []) {
      if ((o.mirrorID ?? 0) === 0) pending += o.amount;
    }
    for (const o of p.orders ?? []) {
      pending += o.amount;
    }
    return p.credit - pending;
  });

  /** Total Invested (eToro) or margin used (MT5) */
  totalInvested = computed(() => {
    if (this.isMT5()) return this.mt5AccountInfo()?.margin ?? null;
    const p = this.portfolio();
    if (!p) return null;
    let total = 0;
    for (const pos of p.positions) total += pos.amount;
    for (const m of p.mirrors ?? []) {
      for (const pos of m.positions ?? []) total += pos.amount;
      total += (m.availableAmount ?? 0) - (m.closedPositionsNetProfit ?? 0);
    }
    for (const o of p.ordersForOpen ?? []) {
      if ((o.mirrorID ?? 0) === 0) {
        total += o.amount + (o.totalExternalCosts ?? 0);
      }
    }
    for (const o of p.orders ?? []) total += o.amount;
    return total;
  });

  /** Unrealized PnL */
  unrealizedPnl = computed(() => {
    if (this.isMT5()) {
      const info = this.mt5AccountInfo();
      if (!info) return null;
      return info.equity - info.balance;
    }
    const p = this.portfolio();
    if (!p) return null;
    let total = 0;
    for (const pos of p.positions) total += pos.unrealizedPnL?.pnL ?? 0;
    for (const m of p.mirrors ?? []) {
      for (const pos of m.positions ?? []) total += pos.unrealizedPnL?.pnL ?? 0;
      total += m.closedPositionsNetProfit ?? 0;
    }
    return total;
  });

  /** Equity = available cash + invested + unrealized (eToro) or direct equity (MT5) */
  equity = computed(() => {
    if (this.isMT5()) return this.mt5AccountInfo()?.equity ?? null;
    const cash = this.availableCash();
    const invested = this.totalInvested();
    const unreal = this.unrealizedPnl();
    if (cash == null || invested == null || unreal == null) return null;
    return cash + invested + unreal;
  });

  positions = computed<EtoroPosition[]>(() => {
    const p = this.portfolio();
    if (!p) return [];
    const all = [...p.positions];
    for (const m of p.mirrors ?? []) {
      all.push(...(m.positions ?? []));
    }
    return all;
  });

  orders = computed(() => {
    const p = this.portfolio();
    if (!p) return [];
    return [...p.orders, ...p.stockOrders, ...p.entryOrders];
  });

  hasPositions = computed(() => this.isMT5() ? this.mt5Positions().length > 0 : this.positions().length > 0);

  // ── Side Distribution ───────────────────────────────────────────────────
  sideDistribution = computed(() => {
    if (this.isMT5()) {
      const pos = this.mt5Positions();
      let longAmt = 0, shortAmt = 0, longCount = 0, shortCount = 0;
      for (const p of pos) {
        const notional = p.volume * p.priceOpen;
        if (p.type === 'buy') { longAmt += notional; longCount++; }
        else { shortAmt += notional; shortCount++; }
      }
      const total = longAmt + shortAmt;
      return {
        long: { amount: longAmt, pct: total ? longAmt / total * 100 : 0, count: longCount },
        short: { amount: shortAmt, pct: total ? shortAmt / total * 100 : 0, count: shortCount },
      };
    }
    const pos = this.positions();
    let longAmt = 0, shortAmt = 0, longCount = 0, shortCount = 0;
    for (const p of pos) {
      if (p.isBuy) { longAmt += p.amount; longCount++; }
      else { shortAmt += p.amount; shortCount++; }
    }
    const total = longAmt + shortAmt;
    return {
      long: { amount: longAmt, pct: total ? longAmt / total * 100 : 0, count: longCount },
      short: { amount: shortAmt, pct: total ? shortAmt / total * 100 : 0, count: shortCount },
    };
  });

  // ── Risk Overview ───────────────────────────────────────────────────────
  riskOverview = computed(() => {
    if (this.isMT5()) {
      const pos = this.mt5Positions();
      let noSL = 0, totalMaxLoss = 0;
      for (const p of pos) {
        const hasSL = p.sl > 0;
        if (!hasSL) { noSL++; totalMaxLoss += p.volume * p.priceOpen; continue; }
        const dist = Math.abs(p.priceOpen - p.sl);
        totalMaxLoss += dist * p.volume;
      }
      const eq = this.equity();
      return {
        positionsWithoutSL: noSL,
        totalMaxLoss,
        maxLossPctOfEquity: eq ? totalMaxLoss / eq * 100 : 0,
      };
    }
    const pos = this.positions();
    let noSL = 0, totalMaxLoss = 0;
    for (const p of pos) {
      const hasSL = !p.isNoStopLoss && (p.stopLossRate ?? 0) > 0;
      if (!hasSL) { noSL++; totalMaxLoss += p.amount; continue; }
      const dist = Math.abs(p.openRate - p.stopLossRate!) / p.openRate;
      totalMaxLoss += p.amount * dist * p.leverage;
    }
    const eq = this.equity();
    return {
      positionsWithoutSL: noSL,
      totalMaxLoss,
      maxLossPctOfEquity: eq ? totalMaxLoss / eq * 100 : 0,
    };
  });

  currentExposure = computed<ExposureSlice[]>(() => {
    const bySymbol = new Map<string, { invested: number; pnl: number; positions: number }>();

    if (this.isMT5()) {
      for (const position of this.mt5Positions()) {
        const symbol = position.symbol;
        const current = bySymbol.get(symbol) ?? { invested: 0, pnl: 0, positions: 0 };
        current.invested += Math.abs(position.volume * position.priceOpen);
        current.pnl += position.profit;
        current.positions += 1;
        bySymbol.set(symbol, current);
      }
    } else {
      for (const position of this.positions()) {
        const symbol = position.symbolFull || position.instrumentDisplayName || '#' + position.instrumentID;
        const current = bySymbol.get(symbol) ?? { invested: 0, pnl: 0, positions: 0 };
        current.invested += position.amount;
        current.pnl += position.unrealizedPnL?.pnL ?? 0;
        current.positions += 1;
        bySymbol.set(symbol, current);
      }
    }

    const total = Array.from(bySymbol.values()).reduce((sum, value) => sum + value.invested, 0);
    return Array.from(bySymbol.entries())
      .map(([symbol, value]) => ({
        symbol,
        invested: value.invested,
        pnl: value.pnl,
        positions: value.positions,
        weightPct: total ? (value.invested / total) * 100 : 0,
      }))
      .sort((a, b) => b.invested - a.invested);
  });

  closedHistory = computed<HistoryTradePoint[]>(() => {
    if (this.isMT5()) {
      return [...this.mt5ClosedDeals()]
        .map((deal) => ({
          id: `${deal.ticket}-${deal.time}`,
          symbol: deal.symbol,
          pnl: deal.net,
          closedAt: new Date(deal.time * 1000).toISOString(),
        }))
        .sort((a, b) => new Date(a.closedAt).getTime() - new Date(b.closedAt).getTime());
    }

    return [...this.etoroClosedTrades()]
      .map((trade) => ({
        id: String(trade.id ?? `${trade.orderId}-${trade.closeDateTime}`),
        symbol: trade.symbolFull || trade.instrumentDisplayName || '#' + trade.instrumentId,
        pnl: trade.netProfit,
        closedAt: trade.closeDateTime,
      }))
      .sort((a, b) => new Date(a.closedAt).getTime() - new Date(b.closedAt).getTime());
  });

  historyStats = computed(() => {
    const trades = this.closedHistory();
    let wins = 0;
    let losses = 0;
    let breakEven = 0;
    let netPnl = 0;
    let grossWin = 0;
    let grossLoss = 0;

    for (const trade of trades) {
      netPnl += trade.pnl;
      if (trade.pnl > 0) {
        wins++;
        grossWin += trade.pnl;
      } else if (trade.pnl < 0) {
        losses++;
        grossLoss += Math.abs(trade.pnl);
      } else {
        breakEven++;
      }
    }

    return {
      total: trades.length,
      wins,
      losses,
      breakEven,
      netPnl,
      grossWin,
      grossLoss,
      winRate: trades.length ? (wins / trades.length) * 100 : 0,
      winLossRatio: losses ? wins / losses : wins > 0 ? Infinity : 0,
    };
  });

  historyMetricCards = computed<HistoryMetricCard[]>(() => {
    const stats = this.historyStats();
    return [
      { label: 'Closed Trades', value: String(stats.total), tone: 'neutral' },
      {
        label: 'Win Rate',
        value: `${stats.winRate.toFixed(1)}%`,
        tone: stats.total === 0 ? 'neutral' : stats.winRate >= 50 ? 'profit' : 'loss',
      },
      {
        label: 'Realized P&L',
        value: fmtMoney(stats.netPnl, true),
        tone: colorMoney(stats.netPnl) ?? 'neutral',
      },
    ];
  });

  tradingDiaryMetricCards = computed<HistoryMetricCard[]>(() => {
    const trades = this.analyticsTrades();
    const byDay = new Map<string, { trades: number; totalSize: number; netPnl: number }>();

    for (const trade of trades) {
      if (!trade.dateKey) continue;
      const current = byDay.get(trade.dateKey) ?? { trades: 0, totalSize: 0, netPnl: 0 };
      current.trades += 1;
      current.totalSize += trade.size;
      current.netPnl += trade.pnl;
      byDay.set(trade.dateKey, current);
    }

    const dailyRows = Array.from(byDay.entries()).map(([dateKey, value]) => ({
      dateKey,
      trades: value.trades,
      totalSize: value.totalSize,
      avgSize: value.trades ? value.totalSize / value.trades : 0,
      netPnl: value.netPnl,
    }));
    const wins = trades.filter((trade) => trade.pnl > 0).map((trade) => trade.pnl);
    const losses = trades.filter((trade) => trade.pnl < 0).map((trade) => trade.pnl);
    const avgPnl = trades.length ? trades.reduce((sum, trade) => sum + trade.pnl, 0) / trades.length : 0;
    const avgDaily = dailyRows.length ? dailyRows.reduce((sum, day) => sum + day.netPnl, 0) / dailyRows.length : 0;
    const avgWeekly = averageGroupedPnl(trades, (trade) => toIsoWeekKey(trade.closedAt));
    const avgMonthly = averageGroupedPnl(trades, (trade) => toMonthKey(trade.closedAt));
    const avgWin = wins.length ? wins.reduce((sum, value) => sum + value, 0) / wins.length : 0;
    const avgLossAbs = losses.length ? Math.abs(losses.reduce((sum, value) => sum + value, 0) / losses.length) : 0;
    const rewardRisk = avgLossAbs > 0 ? avgWin / avgLossAbs : avgWin > 0 ? Number.POSITIVE_INFINITY : null;
    const bestTrade = trades.reduce<typeof trades[number] | null>((best, trade) => !best || trade.pnl > best.pnl ? trade : best, null);
    const worstTrade = trades.reduce<typeof trades[number] | null>((worst, trade) => !worst || trade.pnl < worst.pnl ? trade : worst, null);

    return [
      { label: 'Avg Trade P&L', value: fmtMoney(avgPnl, true), tone: colorMoney(avgPnl) ?? 'neutral' },
      { label: 'Avg Daily P&L', value: fmtMoney(avgDaily, true), tone: colorMoney(avgDaily) ?? 'neutral' },
      { label: 'Avg Weekly P&L', value: fmtMoney(avgWeekly, true), tone: colorMoney(avgWeekly) ?? 'neutral' },
      { label: 'Avg Monthly P&L', value: fmtMoney(avgMonthly, true), tone: colorMoney(avgMonthly) ?? 'neutral' },
      {
        label: 'Avg Win',
        value: fmtMoney(avgWin, true),
        tone: wins.length ? 'profit' : 'neutral',
      },
      {
        label: 'Avg Loss',
        value: fmtMoney(losses.length ? -avgLossAbs : 0, true),
        tone: losses.length ? 'loss' : 'neutral',
      },
      {
        label: 'Reward/Risk',
        value: rewardRisk == null ? '—' : Number.isFinite(rewardRisk) ? `${rewardRisk.toFixed(2)}:1` : '∞',
        tone: rewardRisk == null ? 'neutral' : rewardRisk > 1 ? 'profit' : rewardRisk < 1 ? 'loss' : 'neutral',
      },
      {
        label: 'Best',
        value: bestTrade ? fmtMoney(bestTrade.pnl, true) : '—',
        tone: bestTrade ? colorMoney(bestTrade.pnl) ?? 'neutral' : 'neutral',
      },
      {
        label: 'Worst',
        value: worstTrade ? fmtMoney(worstTrade.pnl, true) : '—',
        tone: worstTrade ? colorMoney(worstTrade.pnl) ?? 'neutral' : 'neutral',
      },
    ];
  });

  tradeEfficiencyMetricCards = computed<HistoryMetricCard[]>(() => {
    if (this.isMT5()) {
      const deals = this.mt5ClosedDeals();
      if (!deals.length) return [];

      let totalMs = 0;
      let durationCount = 0;
      let totalFees = 0;
      let totalNetPerHour = 0;
      let netPerHourCount = 0;

      for (const d of deals) {
        totalFees += Math.abs(d.commission ?? 0) + Math.abs(d.swap ?? 0);
        if (d.timeIn != null) {
          const ms = Math.max(0, (d.time - d.timeIn) * 1000);
          totalMs += ms;
          durationCount++;
          const hours = ms / 3_600_000;
          if (hours > 0) { totalNetPerHour += d.net / hours; netPerHourCount++; }
        }
      }

      const avgFees       = totalFees / deals.length;
      const avgMs         = durationCount    ? totalMs / durationCount          : 0;
      const avgNetPerHour = netPerHourCount  ? totalNetPerHour / netPerHourCount : null;

      return [
        { label: 'Avg Duration', value: durationCount ? fmtMs(avgMs) : '—', tone: 'neutral' },
        { label: 'Avg Fees', value: fmtMoney(avgFees), tone: avgFees > 0 ? 'loss' : 'neutral' },
        { label: 'Avg Score', value: '—', tone: 'neutral' },
        {
          label: 'Avg NET/h',
          value: avgNetPerHour != null ? fmtMoney(avgNetPerHour, true) + '/h' : '—',
          tone: colorMoney(avgNetPerHour) ?? 'neutral',
        },
      ];
    }

    // eToro path
    const trades = this.etoroClosedTrades();
    if (!trades.length) return [];

    let totalMs = 0;
    let durationCount = 0;
    let totalFees = 0;
    let totalScore = 0;
    let scoreCount = 0;
    let totalNetPerHour = 0;
    let netPerHourCount = 0;

    for (const t of trades) {
      const openMs = new Date(t.openDateTime).getTime();
      const closeMs = new Date(t.closeDateTime).getTime();
      totalFees += t.totalFees ?? 0;
      if (isFinite(openMs) && isFinite(closeMs)) {
        const ms = Math.max(0, closeMs - openMs);
        totalMs += ms;
        durationCount++;
        const hours = ms / 3_600_000;
        if (hours > 0) {
          totalNetPerHour += t.netProfit / hours;
          netPerHourCount++;
          const s = tradeScore(t);
          if (s != null) { totalScore += s; scoreCount++; }
        }
      }
    }

    const avgMs        = durationCount   ? totalMs / durationCount     : 0;
    const avgFees      = trades.length   ? totalFees / trades.length   : 0;
    const avgScore     = scoreCount      ? totalScore / scoreCount     : null;
    const avgNetPerHour = netPerHourCount ? totalNetPerHour / netPerHourCount : null;

    return [
      { label: 'Avg Duration', value: fmtMs(avgMs), tone: 'neutral' },
      { label: 'Avg Fees', value: fmtMoney(avgFees), tone: avgFees > 0 ? 'loss' : 'neutral' },
      {
        label: 'Avg Score',
        value: avgScore != null ? fmtNum(avgScore, 2, true) : '—',
        tone: colorMoney(avgScore) ?? 'neutral',
      },
      {
        label: 'Avg NET/h',
        value: avgNetPerHour != null ? fmtMoney(avgNetPerHour, true) + '/h' : '—',
        tone: colorMoney(avgNetPerHour) ?? 'neutral',
      },
    ];
  });

  summaryMetricCards = computed<HistoryMetricCard[]>(() => [
    ...this.historyMetricCards(),
    ...this.tradingDiaryMetricCards(),
    ...this.tradeEfficiencyMetricCards(),
  ]);

  topSummaryCards = computed<HistoryMetricCard[]>(() => {
    const byLabel = new Map(this.summaryMetricCards().map((card) => [card.label, card]));
    const cashLabel = this.isMT5() ? 'Balance' : 'Available Cash';
    const investedLabel = this.isMT5() ? 'Margin Used' : 'Total Invested';

    return [
      {
        label: 'Equity',
        value: fmtMoneyGrouped(this.equity()),
        tone: colorMoney(this.equity()) ?? 'neutral',
      },
      {
        label: cashLabel,
        value: fmtMoneyGrouped(this.isMT5() ? this.mt5AccountInfo()?.balance ?? null : this.availableCash()),
        tone: 'neutral',
      },
      {
        label: investedLabel,
        value: fmtMoneyGrouped(this.totalInvested()),
        tone: 'neutral',
      },
      byLabel.get('Closed Trades'),
      byLabel.get('Realized P&L'),
      {
        label: 'Unrealized P&L',
        value: fmtMoneyGrouped(this.unrealizedPnl(), true),
        tone: colorMoney(this.unrealizedPnl()) ?? 'neutral',
      },
      byLabel.get('Win Rate'),
      byLabel.get('Reward/Risk'),
      byLabel.get('Avg Win'),
      byLabel.get('Avg Loss'),
      byLabel.get('Best'),
      byLabel.get('Worst'),
      byLabel.get('Avg Trade P&L'),
      byLabel.get('Avg Daily P&L'),
      byLabel.get('Avg Weekly P&L'),
      byLabel.get('Avg Monthly P&L'),
      byLabel.get('Avg Duration'),
      byLabel.get('Avg Fees'),
      byLabel.get('Avg Score'),
      byLabel.get('Avg NET/h'),
    ].filter((card): card is HistoryMetricCard => !!card);
  });

  historyAnalyticsNote = computed(() => {
    const trades = this.closedHistory();
    const first = trades[0]?.closedAt;
    const last = trades[trades.length - 1]?.closedAt;
    const range = first && last
      ? `${fmtDate(first)} → ${fmtDate(last)}`
      : '';

    if (this.isMT5()) {
      return trades.length
        ? `${trades.length} closed trades in the available MT5 history window (${range})`
        : 'MT5 analytics are based on closed trades from the available history window.';
    }

    if (!this.etoroHistoryAvailable()) {
      return this.etoroHistoryNote() || 'History is not available for this eToro token.';
    }

    return trades.length
      ? `${trades.length} closed trades in the available broker history (${range})`
      : 'History analytics will appear here once closed trades are available.';
  });

  analyticsTrades = computed<TradingDiaryTrade[]>(() => {
    const rows: TradingDiaryTrade[] = [];

    if (this.isMT5()) {
      for (const deal of this.mt5ClosedDeals()) {
        const closedAt = new Date(deal.time * 1000).toISOString();
        if (!Number.isFinite(new Date(closedAt).getTime())) continue;

        rows.push({
          id: `${deal.ticket}-${deal.time}`,
          symbol: deal.symbol,
          pnl: deal.net,
          size: Math.abs(deal.volume * deal.price),
          closedAt,
          side: deal.type,
          session: toSessionBucket(closedAt),
          dayIndex: toUtcDayIndex(closedAt),
          hour: toUtcHour(closedAt),
          dateKey: toUtcDateKey(closedAt),
        });
      }
    } else {
      for (const trade of this.etoroClosedTrades()) {
        const closedAt = trade.closeDateTime;
        if (!Number.isFinite(new Date(closedAt).getTime())) continue;

        rows.push({
          id: String(trade.id ?? `${trade.orderId}-${trade.closeDateTime}`),
          symbol: trade.symbolFull || trade.instrumentDisplayName || '#' + trade.instrumentId,
          pnl: trade.netProfit,
          size: Math.abs(trade.initialInvestment || trade.amount || 0),
          closedAt,
          side: trade.isBuy ? 'buy' : 'sell',
          session: toSessionBucket(closedAt),
          dayIndex: toUtcDayIndex(closedAt),
          hour: toUtcHour(closedAt),
          dateKey: toUtcDateKey(closedAt),
        });
      }
    }

    return rows.sort((left, right) => new Date(left.closedAt).getTime() - new Date(right.closedAt).getTime());
  });

  historyHeatmapCells = computed<AccountHistoryHeatmapCell[]>(() => {
    const byKey = new Map<string, AccountHistoryHeatmapCell>();

    for (const trade of this.analyticsTrades()) {
      const key = `${trade.dayIndex}-${trade.hour}`;
      const current = byKey.get(key) ?? { dayIndex: trade.dayIndex, hour: trade.hour, pnl: 0, trades: 0 };
      current.pnl += trade.pnl;
      current.trades += 1;
      byKey.set(key, current);
    }

    const cells: AccountHistoryHeatmapCell[] = [];
    for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
      for (let hour = 0; hour < 24; hour++) {
        cells.push(byKey.get(`${dayIndex}-${hour}`) ?? { dayIndex, hour, pnl: 0, trades: 0 });
      }
    }
    return cells;
  });

  calendarHistoryDays = computed<AccountHistoryCalendarDay[]>(() => {
    const byDay = new Map<string, AccountHistoryCalendarDay>();

    for (const trade of this.analyticsTrades()) {
      if (!trade.dateKey) continue;
      const current = byDay.get(trade.dateKey) ?? {
        date: trade.dateKey,
        pnl: 0,
        trades: 0,
        wins: 0,
        losses: 0,
        breakEven: 0,
        grossProfit: 0,
        grossLossAbs: 0,
      };
      current.pnl += trade.pnl;
      current.trades += 1;
      if (trade.pnl > 0) {
        current.wins = (current.wins ?? 0) + 1;
        current.grossProfit = (current.grossProfit ?? 0) + trade.pnl;
      } else if (trade.pnl < 0) {
        current.losses = (current.losses ?? 0) + 1;
        current.grossLossAbs = (current.grossLossAbs ?? 0) + Math.abs(trade.pnl);
      } else {
        current.breakEven = (current.breakEven ?? 0) + 1;
      }
      byDay.set(trade.dateKey, current);
    }

    return Array.from(byDay.values()).sort((left, right) => left.date.localeCompare(right.date));
  });

  currentAllocationChart = computed<ChartConfiguration>(() => {
    const slices = this.currentExposure();
    const grayscaleColors = slices.map((_, index) => grayscalePaletteColor(index, slices.length));

    return {
      type: 'doughnut',
      data: {
        labels: slices.map((slice) => slice.symbol),
        datasets: [{
          data: slices.map((slice) => slice.invested),
          backgroundColor: grayscaleColors,
          borderColor: '#0a0a0a',
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#ccc', padding: 10, boxWidth: 12 },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const slice = slices[ctx.dataIndex];
                return `${slice.symbol}: ${fmtMoney(slice.invested)} (${slice.weightPct.toFixed(1)}%)`;
              },
              afterLabel: (ctx) => {
                const slice = slices[ctx.dataIndex];
                return `P&L: ${fmtMoney(slice.pnl, true)} • ${slice.positions} positions`;
              },
            },
          },
        },
      },
    };
  });

  equityCurveChart = computed<ChartConfiguration>(() => {
    const days = this.calendarHistoryDays();
    let cumulative = 0;
    const realizedEquity = days.map((day) => {
      cumulative += day.pnl;
      return cumulative;
    });

    const dailyGain = days.map((day) => day.grossProfit ?? 0);
    const dailyLoss = days.map((day) => -(day.grossLossAbs ?? 0));

    const finalRealizedEquity = realizedEquity.at(-1) ?? 0;
    const currentEquity = this.equity();
    const moneyBase = currentEquity != null && Number.isFinite(currentEquity)
      ? currentEquity - finalRealizedEquity
      : 0;
    const totalMoney = realizedEquity.map((value) => moneyBase + value);

    const equityHoverGuidePlugin: Plugin = {
      id: 'equityHoverGuide',
      afterDraw: (chart) => {
        const activeElements = chart.tooltip?.getActiveElements?.() ?? [];
        if (!activeElements.length) return;

        const x = activeElements[0]?.element?.x;
        if (x == null) return;

        const { ctx, chartArea } = chart;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x, chartArea.top);
        ctx.lineTo(x, chartArea.bottom);
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.setLineDash([5, 5]);
        ctx.stroke();
        ctx.restore();
      },
    };

    return {
      type: 'line',
      data: {
        labels: days.map((day) => `${day.date}T00:00:00.000Z`),
        datasets: [
          {
            label: 'Total Money',
            data: totalMoney,
            yAxisID: 'yMoney',
            borderColor: '#60a5fa',
            backgroundColor: 'transparent',
            pointRadius: 0,
            pointHoverRadius: 0,
            tension: 0.28,
            borderWidth: 2.2,
          },
          {
            label: 'Realized Equity',
            data: realizedEquity,
            yAxisID: 'yPnl',
            borderColor: '#e5e7eb',
            backgroundColor: 'transparent',
            pointBackgroundColor: days.map((day) => day.pnl > 0 ? '#22c55e' : day.pnl < 0 ? '#ef4444' : '#666666'),
            pointRadius: 2.5,
            pointHoverRadius: 5,
            tension: 0.28,
            borderWidth: 2,
            segment: {
              borderColor: (ctx: any) => {
                const start = Number(ctx.p0?.parsed?.y ?? 0);
                const end = Number(ctx.p1?.parsed?.y ?? 0);
                if (start >= 0 && end >= 0) return '#22c55e';
                if (start <= 0 && end <= 0) return '#ef4444';
                return '#e5e7eb';
              },
            },
          },
          {
            label: 'Daily Gain',
            data: dailyGain,
            yAxisID: 'yPnl',
            borderColor: '#34d399',
            backgroundColor: 'transparent',
            pointRadius: 2,
            pointHoverRadius: 4,
            tension: 0.2,
            borderWidth: 1.8,
            borderDash: [7, 5],
          },
          {
            label: 'Daily Loss',
            data: dailyLoss,
            yAxisID: 'yPnl',
            borderColor: '#ef4444',
            backgroundColor: 'transparent',
            pointRadius: 2,
            pointHoverRadius: 4,
            tension: 0.2,
            borderWidth: 1.8,
            borderDash: [4, 4],
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false,
          axis: 'x',
        },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#ccc', padding: 14 },
          },
          tooltip: {
            mode: 'index',
            intersect: false,
            callbacks: {
              title: (items) => items[0] ? fmtDate(String(items[0].label)) : '',
              label: (ctx) => `${ctx.dataset.label}: ${fmtMoney(Number(ctx.raw ?? 0), true)}`,
              afterBody: (items) => {
                const day = days[items[0]?.dataIndex ?? -1];
                return day ? [
                  `Net Day P&L: ${fmtMoney(day.pnl, true)}`,
                  `Gross Gain: ${fmtMoney(day.grossProfit ?? 0, true)}`,
                  `Gross Loss: ${fmtMoney(-(day.grossLossAbs ?? 0), true)}`,
                  `Trades: ${day.trades}`,
                ] : [];
              },
            },
          },
        },
        scales: {
          x: {
            type: 'time',
            time: {
              tooltipFormat: 'dd MMM yyyy',
              displayFormats: CHART_TIME_DISPLAY_FORMATS,
            },
            ticks: { color: '#888', maxRotation: 60, autoSkip: true },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
          yMoney: {
            position: 'left',
            ticks: { color: '#60a5fa' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
          yPnl: {
            position: 'right',
            ticks: { color: '#888' },
            grid: { drawOnChartArea: false },
          },
        },
      },
      plugins: [equityHoverGuidePlugin],
    };
  });

  winLossChart = computed<ChartConfiguration>(() => {
    const stats = this.historyStats();
    const data = [stats.wins, stats.losses];
    const labels = ['Wins', 'Losses'];
    const colors = ['#22c55e', '#ef4444'];

    if (stats.breakEven > 0) {
      data.push(stats.breakEven);
      labels.push('Break-even');
      colors.push('#666666');
    }

    return {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: colors,
          borderColor: '#0a0a0a',
          borderWidth: 3,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '65%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#ccc', padding: 16 },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const total = data.reduce((sum, value) => sum + value, 0);
                const raw = Number(ctx.raw ?? 0);
                const pct = total > 0 ? ((raw / total) * 100).toFixed(1) : '0.0';
                return `${ctx.label}: ${raw} (${pct}%)`;
              },
            },
          },
        },
      },
    };
  });

  sessionPerformanceChart = computed<ChartConfiguration>(() => {
    const order: SessionBucket[] = ['Asia', 'London', 'New York', 'Off-hours'];
    const rows = order.map((session) => {
      const trades = this.analyticsTrades().filter((trade) => trade.session === session);
      return {
        session,
        label: SESSION_LABELS[session],
        pnl: trades.reduce((sum, trade) => sum + trade.pnl, 0),
        trades: trades.length,
      };
    });

    const sessionIconPlugin: Plugin = {
      id: 'sessionIcons',
      afterDraw: (chart) => {
        const xScale = chart.scales['x'];
        if (!xScale) return;

        const ctx = chart.ctx;
        const iconWidth = 18;
        const iconHeight = 12;
        const labelY = chart.chartArea.bottom + 6;

        ctx.save();
        rows.forEach((row, index) => {
          const x = xScale.getPixelForTick(index) - iconWidth / 2;
          switch (row.session) {
            case 'Asia':
              drawJapanFlag(ctx, x, labelY, iconWidth, iconHeight);
              break;
            case 'London':
              drawUkFlag(ctx, x, labelY, iconWidth, iconHeight);
              break;
            case 'New York':
              drawUsFlag(ctx, x, labelY, iconWidth, iconHeight);
              break;
            case 'Off-hours':
              drawMoonIcon(ctx, x + 1, labelY, iconWidth - 2, iconHeight);
              break;
          }
        });
        ctx.restore();
      },
    };

    return {
      type: 'bar',
      data: {
        labels: rows.map((row) => row.label),
        datasets: [
          {
            label: 'Net P&L',
            data: rows.map((row) => row.pnl),
            backgroundColor: rows.map((row) => row.pnl > 0 ? '#22c55e' : row.pnl < 0 ? '#ef4444' : '#666666'),
            borderRadius: 6,
            yAxisID: 'y',
          },
          {
            type: 'line',
            label: 'Trades',
            data: rows.map((row) => row.trades),
            yAxisID: 'y1',
            borderColor: '#f59e0b',
            backgroundColor: '#f59e0b',
            pointRadius: 4,
            pointHoverRadius: 5,
            tension: 0.25,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#ccc', padding: 14 },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => ctx.dataset.label === 'Trades'
                ? `Trades: ${Number(ctx.raw ?? 0)}`
                : `Net P&L: ${fmtMoney(Number(ctx.raw ?? 0), true)}`,
            },
          },
        },
        scales: {
          x: {
            ticks: {
              color: '#ccc',
              padding: 22,
            },
            grid: { display: false },
          },
          y: {
            position: 'left',
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
          y1: {
            position: 'right',
            ticks: { color: '#f59e0b' },
            grid: { drawOnChartArea: false },
          },
        },
      },
      plugins: [sessionIconPlugin],
    };
  });

  symbolConcentrationChart = computed<ChartConfiguration>(() => {
    const exposure = this.currentExposure();
    const cumulativeWeights = exposure.map((_, index) =>
      exposure.slice(0, index + 1).reduce((sum, slice) => sum + slice.weightPct, 0),
    );
    const grayscaleColors = exposure.map((_, index) => grayscalePaletteColor(index, exposure.length));

    return {
      type: 'bar',
      data: {
        labels: exposure.map((slice) => slice.symbol),
        datasets: [
          {
            type: 'bar',
            label: 'Share %',
            data: exposure.map((slice) => slice.weightPct),
            backgroundColor: grayscaleColors,
            borderColor: '#0a0a0a',
            borderWidth: 1,
            borderRadius: 6,
            yAxisID: 'y',
            order: 2,
          },
          {
            type: 'line',
            label: 'Cumulative %',
            data: cumulativeWeights,
            borderColor: '#22c55e',
            backgroundColor: '#22c55e',
            pointBackgroundColor: '#22c55e',
            pointBorderColor: '#0a0a0a',
            pointBorderWidth: 1,
            pointRadius: 4,
            pointHoverRadius: 5,
            tension: 0.22,
            yAxisID: 'y1',
            borderWidth: 3,
            order: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#ccc', padding: 12 },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => ctx.dataset.label === 'Cumulative %'
                ? `Cumulative: ${Number(ctx.raw ?? 0).toFixed(1)}%`
                : `${ctx.label}: ${Number(ctx.raw ?? 0).toFixed(1)}% of open exposure`,
              afterLabel: (ctx) => {
                if (ctx.dataset.label === 'Cumulative %') return '';
                const slice = exposure[ctx.dataIndex];
                if (!slice) return '';
                return [
                  `Rank: #${ctx.dataIndex + 1}`,
                  `Cumulative top ${ctx.dataIndex + 1}: ${cumulativeWeights[ctx.dataIndex].toFixed(1)}%`,
                  `Invested: ${fmtMoney(slice.invested)}`,
                  `Open P&L: ${fmtMoney(slice.pnl, true)} • ${slice.positions} positions`,
                ];
              },
            },
          },
        },
        scales: {
          x: {
            ticks: { color: '#ccc', maxRotation: 0, minRotation: 0 },
            grid: { display: false },
          },
          y: {
            position: 'left',
            min: 0,
            max: 100,
            ticks: {
              color: '#888',
              callback: (value) => `${value}%`,
            },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
          y1: {
            position: 'right',
            min: 0,
            max: 100,
            ticks: {
              color: '#22c55e',
              callback: (value) => `${value}%`,
            },
            grid: { drawOnChartArea: false },
          },
        },
      },
    };
  });

  pnlBySymbolChart = computed<ChartConfiguration>(() => {
    const bySymbol = new Map<string, number>();
    for (const trade of this.closedHistory()) {
      bySymbol.set(trade.symbol, (bySymbol.get(trade.symbol) ?? 0) + trade.pnl);
    }
    const rows = Array.from(bySymbol.entries())
      .map(([symbol, pnl]) => ({ symbol, pnl }))
      .sort((a, b) => b.pnl - a.pnl);

    return {
      type: 'bar',
      data: {
        labels: rows.map((row) => row.symbol),
        datasets: [{
          data: rows.map((row) => row.pnl),
          backgroundColor: rows.map((row) => row.pnl > 0 ? '#22c55e' : row.pnl < 0 ? '#ef4444' : '#666666'),
          borderRadius: 4,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `P&L: ${fmtMoney(Number(ctx.raw ?? 0), true)}`,
            },
          },
        },
        scales: {
          x: {
            ticks: { color: '#888' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
          y: {
            ticks: { color: '#ccc' },
            grid: { display: false },
          },
        },
      },
    };
  });

  avgTradeSizeVsResultChart = computed<ChartConfiguration>(() => {
    const bySymbol = new Map<string, {
      totalSize: number;
      totalPnl: number;
      count: number;
      wins: number;
      grossProfit: number;
      grossLossAbs: number;
    }>();
    for (const trade of this.analyticsTrades()) {
      const current = bySymbol.get(trade.symbol) ?? {
        totalSize: 0,
        totalPnl: 0,
        count: 0,
        wins: 0,
        grossProfit: 0,
        grossLossAbs: 0,
      };
      current.totalSize += trade.size;
      current.totalPnl += trade.pnl;
      current.count += 1;
      if (trade.pnl > 0) {
        current.wins += 1;
        current.grossProfit += trade.pnl;
      } else if (trade.pnl < 0) {
        current.grossLossAbs += Math.abs(trade.pnl);
      }
      bySymbol.set(trade.symbol, current);
    }

    const rows = Array.from(bySymbol.entries())
      .map(([symbol, value]) => ({
        symbol,
        totalSize: value.totalSize,
        totalPnl: value.totalPnl,
        avgSize: value.count ? value.totalSize / value.count : 0,
        avgPnl: value.count ? value.totalPnl / value.count : 0,
        count: value.count,
        wins: value.wins,
        winRatePct: value.count ? (value.wins / value.count) * 100 : 0,
        efficiencyPct: value.totalSize ? (value.totalPnl / value.totalSize) * 100 : 0,
        profitFactor: value.grossLossAbs ? value.grossProfit / value.grossLossAbs : null,
        hasOnlyWinners: value.grossProfit > 0 && value.grossLossAbs === 0,
      }))
      .sort((left, right) => right.avgSize - left.avgSize);

    const totalAnalyzedSize = rows.reduce((sum, row) => sum + row.totalSize, 0);
    const totalAnalyzedPnl = rows.reduce((sum, row) => sum + row.totalPnl, 0);
    const portfolioEfficiencyPct = totalAnalyzedSize ? (totalAnalyzedPnl / totalAnalyzedSize) * 100 : 0;

    return {
      type: 'bar',
      data: {
        labels: rows.map((row) => row.symbol),
        datasets: [
          {
            label: 'Avg Trade Size',
            data: rows.map((row) => row.avgSize),
            backgroundColor: '#3b82f6',
            borderRadius: 4,
            yAxisID: 'y',
            order: 2,
          },
          {
            type: 'line',
            label: 'Avg P&L',
            data: rows.map((row) => row.avgPnl),
            yAxisID: 'y1',
            borderColor: '#ffffff',
            backgroundColor: 'transparent',
            pointBackgroundColor: rows.map((row) => row.avgPnl > 0 ? '#22c55e' : row.avgPnl < 0 ? '#ef4444' : '#666666'),
            pointRadius: 4,
            pointHoverRadius: 5,
            tension: 0.25,
            borderWidth: 2,
            order: 1,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: '#ccc', padding: 14 },
          },
          tooltip: {
            mode: 'index',
            intersect: false,
            callbacks: {
              afterBody: (items) => {
                const row = rows[items[0]?.dataIndex ?? -1];
                if (!row) return [];

                const efficiencyDelta = row.efficiencyPct - portfolioEfficiencyPct;
                const profitFactorText = row.hasOnlyWinners
                  ? 'Only winners in sample'
                  : row.profitFactor == null
                    ? '—'
                    : `${row.profitFactor.toFixed(2)}x`;

                return [
                  '',
                  `Efficiency: ${fmtPct(row.efficiencyPct, 2, true)}`,
                  `P&L per $100 traded: ${fmtMoney(row.efficiencyPct, true)}`,
                  `Win rate: ${fmtPct(row.winRatePct, 1)}`,
                  `Profit factor: ${profitFactorText}`,
                  `Total P&L: ${fmtMoney(row.totalPnl, true)}`,
                  `Total size analyzed: ${fmtMoney(row.totalSize)}`,
                  `Trades: ${row.count}`,
                  `Vs portfolio efficiency: ${efficiencyDelta >= 0 ? '+' : ''}${efficiencyDelta.toFixed(2)} pp`,
                ];
              },
              label: (ctx) => ctx.dataset.label === 'Avg P&L'
                ? `Avg P&L: ${fmtMoney(Number(ctx.raw ?? 0), true)}`
                : `Avg Trade Size: ${fmtMoney(Number(ctx.raw ?? 0))}`,
            },
          },
        },
        scales: {
          x: {
            ticks: { color: '#ccc' },
            grid: { display: false },
          },
          y: {
            position: 'left',
            ticks: { color: '#3b82f6' },
            grid: { color: 'rgba(255,255,255,0.05)' },
          },
          y1: {
            position: 'right',
            ticks: { color: '#fff' },
            grid: { drawOnChartArea: false },
          },
        },
      },
    };
  });

  setDetailViewTab(tab: DetailViewTab): void {
    this.detailViewTab.set(tab);
  }

  performanceTopTrades = computed(() => {
    return [...this.analyticsTrades()]
      .filter((trade) => trade.pnl > 0)
      .sort((a, b) => b.pnl - a.pnl)
      .slice(0, 10);
  });

  performanceWorstTrades = computed(() => {
    return [...this.analyticsTrades()]
      .filter((trade) => trade.pnl < 0)
      .sort((a, b) => a.pnl - b.pnl)
      .slice(0, 10);
  });

  // ── Risk tab ──────────────────────────────────────────────────────────
  riskOpenBySymbol = computed(() => {
    const exposure = this.currentExposure();
    const equity = this.equity() ?? 0;
    return exposure.map((slice) => ({
      ...slice,
      pctOfEquity: equity ? (slice.invested / equity) * 100 : 0,
    }));
  });

  riskPositionsWithoutSL = computed(() => {
    if (this.isMT5()) {
      return this.mt5Positions()
        .filter((p) => !(p.sl > 0))
        .map((p) => ({
          symbol: p.symbol,
          side: p.type as 'buy' | 'sell',
          volume: p.volume,
          notional: p.volume * p.priceOpen,
          profit: p.profit,
          ticket: p.ticket,
        }));
    }
    return this.positions()
      .filter((p) => p.isNoStopLoss || !((p.stopLossRate ?? 0) > 0))
      .map((p) => ({
        symbol: p.symbolFull || p.instrumentDisplayName || '#' + p.instrumentID,
        side: (p.isBuy ? 'buy' : 'sell') as 'buy' | 'sell',
        volume: p.amount,
        notional: p.amount,
        profit: p.unrealizedPnL?.pnL ?? 0,
        ticket: p.positionID ?? 0,
      }));
  });


  // ── Journal tab ───────────────────────────────────────────────────────
  journalDailyRows = computed(() => {
    const trades = this.analyticsTrades();
    const map = new Map<string, {
      dateKey: string;
      trades: number;
      wins: number;
      losses: number;
      netPnl: number;
      symbols: Set<string>;
    }>();
    for (const trade of trades) {
      if (!trade.dateKey) continue;
      const cur = map.get(trade.dateKey) ?? {
        dateKey: trade.dateKey,
        trades: 0, wins: 0, losses: 0, netPnl: 0,
        symbols: new Set<string>(),
      };
      cur.trades += 1;
      cur.netPnl += trade.pnl;
      if (trade.pnl > 0) cur.wins += 1;
      else if (trade.pnl < 0) cur.losses += 1;
      cur.symbols.add(trade.symbol);
      map.set(trade.dateKey, cur);
    }
    return Array.from(map.values())
      .sort((a, b) => a.dateKey < b.dateKey ? 1 : -1)
      .map((row) => ({
        dateKey: row.dateKey,
        trades: row.trades,
        wins: row.wins,
        losses: row.losses,
        netPnl: row.netPnl,
        winRate: row.trades ? (row.wins / row.trades) * 100 : 0,
        symbolItems: Array.from(row.symbols).sort(),
        symbolList: Array.from(row.symbols).sort().join(', '),
      }));
  });

  journalNotes = signal<Record<string, string>>({});

  private journalStorageKey(): string {
    return `arpabox.journal.${this.accountId ?? 'unknown'}`;
  }

  private loadJournalNotes(): void {
    try {
      const raw = localStorage.getItem(this.journalStorageKey());
      this.journalNotes.set(raw ? JSON.parse(raw) : {});
    } catch {
      this.journalNotes.set({});
    }
  }

  setJournalNote(dateKey: string, note: string): void {
    const next = { ...this.journalNotes(), [dateKey]: note };
    if (!note) delete next[dateKey];
    this.journalNotes.set(next);
    try {
      localStorage.setItem(this.journalStorageKey(), JSON.stringify(next));
    } catch { /* storage may be unavailable */ }
  }

  // ── Formatting helpers exposed to template ────────────────────────────
  fmtMoney = fmtMoney;
  fmtMoneyGrouped = fmtMoneyGrouped;
  fmtPct = fmtPct;
  fmtNum = fmtNum;
  fmtUnixDate = fmtUnixDate;

  formatProfitFactor(value: number | null): string {
    if (value == null) return '—';
    if (!Number.isFinite(value)) return '∞';
    return `${value.toFixed(2)}x`;
  }

  formatRewardRisk(value: number | null): string {
    if (value == null) return '—';
    if (!Number.isFinite(value)) return '∞';
    return `${value.toFixed(2)}:1`;
  }

  trackByDateKey = (_: number, row: { dateKey: string }) => row.dateKey;
  trackByWeekKey = (_: number, row: { weekKey: string }) => row.weekKey;
  trackByMonthKey = (_: number, row: { monthKey: string }) => row.monthKey;
  trackByRuleId = (_: number, row: { id: string }) => row.id;
  trackByTradeId = (_: number, row: { id: string }) => row.id;
  trackByTicket = (_: number, row: { ticket: number }) => row.ticket;

  // ── Table columns ──────────────────────────────────────────────────────
  /** eToro Open Positions. */
  readonly etoroPosColumns: DataTableColumn<EtoroPosition>[] = [
    { key: 'symbol', label: 'Instrument', tooltip: 'Instrument',
      sortValue: p => p.symbolFull || p.instrumentDisplayName || String(p.instrumentID),
      format: p => p.symbolFull || p.instrumentDisplayName || '#' + p.instrumentID,
      extraClass: () => 'mono' },
    { key: 'side', label: 'Side', align: 'center',
      sortValue: p => p.isBuy ? 'BUY' : 'SELL',
      format: p => p.isBuy ? 'BUY' : 'SELL',
      extraClass: p => p.isBuy ? 'buy' : 'sell' },
    { key: 'amount', label: 'Amount', align: 'right', tooltip: 'Amount invested (margin)',
      sortValue: p => p.amount,
      format: p => fmtMoney(p.amount) },
    { key: 'weight', label: 'Weight %', align: 'right', tooltip: 'Percentage of total invested',
      sortValue: p => {
        const invested = this.totalInvested();
        return invested ? (p.amount / invested) * 100 : 0;
      },
      format: p => {
        const invested = this.totalInvested();
        return invested ? fmtPct((p.amount / invested) * 100, 1) : '—';
      },
      extraClass: () => 'mono' },
    { key: 'units', label: 'Units', align: 'right',
      sortValue: p => p.units,
      format: p => fmtNum(p.units, 4) },
    { key: 'leverage', label: 'Lev.', align: 'center',
      sortValue: p => p.leverage,
      format: p => 'x' + p.leverage },
    { key: 'openRate', label: 'Open', align: 'right',
      sortValue: p => p.openRate,
      format: p => fmtNum(p.openRate, 5),
      extraClass: () => 'mono' },
    { key: 'closeRate', label: 'Current', align: 'right',
      sortValue: p => p.unrealizedPnL?.closeRate ?? 0,
      format: p => fmtNum(p.unrealizedPnL?.closeRate, 5),
      extraClass: () => 'mono' },
    { key: 'sl', label: 'SL', align: 'right', tooltip: 'Stop Loss',
      sortValue: p => (!p.isNoStopLoss && p.stopLossRate) ? p.stopLossRate : 0,
      format: p => (!p.isNoStopLoss && p.stopLossRate) ? fmtNum(p.stopLossRate, 5) : '—',
      color: p => {
        if (p.isNoStopLoss || !p.stopLossRate) return null;
        const protecting = p.isBuy ? p.stopLossRate > p.openRate : p.stopLossRate < p.openRate;
        return protecting ? 'profit' : null;
      },
      extraClass: () => 'mono' },
    { key: 'tp', label: 'TP', align: 'right',
      sortValue: p => (!p.isNoTakeProfit && p.takeProfitRate) ? p.takeProfitRate : 0,
      format: p => (!p.isNoTakeProfit && p.takeProfitRate) ? fmtNum(p.takeProfitRate, 5) : '—',
      extraClass: () => 'mono' },
    { key: 'pnl', label: 'P&L', align: 'right', tooltip: 'Unrealized profit / loss',
      sortValue: p => p.unrealizedPnL?.pnL ?? 0,
      format: p => fmtMoney(p.unrealizedPnL?.pnL, true),
      color: p => colorMoney(p.unrealizedPnL?.pnL),
      extraClass: () => 'mono' },
    { key: 'pnlPct', label: 'P&L %', align: 'right', tooltip: 'Unrealized return on amount invested',
      sortValue: p => p.amount ? (p.unrealizedPnL?.pnL ?? 0) / p.amount * 100 : 0,
      format: p => p.amount && p.unrealizedPnL?.pnL != null
        ? fmtPct(p.unrealizedPnL.pnL / p.amount * 100, 2, true)
        : '—',
      color: p => colorMoney(p.unrealizedPnL?.pnL),
      extraClass: () => 'mono' },
    { key: 'netPerTime', label: 'NET/T', align: 'right',
      tooltip: 'Unrealized P&L per time unit since open. Unit adapts: /min if < 1h, /h if < 1d, /d otherwise.',
      sortValue: p => {
        const pnl = p.unrealizedPnL?.pnL ?? 0;
        const hours = durationHours(p.openDateTime, new Date().toISOString());
        return hours > 0 ? pnl / hours : 0;
      },
      format: p => {
        const pnl = p.unrealizedPnL?.pnL;
        if (pnl == null) return '—';
        const tu = tradeTimeUnit(p.openDateTime, new Date().toISOString());
        if (!tu) return '—';
        return fmtMoney(pnl / tu.divisor, true) + '/' + tu.unit;
      },
      color: p => colorMoney(p.unrealizedPnL?.pnL),
      extraClass: () => 'mono' },
    { key: 'posScore', label: 'Score', align: 'right',
      tooltip: 'Risk/Reward/Time score = (P&L% / hours) / √leverage. Rewards fast, profitable, low-leverage positions.',
      sortValue: p => tradeScore({
        netProfit: p.unrealizedPnL?.pnL ?? 0,
        initialInvestment: p.amount,
        leverage: p.leverage,
        openDateTime: p.openDateTime,
        closeDateTime: new Date().toISOString(),
      }) ?? -Infinity,
      format: p => {
        const s = tradeScore({
          netProfit: p.unrealizedPnL?.pnL ?? 0,
          initialInvestment: p.amount,
          leverage: p.leverage,
          openDateTime: p.openDateTime,
          closeDateTime: new Date().toISOString(),
        });
        return s == null ? '—' : fmtNum(s, 2, true);
      },
      color: p => colorMoney(p.unrealizedPnL?.pnL),
      extraClass: () => 'mono' },
    { key: 'openDate', label: 'Opened',
      sortValue: p => p.openDateTime,
      format: p => fmtDate(p.openDateTime) },
    { key: 'openDuration', label: 'Duration', align: 'right', tooltip: 'Time elapsed since the position was opened.',
      sortValue: p => new Date(p.openDateTime).getTime(),
      format: p => fmtDuration(p.openDateTime, new Date().toISOString()),
      extraClass: () => 'mono' },
    { key: 'fees', label: 'Fees', align: 'right',
      sortValue: p => (p.totalFees ?? 0) + (p.totalExternalFees ?? 0),
      format: p => fmtMoney((p.totalFees ?? 0) + (p.totalExternalFees ?? 0)) },
  ];

  /** MT5 Open Positions. */
  readonly mt5PosColumns: DataTableColumn<MT5Position>[] = [
    { key: 'symbol', label: 'Symbol',
      sortValue: p => p.symbol,
      format: p => p.symbol,
      extraClass: () => 'mono' },
    { key: 'side', label: 'Side', align: 'center',
      sortValue: p => p.type === 'buy' ? 'BUY' : 'SELL',
      format: p => p.type === 'buy' ? 'BUY' : 'SELL',
      extraClass: p => p.type === 'buy' ? 'buy' : 'sell' },
    { key: 'volume', label: 'Volume', align: 'right',
      sortValue: p => p.volume, format: p => fmtNum(p.volume, 2) },
    { key: 'weight', label: 'Weight %', align: 'right', tooltip: 'Percentage of total invested (notional)',
      sortValue: p => {
        const invested = this.totalInvested();
        return invested ? ((p.volume * p.priceOpen) / invested) * 100 : 0;
      },
      format: p => {
        const invested = this.totalInvested();
        return invested ? fmtPct(((p.volume * p.priceOpen) / invested) * 100, 1) : '—';
      },
      extraClass: () => 'mono' },
    { key: 'priceOpen', label: 'Open', align: 'right',
      sortValue: p => p.priceOpen, format: p => fmtNum(p.priceOpen, 5),
      extraClass: () => 'mono' },
    { key: 'priceCurrent', label: 'Current', align: 'right',
      sortValue: p => p.priceCurrent, format: p => fmtNum(p.priceCurrent, 5),
      extraClass: () => 'mono' },
    { key: 'sl', label: 'SL', align: 'right', tooltip: 'Stop Loss',
      sortValue: p => p.sl,
      format: p => p.sl ? fmtNum(p.sl, 5) : '—',
      color: p => {
        if (!p.sl) return null;
        const protecting = p.type === 'buy' ? p.sl > p.priceOpen : p.sl < p.priceOpen;
        return protecting ? 'profit' : null;
      },
      extraClass: () => 'mono' },
    { key: 'tp', label: 'TP', align: 'right',
      sortValue: p => p.tp, format: p => p.tp ? fmtNum(p.tp, 5) : '—',
      extraClass: () => 'mono' },
    { key: 'profit', label: 'Profit', align: 'right',
      sortValue: p => p.profit,
      format: p => fmtMoney(p.profit, true),
      color: p => colorMoney(p.profit),
      extraClass: () => 'mono' },
    { key: 'swap', label: 'Swap', align: 'right',
      sortValue: p => p.swap, format: p => fmtMoney(p.swap) },
    { key: 'commission', label: 'Comm.', align: 'right',
      sortValue: p => p.commission, format: p => fmtMoney(p.commission) },
    { key: 'time', label: 'Opened',
      sortValue: p => p.time, format: p => fmtUnixDate(p.time) },
  ];

  /** eToro Closed Trades (History). Includes derived columns. */
  readonly etoroHistoryColumns: DataTableColumn<EtoroClosedTrade>[] = [
    { key: 'symbol', label: 'Instrument',
      sortValue: t => t.symbolFull || t.instrumentDisplayName,
      format: t => t.symbolFull || t.instrumentDisplayName,
      extraClass: () => 'mono' },
    { key: 'side', label: 'Side', align: 'center',
      sortValue: t => t.isBuy ? 'BUY' : 'SELL',
      format: t => t.isBuy ? 'BUY' : 'SELL',
      extraClass: t => t.isBuy ? 'buy' : 'sell' },
    { key: 'amount', label: 'Invested', align: 'right', tooltip: 'Amount invested (margin)',
      sortValue: t => t.amount, format: t => fmtMoney(t.amount) },
    { key: 'initialInvestment', label: 'Initial', align: 'right', tooltip: 'Initial investment',
      sortValue: t => t.initialInvestment, format: t => fmtMoney(t.initialInvestment) },
    { key: 'units', label: 'Units', align: 'right',
      sortValue: t => t.units, format: t => fmtNum(t.units, 6) },
    { key: 'leverage', label: 'Lev.', align: 'center',
      sortValue: t => t.leverage,
      format: t => t.leverage ? 'x' + t.leverage : '—' },
    { key: 'openRate', label: 'Open', align: 'right',
      sortValue: t => t.openRate, format: t => fmtNum(t.openRate, 5),
      extraClass: () => 'mono' },
    { key: 'closeRate', label: 'Close', align: 'right',
      sortValue: t => t.closeRate, format: t => fmtNum(t.closeRate, 5),
      extraClass: () => 'mono' },
    { key: 'priceChangePct', label: 'Price Δ%', align: 'right',
      tooltip: 'Direction-aware price change from open to close (before leverage/fees)',
      sortValue: t => t.openRate ? (t.closeRate / t.openRate - 1) * 100 * (t.isBuy ? 1 : -1) : 0,
      format: t => {
        if (!t.openRate) return '—';
        const pct = (t.closeRate / t.openRate - 1) * 100 * (t.isBuy ? 1 : -1);
        return fmtPct(pct, 2, true);
      },
      color: t => {
        if (!t.openRate) return null;
        const pct = (t.closeRate / t.openRate - 1) * 100 * (t.isBuy ? 1 : -1);
        return colorMoney(pct);
      },
      extraClass: () => 'mono' },
    { key: 'stopLossRate', label: 'SL', align: 'right',
      sortValue: t => t.stopLossRate ?? 0,
      format: t => t.stopLossRate ? fmtNum(t.stopLossRate, 5) : '—',
      extraClass: () => 'mono' },
    { key: 'takeProfitRate', label: 'TP', align: 'right',
      sortValue: t => t.takeProfitRate ?? 0,
      format: t => t.takeProfitRate ? fmtNum(t.takeProfitRate, 5) : '—',
      extraClass: () => 'mono' },
    { key: 'trailingStopLoss', label: 'TSL', align: 'center',
      sortValue: t => t.trailingStopLoss ? 1 : 0,
      format: t => t.trailingStopLoss ? 'On' : 'Off' },
    { key: 'netProfit', label: 'Net', align: 'right', tooltip: 'Net profit / loss (after fees)',
      sortValue: t => t.netProfit,
      format: t => fmtMoney(t.netProfit, true),
      color: t => colorMoney(t.netProfit),
      extraClass: () => 'mono' },
    { key: 'returnPct', label: 'Return %', align: 'right',
      tooltip: 'Net profit as % of initial investment',
      sortValue: t => t.initialInvestment ? t.netProfit / t.initialInvestment * 100 : 0,
      format: t => t.initialInvestment
        ? fmtPct(t.netProfit / t.initialInvestment * 100, 2, true)
        : '—',
      color: t => colorMoney(t.netProfit),
      extraClass: () => 'mono' },
    { key: 'priceChangePctPerHour', label: 'Price Δ%/T', align: 'right',
      tooltip: 'Direction-aware price change % per time unit. Unit adapts: /min if < 1h, /h if < 1d, /d otherwise. Sorted by /h for consistency.',
      sortValue: t => {
        if (!t.openRate) return 0;
        const pct = (t.closeRate / t.openRate - 1) * 100 * (t.isBuy ? 1 : -1);
        const hours = durationHours(t.openDateTime, t.closeDateTime);
        return hours > 0 ? pct / hours : 0;
      },
      format: t => {
        if (!t.openRate) return '—';
        const pct = (t.closeRate / t.openRate - 1) * 100 * (t.isBuy ? 1 : -1);
        const tu = tradeTimeUnit(t.openDateTime, t.closeDateTime);
        if (!tu) return '—';
        return fmtPct(pct / tu.divisor, 4, true) + '/' + tu.unit;
      },
      color: t => {
        if (!t.openRate) return null;
        const pct = (t.closeRate / t.openRate - 1) * 100 * (t.isBuy ? 1 : -1);
        return colorMoney(pct);
      },
      extraClass: () => 'mono' },
    { key: 'netPerHour', label: 'NET/T', align: 'right',
      tooltip: 'Net profit per time unit. Unit adapts: /min if < 1h, /h if < 1d, /d otherwise. Sorted by /h for consistency.',
      sortValue: t => {
        const hours = durationHours(t.openDateTime, t.closeDateTime);
        return hours > 0 ? t.netProfit / hours : 0;
      },
      format: t => {
        const tu = tradeTimeUnit(t.openDateTime, t.closeDateTime);
        if (!tu) return '—';
        return fmtMoney(t.netProfit / tu.divisor, true) + '/' + tu.unit;
      },
      color: t => colorMoney(t.netProfit),
      extraClass: () => 'mono' },
    { key: 'returnPctPerHour', label: 'Return %/T', align: 'right',
      tooltip: 'Return % per time unit. Unit adapts: /min if < 1h, /h if < 1d, /d otherwise. Sorted by /h for consistency.',
      sortValue: t => {
        if (!t.initialInvestment) return 0;
        const pct = t.netProfit / t.initialInvestment * 100;
        const hours = durationHours(t.openDateTime, t.closeDateTime);
        return hours > 0 ? pct / hours : 0;
      },
      format: t => {
        if (!t.initialInvestment) return '—';
        const pct = t.netProfit / t.initialInvestment * 100;
        const tu = tradeTimeUnit(t.openDateTime, t.closeDateTime);
        if (!tu) return '—';
        return fmtPct(pct / tu.divisor, 4, true) + '/' + tu.unit;
      },
      color: t => colorMoney(t.netProfit),
      extraClass: () => 'mono' },
    { key: 'score', label: 'Score', align: 'right',
      tooltip: 'Risk/Reward/Time score = (Return % / hours) / √leverage. Rewards fast, profitable, low-leverage trades.',
      sortValue: t => tradeScore(t) ?? -Infinity,
      format: t => {
        const s = tradeScore(t);
        return s == null ? '—' : fmtNum(s, 2, true);
      },
      color: t => colorMoney(tradeScore(t)),
      extraClass: () => 'mono' },
    { key: 'totalFees', label: 'Fees', align: 'right',
      sortValue: t => t.totalFees, format: t => fmtMoney(t.totalFees) },
    { key: 'openDateTime', label: 'Opened',
      sortValue: t => t.openDateTime, format: t => fmtDate(t.openDateTime) },
    { key: 'closeDateTime', label: 'Closed',
      sortValue: t => t.closeDateTime, format: t => fmtDate(t.closeDateTime) },
    { key: 'duration', label: 'Duration', align: 'right',
      tooltip: 'Time between open and close',
      sortValue: t => new Date(t.closeDateTime).getTime() - new Date(t.openDateTime).getTime(),
      format: t => fmtDuration(t.openDateTime, t.closeDateTime) },
    { key: 'orderId', label: 'Order', align: 'right',
      sortValue: t => t.orderId,
      format: t => t.orderId ? String(t.orderId) : '—',
      extraClass: () => 'mono' },
  ];

  /** MT5 Closed Deals (History). */
  readonly mt5HistoryColumns: DataTableColumn<MT5ClosedDeal>[] = [
    { key: 'symbol', label: 'Symbol',
      sortValue: d => d.symbol, format: d => d.symbol, extraClass: () => 'mono' },
    { key: 'type', label: 'Side', align: 'center',
      sortValue: d => d.type,
      format: d => d.type === 'buy' ? 'BUY' : d.type === 'sell' ? 'SELL' : d.type.toUpperCase(),
      extraClass: d => d.type === 'buy' ? 'buy' : d.type === 'sell' ? 'sell' : '' },
    { key: 'volume', label: 'Volume', align: 'right',
      sortValue: d => d.volume, format: d => fmtNum(d.volume, 2) },
    { key: 'price', label: 'Close', align: 'right',
      sortValue: d => d.price, format: d => fmtNum(d.price, 5),
      extraClass: () => 'mono' },
    { key: 'profit', label: 'Profit', align: 'right',
      sortValue: d => d.profit,
      format: d => fmtMoney(d.profit, true),
      color: d => colorMoney(d.profit),
      extraClass: () => 'mono' },
    { key: 'swap', label: 'Swap', align: 'right',
      sortValue: d => d.swap, format: d => fmtMoney(d.swap) },
    { key: 'commission', label: 'Comm.', align: 'right',
      sortValue: d => d.commission, format: d => fmtMoney(d.commission) },
    { key: 'net', label: 'Net', align: 'right',
      sortValue: d => d.net,
      format: d => fmtMoney(d.net, true),
      color: d => colorMoney(d.net),
      extraClass: () => 'mono' },
    { key: 'time', label: 'Closed',
      sortValue: d => d.time, format: d => fmtUnixDate(d.time) },
    { key: 'comment', label: 'Comment',
      sortValue: d => d.comment ?? '',
      format: d => d.comment || '—' },
  ];

  readonly initialPosSort = { key: 'pnl', dir: 'desc' as const };
  readonly initialMt5PosSort = { key: 'profit', dir: 'desc' as const };
  readonly initialHistorySort = { key: 'closeDateTime', dir: 'desc' as const };
  readonly initialMt5HistorySort = { key: 'time', dir: 'desc' as const };

  readonly etoroPosPresets: DataTablePreset[] = [{
    label: 'Xavi Default',
    keys: ['posScore', 'openDate', 'symbol', 'side', 'amount', 'leverage', 'sl', 'tp', 'pnl', 'pnlPct', 'netPerTime', 'fees', 'weight', 'openDuration'],
  }];

  readonly mt5PosPresets: DataTablePreset[] = [{
    label: 'Xavi Default',
    keys: ['symbol', 'side', 'volume', 'weight', 'priceOpen', 'priceCurrent', 'sl', 'tp', 'profit', 'time'],
  }];

  readonly etoroHistoryPresets: DataTablePreset[] = [{
    label: 'Xavi Default',
    keys: ['score', 'closeDateTime', 'symbol', 'side', 'amount', 'leverage', 'priceChangePct', 'netProfit', 'returnPct', 'netPerHour', 'totalFees', 'duration'],
  }];

  readonly mt5HistoryPresets: DataTablePreset[] = [{
    label: 'Xavi Default',
    keys: ['time', 'symbol', 'type', 'volume', 'price', 'profit', 'net', 'commission', 'comment'],
  }];

  /** trackBy helpers (keep references stable for the template). */
  readonly trackEtoroPos = (p: EtoroPosition) => p.positionID;
  readonly trackMt5Pos = (p: MT5Position) => p.ticket;
  readonly trackEtoroHistory = (t: EtoroClosedTrade) => t.id ?? `${t.orderId}-${t.closeDateTime}`;
  readonly trackMt5History = (d: MT5ClosedDeal) => `${d.ticket}-${d.time}`;

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) {
      this.router.navigate(['/accounts']);
      return;
    }
    this.accountId = id;
    this.loadData(id);
    this.startRefreshTimer();
    this.tickTimer = setInterval(() => this.updateLastUpdatedText(), 1_000);
    this.loadJournalNotes();
  }

  /** Bridge service signals into local component signals once the account is known. */
  private readonly streamEffect = effect(() => {
    // Open the stream lazily once we know this is an MT5 account.
    if (!this.isMT5() || !this.accountId) {
      if (this.streamAcquired) {
        this.stream.release(this.accountId);
        this.streamAcquired = false;
      }
      return;
    }
    if (!this.streamAcquired) {
      this.stream.acquire(this.accountId);
      this.streamAcquired = true;
    }
    // Mirror service signals locally so the template tracks them.
    this.liveTicks.set(this.stream.ticks(this.accountId)());
    this.streamStatus.set(this.stream.status(this.accountId)());

    // Reconcile subscriptions with currently open MT5 positions.
    const symbols = new Set<string>();
    for (const p of this.mt5Positions()) symbols.add(p.symbol);
    for (const o of this.mt5Orders()) symbols.add(o.symbol);
    this.stream.setSubscriptions(this.accountId, symbols);
  });

  ngOnDestroy(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    if (this.tickTimer) clearInterval(this.tickTimer);
    this.refreshSub?.unsubscribe();
    if (this.streamAcquired) {
      this.stream.release(this.accountId);
      this.streamAcquired = false;
    }
  }

  goBack(): void {
    this.router.navigate(['/accounts']);
  }

  openManualTrade(): void {
    const account = this.account();
    if (!account || this.isReadonly()) return;

    const preferredSymbol = this.isMT5()
      ? (this.mt5Positions()[0]?.symbol || this.mt5Orders()[0]?.symbol || 'XAUUSD')
      : (this.positions()[0]?.symbolFull || this.orders()[0]?.symbolFull || 'GOLD.24-7');

    const ref = this.dialog.open(ManualTradeDialogComponent, {
      data: {
        accountId: account.id,
        accountLabel: account.label || 'Untitled',
        platform: this.isMT5() ? 'mt5' : 'etoro',
        environment: this.pnlEnv(),
        readonly: this.isReadonly(),
        preferredSymbol,
      },
      width: '820px',
      maxWidth: 'calc(100vw - 32px)',
    });

    ref.afterClosed().subscribe((result: { placed?: boolean; message?: string } | undefined) => {
      if (result?.placed) {
        this.snackBar.open(result.message ?? 'Manual trade submitted', 'OK', { duration: 4000 });
        this.refreshData();
      }
    });
  }

  pnlClass(value: number | null): string {
    if (value == null || value === 0) return '';
    return value > 0 ? 'profit' : 'loss';
  }

  closePosition(ticket: number): void {
    if (this.closingTicket() !== null || this.closingAll()) return;
    this.closingTicket.set(ticket);
    this.api.closeAccountPosition(this.accountId, ticket).subscribe({
      next: (result) => {
        this.closingTicket.set(null);
        const message = result.status === 'pending'
          ? 'Close request sent. Awaiting confirmation'
          : 'Position closed successfully';
        this.snackBar.open(message, 'OK', { duration: 4000 });
        this.refreshData();
      },
      error: (err) => {
        this.closingTicket.set(null);
        this.snackBar.open(err?.error?.error ?? 'Close position failed', 'Dismiss', { duration: 5000 });
      },
    });
  }

  partialCloseEtoroPosition(pos: EtoroPosition): void {
    if (this.isMT5() || this.closingTicket() !== null || this.closingAll()) return;
    const raw = prompt(`Units to close (max ${pos.units}):`, String(pos.units / 2));
    if (raw == null) return;
    const unitsToDeduct = Number(raw);
    if (!Number.isFinite(unitsToDeduct) || unitsToDeduct <= 0 || unitsToDeduct > pos.units) {
      this.snackBar.open('Invalid partial close amount', 'Dismiss', { duration: 4000 });
      return;
    }

    this.closingTicket.set(pos.positionID);
    this.api.closeAccountPosition(this.accountId, pos.positionID, unitsToDeduct).subscribe({
      next: (result) => {
        this.closingTicket.set(null);
        const message = result.status === 'pending'
          ? `Close request sent for ${unitsToDeduct} units. Awaiting confirmation`
          : `Closed ${unitsToDeduct} units`;
        this.snackBar.open(message, 'OK', { duration: 4000 });
        this.refreshData();
      },
      error: (err) => {
        this.closingTicket.set(null);
        this.snackBar.open(err?.error?.error ?? 'Partial close failed', 'Dismiss', { duration: 5000 });
      },
    });
  }

  closeAllPositions(): void {
    if (this.closingAll() || this.closingTicket() !== null) return;
    this.closingAll.set(true);
    this.api.closeAllAccountPositions(this.accountId).subscribe({
      next: (result) => {
        this.closingAll.set(false);
        const failed = result.failed ?? 0;
        const pending = result.pending ?? 0;
        const closed = result.closed ?? 0;
        const firstError = result.failures?.[0]?.error;
        const message = failed > 0
          ? firstError
            ? `Close all finished with ${failed} failure(s)${pending > 0 ? `, ${pending} pending` : ''}: ${firstError}`
            : `Close all finished with ${failed} failure(s)${pending > 0 ? `, ${pending} pending` : ''}`
          : pending > 0
            ? closed > 0
              ? `Close requests sent: ${closed} closed, ${pending} pending confirmation`
              : `Close requests sent. ${pending} pending confirmation`
            : closed > 0
              ? `All positions closed (${closed})`
              : 'All positions closed';
        this.snackBar.open(message, 'OK', { duration: 5000 });
        this.refreshData();
      },
      error: (err) => {
        this.closingAll.set(false);
        this.snackBar.open(err?.error?.error ?? 'Close all failed', 'Dismiss', { duration: 5000 });
      },
    });
  }

  cancelOrder(orderId: number): void {
    if (this.cancelingOrderId() !== null) return;
    this.cancelingOrderId.set(orderId);
    this.api.cancelAccountOrder(this.accountId, orderId).subscribe({
      next: () => {
        this.cancelingOrderId.set(null);
        this.snackBar.open('Order cancelled successfully', 'OK', { duration: 3000 });
        this.refreshData();
      },
      error: (err) => {
        this.cancelingOrderId.set(null);
        this.snackBar.open(err?.error?.error ?? 'Cancel order failed', 'Dismiss', { duration: 5000 });
      },
    });
  }

  onRefreshIntervalChange(value: number): void {
    this.refreshInterval.set(value);
    localStorage.setItem('arpabox.refreshInterval', String(value));
    this.startRefreshTimer();
  }

  private startRefreshTimer(): void {
    if (this.refreshTimer) clearInterval(this.refreshTimer);
    const ms = this.refreshInterval();
    if (ms > 0) {
      this.refreshTimer = setInterval(() => this.refreshData(), ms);
    }
  }

  private updateLastUpdatedText(): void {
    const d = this.lastUpdated();
    if (!d) return;
    const sec = Math.floor((Date.now() - d.getTime()) / 1000);
    if (sec < 5) this.lastUpdatedText.set('just now');
    else if (sec < 60) this.lastUpdatedText.set(`${sec}s ago`);
    else this.lastUpdatedText.set(`${Math.floor(sec / 60)}m ago`);
  }

  private loadData(id: string): void {
    this.loading.set(true);
    this.error.set('');

    this.api.getAccounts().subscribe({
      next: (accounts) => {
        const acc = accounts.find(a => a.id === id);
        if (!acc) {
          this.error.set('Account not found');
          this.loading.set(false);
          return;
        }

        this.account.set(acc);
        const closedTradesRequest = acc.platform === 'etoro'
          ? this.api.getEtoroClosedTrades(id).pipe(catchError(() => of<EtoroClosedTradesResponse>({
              platform: 'etoro',
              trades: [],
              available: false,
              note: 'History could not be loaded right now.',
            })))
          : of<EtoroClosedTradesResponse>({ platform: 'etoro', trades: [], available: true });

        forkJoin({
          info: this.api.getAccountInfo(id),
          etoroClosedTrades: closedTradesRequest,
        }).subscribe({
          next: ({ info, etoroClosedTrades }) => {
            this.applyInfo(info);
            this.applyEtoroHistory(etoroClosedTrades);
            this.loading.set(false);
          },
          error: (err) => {
            this.error.set(err?.error?.error ?? 'Failed to load account data');
            this.loading.set(false);
          },
        });
      },
      error: (err) => {
        this.error.set(err?.error?.error ?? 'Failed to load account data');
        this.loading.set(false);
      },
    });
  }

  /** Silent refresh — updates data without showing the loading spinner. */
  private refreshData(): void {
    if (!this.accountId) return;
    this.refreshSub?.unsubscribe();
    const closedTradesRequest = this.isMT5()
      ? of<EtoroClosedTradesResponse>({ platform: 'etoro', trades: [], available: true })
      : this.api.getEtoroClosedTrades(this.accountId).pipe(
          catchError(() => of<EtoroClosedTradesResponse>({
            platform: 'etoro',
            trades: this.etoroClosedTrades(),
            available: this.etoroHistoryAvailable(),
            note: this.etoroHistoryNote(),
          })),
        );
    this.refreshSub = forkJoin({
      info: this.api.getAccountInfo(this.accountId),
      etoroClosedTrades: closedTradesRequest,
    }).subscribe({
      next: ({ info, etoroClosedTrades }) => {
        this.applyInfo(info);
        if (!this.isMT5()) this.applyEtoroHistory(etoroClosedTrades);
      },
      // Silently ignore refresh errors — stale data stays visible
    });
  }

  private applyInfo(info: AccountInfoResponse): void {
    this.pnlEnv.set(info.environment);
    this.isReadonly.set(info.readonly ?? false);

    if ('accountInfo' in info && info.platform === 'mt5') {
      // MT5 response
      this.mt5AccountInfo.set(info.accountInfo);
      this.mt5Positions.set(info.positions ?? []);
      this.mt5Orders.set(info.orders ?? []);
      this.mt5ClosedDeals.set((info as MT5InfoResponse).closedDeals ?? []);
      this.portfolio.set(null);
      this.etoroClosedTrades.set([]);
      this.etoroHistoryAvailable.set(true);
      this.etoroHistoryNote.set('');
    } else {
      // eToro response
      const etoro = info as { pnl: { clientPortfolio: EtoroClientPortfolio } };
      this.portfolio.set(etoro.pnl.clientPortfolio);
      this.mt5AccountInfo.set(null);
      this.mt5Positions.set([]);
      this.mt5Orders.set([]);
      this.mt5ClosedDeals.set([]);
    }

    this.lastUpdated.set(new Date());
    this.updateLastUpdatedText();
  }

  private applyEtoroHistory(response: EtoroClosedTradesResponse): void {
    this.etoroClosedTrades.set(response.trades ?? []);
    this.etoroHistoryAvailable.set(response.available ?? true);
    this.etoroHistoryNote.set(response.note ?? '');
  }
}

import {
  Component,
  ChangeDetectionStrategy,
  inject,
  signal,
  computed,
  OnInit,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatChipsModule } from '@angular/material/chips';
import { MatTooltipModule } from '@angular/material/tooltip';
import { forkJoin } from 'rxjs';

import { ApiService } from '../../../core/api.service';
import {
  BacktestSummary,
  DerivedTrade,
  InstrumentSummary,
  InstrumentMetrics,
  StatConfig,
} from '../../../shared/models/backtest.models';
import { buildStatCards } from '../../../shared/utils/backtest-charts.util';
import { deriveTrades } from '../../../shared/utils/trade-derive.util';

import { StatsOverviewComponent } from './sections/stats-overview.component';
import { EquityCurveComponent } from './sections/equity-curve.component';
import { PnlPerTradeComponent } from './sections/pnl-per-trade.component';
import { SymbolPnlComponent } from './sections/symbol-pnl.component';
import { WinLossDoughnutComponent } from './sections/win-loss-doughnut.component';
import { SymbolWinLossComponent } from './sections/symbol-win-loss.component';
import { RMultipleChartComponent } from './sections/r-multiple-chart.component';
import { GanttTimelineComponent } from './sections/gantt-timeline.component';
import { TradeTableComponent } from './sections/trade-table.component';
import { MaeMfeChartComponent } from './sections/mae-mfe-chart.component';
import { MaeMfeScatterComponent } from './sections/mae-mfe-scatter.component';
import { DurationChartComponent } from './sections/duration-chart.component';
import { InstrumentTableComponent } from './sections/instrument-table.component';
import { MonteCarloCardsComponent } from './sections/monte-carlo-cards.component';

@Component({
  selector: 'app-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MatChipsModule,
    MatTooltipModule,
    StatsOverviewComponent,
    EquityCurveComponent,
    PnlPerTradeComponent,
    SymbolPnlComponent,
    WinLossDoughnutComponent,
    SymbolWinLossComponent,
    RMultipleChartComponent,
    GanttTimelineComponent,
    TradeTableComponent,
    MaeMfeChartComponent,
    MaeMfeScatterComponent,
    DurationChartComponent,
    InstrumentTableComponent,
    MonteCarloCardsComponent,
  ],
  templateUrl: './report.component.html',
  styleUrl: './report.component.scss',
})
export class ReportComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private api = inject(ApiService);

  protected platform = signal('');
  protected runId = signal('');
  protected loading = signal(true);
  protected error = signal<string | null>(null);

  protected summary = signal<BacktestSummary | null>(null);
  protected allTrades = signal<DerivedTrade[]>([]);
  protected hasEstimatedTradeData = computed(() =>
    this.allTrades().some(t => t.pnl_source === 'estimated' || t.quantity_source === 'estimated'));
  protected instrumentSummaries = signal<Record<string, InstrumentSummary>>({});
  protected symbols = signal<string[]>([]);
  protected selectedSymbol = signal<string | null>(null);

  protected isSymbolView = computed(() => this.selectedSymbol() !== null);
  protected hasMultipleInstruments = computed(() => Object.keys(this.instrumentSummaries()).length > 1);

  protected symbolTradeCount(sym: string): number {
    const inst = this.instrumentSummaries()[sym];
    if (inst) return this.instrumentTradeCount(inst);
    return this.allTrades().filter(t => t.symbol === sym).length;
  }

  protected symbolPnlState(sym: string): 'positive' | 'negative' | 'neutral' {
    const pnl = this.symbolNetPnl(sym);
    return pnl > 0 ? 'positive' : pnl < 0 ? 'negative' : 'neutral';
  }

  protected symbolChipTooltip(sym: string): string {
    const trades = this.symbolTradeCount(sym);
    if (trades === 0) return '0 trades — open instrument report';
    return `${trades} trades — open instrument report`;
  }

  protected instrumentTradeCount(inst: InstrumentSummary): number {
    return this.metricNumber(inst.metrics, 'total_trades', 'totalTrades');
  }

  protected trades = computed(() => {
    const sym = this.selectedSymbol();
    const all = this.allTrades();
    return sym ? all.filter(t => t.symbol === sym) : all;
  });

  protected currentInstrument = computed(() => {
    const sym = this.selectedSymbol();
    if (!sym) return null;
    return this.instrumentSummaries()[sym] ?? null;
  });

  protected stats = computed<StatConfig[]>(() => {
    const instrument = this.currentInstrument();
    if (instrument) {
      return this.buildInstrumentStatCards(instrument);
    }
    const s = this.summary();
    return s ? buildStatCards(s) : [];
  });

  protected initialCapital = computed(() => {
    const instrument = this.currentInstrument();
    if (instrument) return instrument.initial_capital;
    return this.summary()?.total_initial_capital ?? 10000;
  });

  protected subtitle = computed(() => {
    const s = this.summary();
    if (!s) return '';
    const sym = this.selectedSymbol();
    const t = sym
      ? this.trades().length
      : (s.metrics?.total_trades ?? 0);
    const period = s.period ?? 'unknown';
    const candles = s.candles ?? 0;
    const suffix = sym ? ` (${sym})` : '';
    return `${this.runId()} | ${period} | ${candles} candles | ${t} trades${suffix}`;
  });

  ngOnInit(): void {
    const params = this.route.snapshot.params;
    this.platform.set(params['platform']);
    this.runId.set(params['runId']);

    const qp = this.route.snapshot.queryParamMap.get('symbol');
    if (qp) this.selectedSymbol.set(qp);

    this.loadData();
  }

  protected selectSymbol(sym: string | null): void {
    this.selectedSymbol.set(sym);
    this.router.navigate([], {
      queryParams: sym ? { symbol: sym } : {},
      queryParamsHandling: sym ? 'merge' : '',
      replaceUrl: true,
    });
  }

  private loadData(): void {
    this.loading.set(true);
    this.error.set(null);

    forkJoin({
      summary: this.api.getBacktestSummary(this.platform(), this.runId()),
      trades: this.api.getBacktestTrades(this.platform(), this.runId()),
      symbols: this.api.getBacktestSymbols(this.platform(), this.runId()),
      instruments: this.api.getInstrumentSummaries(this.platform(), this.runId()),
      candles: this.api.getAllCandles(this.platform(), this.runId()),
    }).subscribe({
      next: ({ summary, trades, symbols, instruments, candles }) => {
        this.summary.set(summary);
        this.symbols.set(symbols);
        this.instrumentSummaries.set(instruments);
        const capital = summary.initial_capital_per_instrument ?? summary.total_initial_capital ?? 10000;
        this.allTrades.set(deriveTrades(trades, capital, candles));
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err.message || 'Failed to load report data');
        this.loading.set(false);
      },
    });
  }

  private buildInstrumentStatCards(inst: InstrumentSummary): StatConfig[] {
    const m = inst.metrics;
    const mc = inst.monte_carlo;
    const ts = inst.trade_stats ?? { sl_moved_to_be: 0, sl_trailed: 0 };
    const totalTrades = this.metricNumber(m, 'total_trades', 'totalTrades');
    const winRate = this.metricNumber(m, 'win_rate', 'winRate');
    const netPnl = this.metricNumber(m, 'net_pnl', 'netPnl');
    const profitFactor = this.metricNumber(m, 'profit_factor', 'profitFactor');
    const expectancy = this.metricNumber(m, 'expectancy', 'expectancy');
    const sharpeRatio = this.metricNumber(m, 'sharpe_ratio', 'sharpeRatio');
    const maxDrawdownPct = this.metricNumber(m, 'max_drawdown_pct', 'maxDrawdownPct');
    const kellyFraction = this.metricNumber(m, 'kelly_fraction', 'kellyFraction');
    const riskOfRuin = this.metricNumber(m, 'risk_of_ruin', 'riskOfRuin');
    const pf = Number.isFinite(profitFactor) ? profitFactor.toFixed(2) : '∞';
    const fmt = (v: number) => v >= 0 ? `+${v.toFixed(2)}` : v.toFixed(2);
    const cls = (v: number): 'positive' | 'negative' | 'neutral' =>
      v > 0 ? 'positive' : v < 0 ? 'negative' : 'neutral';

    return [
      { value: `${totalTrades}`, label: 'Total Trades', tooltip: 'Number of completed trades', colorClass: 'neutral' },
      { value: `${(winRate * 100).toFixed(1)}%`, label: 'Win Rate', tooltip: 'Percentage of profitable trades', colorClass: cls(winRate - 0.5) },
      { value: fmt(netPnl), label: 'Net P&L', tooltip: 'Total profit or loss', colorClass: cls(netPnl) },
      { value: pf, label: 'Profit Factor', tooltip: 'Gross profit / Gross loss', colorClass: 'neutral' },
      { value: fmt(expectancy), label: 'Expectancy', tooltip: 'Average expected P&L per trade', colorClass: cls(expectancy) },
      { value: sharpeRatio.toFixed(2), label: 'Sharpe', tooltip: 'Risk-adjusted return', colorClass: 'neutral' },
      { value: `${maxDrawdownPct.toFixed(2)}%`, label: 'Max DD %', tooltip: 'Maximum peak-to-trough decline', colorClass: 'negative' },
      { value: kellyFraction.toFixed(3), label: 'Kelly', tooltip: 'Kelly Criterion: optimal fraction to risk', colorClass: 'neutral' },
      { value: riskOfRuin.toFixed(2), label: 'Risk of Ruin', tooltip: 'Probability of account ruin', colorClass: riskOfRuin > 0.5 ? 'negative' : 'neutral' },
      { value: `${ts.sl_moved_to_be}`, label: 'SL → BE', tooltip: 'SL moved to breakeven count', colorClass: 'neutral' },
      { value: `${ts.sl_trailed}`, label: 'SL Trailed', tooltip: 'SL trailed forward count', colorClass: 'neutral' },
    ];
  }

  private symbolNetPnl(sym: string): number {
    const inst = this.instrumentSummaries()[sym];
    if (inst) return this.metricNumber(inst.metrics, 'net_pnl', 'netPnl');
    return this.allTrades()
      .filter(t => t.symbol === sym)
      .reduce((sum, trade) => sum + trade.pnl, 0);
  }

  private metricNumber(metrics: InstrumentMetrics, snakeKey: keyof InstrumentMetrics, camelKey: string): number {
    const rawMetrics = metrics as unknown as Record<string, unknown>;
    const value = rawMetrics[snakeKey] ?? rawMetrics[camelKey] ?? 0;
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }
}

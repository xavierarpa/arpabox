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
import { NgClass } from '@angular/common';
import { forkJoin } from 'rxjs';

import { ApiService } from '../../../core/api.service';
import {
  BacktestSummary,
  DerivedTrade,
  InstrumentSummary,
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
    NgClass,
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
  protected instrumentSummaries = signal<Record<string, InstrumentSummary>>({});
  protected symbols = signal<string[]>([]);
  protected selectedSymbol = signal<string | null>(null);

  protected isSymbolView = computed(() => this.selectedSymbol() !== null);
  protected hasMultipleInstruments = computed(() => Object.keys(this.instrumentSummaries()).length > 1);

  protected symbolHasTrades(sym: string): boolean {
    return (this.instrumentSummaries()[sym]?.metrics?.total_trades ?? 0) > 0;
  }

  protected symbolPnlClass(sym: string): string {
    const pnl = this.instrumentSummaries()[sym]?.metrics?.net_pnl ?? 0;
    return pnl > 0 ? 'chip-positive' : pnl < 0 ? 'chip-negative' : '';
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
    const pf = Number.isFinite(m.profit_factor) ? m.profit_factor.toFixed(2) : '∞';
    const fmt = (v: number) => v >= 0 ? `+${v.toFixed(2)}` : v.toFixed(2);
    const cls = (v: number): 'positive' | 'negative' | 'neutral' =>
      v > 0 ? 'positive' : v < 0 ? 'negative' : 'neutral';

    return [
      { value: `${m.total_trades}`, label: 'Total Trades', tooltip: 'Number of completed trades', colorClass: 'neutral' },
      { value: `${(m.win_rate * 100).toFixed(1)}%`, label: 'Win Rate', tooltip: 'Percentage of profitable trades', colorClass: cls(m.win_rate - 0.5) },
      { value: fmt(m.net_pnl), label: 'Net P&L', tooltip: 'Total profit or loss', colorClass: cls(m.net_pnl) },
      { value: pf, label: 'Profit Factor', tooltip: 'Gross profit / Gross loss', colorClass: 'neutral' },
      { value: fmt(m.expectancy), label: 'Expectancy', tooltip: 'Average expected P&L per trade', colorClass: cls(m.expectancy) },
      { value: m.sharpe_ratio.toFixed(2), label: 'Sharpe', tooltip: 'Risk-adjusted return', colorClass: 'neutral' },
      { value: `${m.max_drawdown_pct.toFixed(2)}%`, label: 'Max DD %', tooltip: 'Maximum peak-to-trough decline', colorClass: 'negative' },
      { value: m.kelly_fraction.toFixed(3), label: 'Kelly', tooltip: 'Kelly Criterion: optimal fraction to risk', colorClass: 'neutral' },
      { value: m.risk_of_ruin.toFixed(2), label: 'Risk of Ruin', tooltip: 'Probability of account ruin', colorClass: m.risk_of_ruin > 0.5 ? 'negative' : 'neutral' },
      { value: `${ts.sl_moved_to_be}`, label: 'SL → BE', tooltip: 'SL moved to breakeven count', colorClass: 'neutral' },
      { value: `${ts.sl_trailed}`, label: 'SL Trailed', tooltip: 'SL trailed forward count', colorClass: 'neutral' },
    ];
  }
}

import {
  Component,
  ChangeDetectionStrategy,
  inject,
  signal,
  computed,
  OnInit,
} from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { forkJoin } from 'rxjs';

import { ApiService } from '../../../core/api.service';
import { BacktestSummary, BacktestTrade } from '../../../shared/models/backtest.models';
import { buildStatCards } from '../../../shared/utils/backtest-charts.util';

import { StatsOverviewComponent } from './sections/stats-overview.component';
import { EquityCurveComponent } from './sections/equity-curve.component';
import { PnlPerTradeComponent } from './sections/pnl-per-trade.component';
import { SymbolPnlComponent } from './sections/symbol-pnl.component';
import { WinLossDoughnutComponent } from './sections/win-loss-doughnut.component';
import { SymbolWinLossComponent } from './sections/symbol-win-loss.component';
import { DurationChartComponent } from './sections/duration-chart.component';
import { RMultipleChartComponent } from './sections/r-multiple-chart.component';
import { MaeMfeChartComponent } from './sections/mae-mfe-chart.component';
import { MaeMfeScatterComponent } from './sections/mae-mfe-scatter.component';
import { GanttTimelineComponent } from './sections/gantt-timeline.component';
import { TradeTableComponent } from './sections/trade-table.component';

@Component({
  selector: 'app-report',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    StatsOverviewComponent,
    EquityCurveComponent,
    PnlPerTradeComponent,
    SymbolPnlComponent,
    WinLossDoughnutComponent,
    SymbolWinLossComponent,
    DurationChartComponent,
    RMultipleChartComponent,
    MaeMfeChartComponent,
    MaeMfeScatterComponent,
    GanttTimelineComponent,
    TradeTableComponent,
  ],
  templateUrl: './report.component.html',
  styleUrl: './report.component.scss',
})
export class ReportComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private api = inject(ApiService);

  protected platform = signal('');
  protected runId = signal('');
  protected loading = signal(true);
  protected error = signal<string | null>(null);

  protected summary = signal<BacktestSummary | null>(null);
  protected trades = signal<BacktestTrade[]>([]);

  protected stats = computed(() => {
    const s = this.summary();
    return s ? buildStatCards(s) : [];
  });

  protected subtitle = computed(() => {
    const s = this.summary();
    if (!s) return '';
    return `${this.runId()} | ${s.period} | ${s.candles} candles | ${s.metrics.total_trades} trades`;
  });

  ngOnInit(): void {
    const params = this.route.snapshot.params;
    this.platform.set(params['platform']);
    this.runId.set(params['runId']);
    this.loadData();
  }

  private loadData(): void {
    this.loading.set(true);
    this.error.set(null);

    forkJoin({
      summary: this.api.getBacktestSummary(this.platform(), this.runId()),
      trades: this.api.getBacktestTrades(this.platform(), this.runId()),
    }).subscribe({
      next: ({ summary, trades }) => {
        this.summary.set(summary);
        this.trades.set(trades);
        this.loading.set(false);
      },
      error: (err) => {
        this.error.set(err.message || 'Failed to load report data');
        this.loading.set(false);
      },
    });
  }
}

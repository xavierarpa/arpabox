import { Component, ChangeDetectionStrategy, inject, signal, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';

import { ApiService } from '../../core/api.service';
import { DashboardSummary } from './models/dashboard.models';
import { KpiCardsComponent } from './components/kpi-cards.component';
import { PnlSparklineComponent } from './components/pnl-sparkline.component';
import { RecentRunsComponent } from './components/recent-runs.component';
import { PlatformOverviewComponent } from './components/platform-overview.component';

@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink,
    MatCardModule,
    MatIconModule,
    MatButtonModule,
    MatProgressBarModule,
    KpiCardsComponent,
    PnlSparklineComponent,
    RecentRunsComponent,
    PlatformOverviewComponent,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  private api = inject(ApiService);

  protected loading = signal(true);
  protected error = signal<string | null>(null);
  protected data = signal<DashboardSummary | null>(null);
  protected backendOk = signal(false);

  ngOnInit(): void {
    this.api.health().subscribe({
      next: () => this.backendOk.set(true),
      error: () => this.backendOk.set(false),
    });

    this.api.getDashboardSummary().subscribe({
      next: d => {
        this.data.set(d);
        this.loading.set(false);
      },
      error: err => {
        this.error.set(err.message || 'Failed to load dashboard');
        this.loading.set(false);
      },
    });
  }
}

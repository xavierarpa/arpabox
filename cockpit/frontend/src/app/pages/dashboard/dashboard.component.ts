import { Component, ChangeDetectionStrategy, DestroyRef, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { MatIconModule } from '@angular/material/icon';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { OperationsDashboard } from './models/dashboard.models';

@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterLink, MatIconModule, MatButtonModule, MatProgressBarModule],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
  protected readonly operations = httpResource<OperationsDashboard>(() => '/api/dashboard/operations');

  constructor() {
    const timer = setInterval(() => {
      if (!this.operations.isLoading()) this.operations.reload();
    }, 15_000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
}

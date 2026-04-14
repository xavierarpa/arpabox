import {
  Component,
  ChangeDetectionStrategy,
  input,
  ElementRef,
  viewChild,
  afterNextRender,
  OnDestroy,
} from '@angular/core';
import { MatCardModule } from '@angular/material/card';
import { Chart, ChartConfiguration } from 'chart.js/auto';
import { DashboardRunEntry } from '../models/dashboard.models';

@Component({
  selector: 'app-pnl-sparkline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatCardModule],
  template: `
    <mat-card>
      <mat-card-header>
        <mat-card-title>P&L Across Runs</mat-card-title>
      </mat-card-header>
      <mat-card-content>
        <div class="chart-wrapper">
          <canvas #canvas></canvas>
        </div>
      </mat-card-content>
    </mat-card>
  `,
  styles: `
    .chart-wrapper {
      position: relative;
      height: 220px;
    }
  `,
})
export class PnlSparklineComponent implements OnDestroy {
  runs = input.required<DashboardRunEntry[]>();

  private canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart: Chart | null = null;

  constructor() {
    afterNextRender(() => this.buildChart());
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
  }

  private buildChart(): void {
    const runs = [...this.runs()].reverse(); // oldest first
    if (runs.length === 0) return;

    const labels = runs.map(r => r.id.slice(0, 10)); // date portion
    const data = runs.map(r => r.net_pnl);
    const cumulative: number[] = [];
    data.reduce((acc, v, i) => {
      cumulative[i] = acc + v;
      return cumulative[i];
    }, 0);

    const ctx = this.canvasRef().nativeElement;
    const gradient = ctx.getContext('2d')!.createLinearGradient(0, 0, 0, 220);
    const lastVal = cumulative[cumulative.length - 1] ?? 0;
    const color = lastVal >= 0 ? '#22c55e' : '#ef4444';
    gradient.addColorStop(0, color + '40');
    gradient.addColorStop(1, color + '00');

    const config: ChartConfiguration = {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: 'Cumulative P&L',
            data: cumulative,
            borderColor: color,
            backgroundColor: gradient,
            fill: true,
            tension: 0.3,
            pointRadius: 3,
            pointHoverRadius: 5,
            borderWidth: 2,
          },
          {
            label: 'Run P&L',
            data,
            borderColor: '#6366f1',
            backgroundColor: '#6366f140',
            type: 'bar',
            borderWidth: 1,
            borderRadius: 4,
            barPercentage: 0.5,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: 'index' },
        plugins: {
          legend: {
            labels: { color: '#aaa', font: { size: 11 } },
          },
          tooltip: {
            backgroundColor: '#1a1a1a',
            titleColor: '#fff',
            bodyColor: '#ccc',
            borderColor: '#333',
            borderWidth: 1,
            callbacks: {
              label: ctx => `${ctx.dataset.label}: ${(ctx.raw as number).toFixed(2)}`,
            },
          },
        },
        scales: {
          x: {
            ticks: { color: '#888', font: { size: 10 }, maxRotation: 45 },
            grid: { color: '#ffffff08' },
          },
          y: {
            ticks: { color: '#888', font: { size: 11 } },
            grid: { color: '#ffffff10' },
          },
        },
      },
    };

    this.chart = new Chart(ctx, config);
  }
}

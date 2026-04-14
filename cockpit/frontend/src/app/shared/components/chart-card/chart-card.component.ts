import {
  Component,
  ChangeDetectionStrategy,
  input,
  ElementRef,
  viewChild,
  afterNextRender,
  OnDestroy,
} from '@angular/core';
import { Chart, ChartConfiguration, registerables } from 'chart.js';
import 'chartjs-adapter-date-fns';

Chart.register(...registerables);

@Component({
  selector: 'app-chart-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card" [class.wide]="wide()">
      <h2>{{ title() }}</h2>
      <div class="chart-wrap" [style.max-height.px]="maxHeight()">
        <canvas #canvas></canvas>
      </div>
    </div>
  `,
  styles: `
    .card {
      background: var(--ab-surface);
      border-radius: var(--ab-radius);
      padding: 20px;
      border: 1px solid var(--ab-border);
    }
    h2 {
      font-size: 1rem;
      color: var(--ab-text);
      margin-bottom: 12px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .chart-wrap {
      position: relative;
    }
    .chart-wrap canvas {
      max-height: 320px;
    }
  `,
})
export class ChartCardComponent implements OnDestroy {
  title = input.required<string>();
  config = input.required<ChartConfiguration>();
  wide = input(false);
  maxHeight = input(320);

  protected canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart: Chart | null = null;

  constructor() {
    afterNextRender(() => {
      this.renderChart();
    });
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
  }

  private renderChart(): void {
    const canvas = this.canvasRef().nativeElement;
    this.chart?.destroy();
    this.chart = new Chart(canvas, this.config());
  }

  /** Rebuild chart when data changes (call from parent via viewChild) */
  refresh(newConfig: ChartConfiguration): void {
    this.chart?.destroy();
    const canvas = this.canvasRef().nativeElement;
    this.chart = new Chart(canvas, newConfig);
  }
}

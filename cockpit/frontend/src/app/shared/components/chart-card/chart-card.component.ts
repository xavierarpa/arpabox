import {
  Component,
  ChangeDetectionStrategy,
  input,
  ElementRef,
  viewChild,
  afterRenderEffect,
  OnDestroy,
} from '@angular/core';
import { Chart, ChartConfiguration, registerables } from 'chart.js';
import 'chartjs-adapter-date-fns';
import { InfoPopoverComponent } from '../info-popover/info-popover.component';

Chart.register(...registerables);

@Component({
  selector: 'app-chart-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [InfoPopoverComponent],
  host: {
    '[attr.title]': 'null',
  },
  template: `
    <div class="card" [class.wide]="wide()">
      <div class="card-header">
        <div class="title-row">
          <h2>{{ chartTitle() }}</h2>
          @if (info(); as tooltip) {
            <app-info-popover [text]="tooltip" label="Chart information" />
          }
        </div>
      </div>
      <div class="chart-wrap" [style.max-height.px]="maxHeight()" [style.--chart-max-h]="maxHeight() + 'px'">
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
    .card-header {
      margin-bottom: 12px;
    }
    .title-row {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    h2 {
      font-size: 1rem;
      color: var(--ab-text);
      margin: 0;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      min-width: 0;
    }
    .chart-wrap {
      position: relative;
      height: var(--chart-max-h, 320px);
      width: 100%;
    }
    .chart-wrap canvas {
      width: 100% !important;
      height: 100% !important;
      max-height: none !important;
    }
  `,
})
export class ChartCardComponent implements OnDestroy {
  chartTitle = input.required<string>();
  config = input.required<ChartConfiguration>();
  info = input<string | null>(null);
  wide = input(false);
  maxHeight = input(320);

  protected canvasRef = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
  private chart: Chart | null = null;

  constructor() {
    afterRenderEffect(() => {
      const cfg = this.config();
      const canvas = this.canvasRef().nativeElement;
      this.chart?.destroy();
      this.chart = new Chart(canvas, cfg);
    });
  }

  ngOnDestroy(): void {
    this.chart?.destroy();
  }
}

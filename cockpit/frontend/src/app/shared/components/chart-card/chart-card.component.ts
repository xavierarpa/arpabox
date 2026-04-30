import {
  Component,
  ChangeDetectionStrategy,
  input,
  ElementRef,
  viewChild,
  afterRenderEffect,
  OnDestroy,
} from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { Chart, ChartConfiguration, registerables } from 'chart.js';
import 'chartjs-adapter-date-fns';

Chart.register(...registerables);

@Component({
  selector: 'app-chart-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule, MatTooltipModule],
  template: `
    <div class="card" [class.wide]="wide()">
      <div class="card-header">
        <div class="title-row">
          <h2>{{ title() }}</h2>
          @if (info(); as tooltip) {
            <span class="info-trigger" tabindex="0" [matTooltip]="tooltip" aria-label="Chart information">
              <mat-icon>info</mat-icon>
            </span>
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
    .info-trigger {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      color: var(--ab-text-muted);
      cursor: help;
      border-radius: 50%;
      flex-shrink: 0;

      &:hover {
        color: var(--ab-text);
        background: rgba(255, 255, 255, 0.05);
      }

      &:focus-visible {
        outline: 2px solid color-mix(in srgb, var(--ab-accent) 60%, white 40%);
        outline-offset: 2px;
      }

      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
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
  title = input.required<string>();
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

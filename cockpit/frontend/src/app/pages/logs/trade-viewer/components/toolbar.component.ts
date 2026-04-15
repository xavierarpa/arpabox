import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
} from '@angular/core';
import { DrawingToolType, DRAWING_TOOL_ICONS } from '../models/trade-viewer.models';

@Component({
  selector: 'app-tv-toolbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="toolbar">
      <div class="tool-group">
        @for (tool of tools; track tool.type) {
          <button
            class="tool-btn"
            [class.active]="activeTool() === tool.type"
            [title]="tool.label"
            (click)="toolSelect.emit(tool.type)"
          >
            <span class="material-icons tool-icon">{{ tool.icon }}</span>
          </button>
        }
      </div>
      <div class="divider"></div>
      <div class="tool-group">
        <button class="tool-btn" title="Undo (Ctrl+Z)" (click)="undoClick.emit()"><span class="material-icons">undo</span></button>
        <button class="tool-btn" title="Redo (Ctrl+Shift+Z)" (click)="redoClick.emit()"><span class="material-icons">redo</span></button>
      </div>
      <div class="divider"></div>
      <div class="tool-group">
        <button
          class="tool-btn"
          [class.active]="magnetOn()"
          title="Magnet snap (hold Ctrl)"
          (click)="magnetToggle.emit()"
        >
          <span class="material-icons">grid_on</span>
        </button>
        <button class="tool-btn" title="Reset scale" (click)="resetScaleClick.emit()"><span class="material-icons">fit_screen</span></button>
        <button
          class="tool-btn"
          [class.active]="chartLocked()"
          title="Lock chart (disable scroll/zoom)"
          (click)="lockToggle.emit()"
        >
          <span class="material-icons">{{ chartLocked() ? 'lock' : 'lock_open' }}</span>
        </button>
        <button class="tool-btn" title="Screenshot" (click)="screenshotClick.emit()"><span class="material-icons">photo_camera</span></button>
        <button class="tool-btn" title="Clear all drawings" (click)="clearClick.emit()"><span class="material-icons">delete</span></button>
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .toolbar {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 4px 8px;
      background: var(--ab-surface);
      border-bottom: 1px solid var(--ab-border);
    }
    .tool-group {
      display: flex;
      gap: 2px;
    }
    .divider {
      width: 1px;
      height: 24px;
      background: var(--ab-border);
      margin: 0 4px;
    }
    .tool-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border: 1px solid transparent;
      border-radius: var(--ab-radius-sm);
      background: transparent;
      color: var(--ab-text-secondary);
      cursor: pointer;
      font-size: 14px;
      transition: all 0.15s;
      &:hover {
        background: var(--ab-surface-hover);
        color: var(--ab-text);
      }
      &.active {
        background: var(--ab-accent);
        color: #fff;
        border-color: var(--ab-accent);
      }
    }
    .tool-icon { font-size: 18px; }
    .material-icons { font-size: 18px; }
  `],
})
export class TvToolbarComponent {
  activeTool = input<DrawingToolType | null>(null);
  magnetOn = input(false);
  chartLocked = input(false);

  toolSelect = output<DrawingToolType>();
  undoClick = output<void>();
  redoClick = output<void>();
  magnetToggle = output<void>();
  screenshotClick = output<void>();
  clearClick = output<void>();
  resetScaleClick = output<void>();
  lockToggle = output<void>();

  readonly tools = [
    { type: 'hline' as DrawingToolType, icon: DRAWING_TOOL_ICONS.hline, label: 'Horizontal Line' },
    { type: 'box' as DrawingToolType, icon: DRAWING_TOOL_ICONS.box, label: 'Box' },
    { type: 'trendline' as DrawingToolType, icon: DRAWING_TOOL_ICONS.trendline, label: 'Trendline' },
    { type: 'metric' as DrawingToolType, icon: DRAWING_TOOL_ICONS.metric, label: 'Metric' },
    { type: 'long_op' as DrawingToolType, icon: DRAWING_TOOL_ICONS.long_op, label: 'Long Operation' },
    { type: 'short_op' as DrawingToolType, icon: DRAWING_TOOL_ICONS.short_op, label: 'Short Operation' },
  ];
}

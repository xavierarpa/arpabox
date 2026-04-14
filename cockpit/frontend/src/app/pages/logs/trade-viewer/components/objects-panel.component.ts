import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
} from '@angular/core';
import { DrawingObject, DRAWING_TOOL_ICONS } from '../models/trade-viewer.models';

@Component({
  selector: 'app-tv-objects-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="panel">
      <div class="panel-header">
        <span>Objects</span>
        <div class="header-actions">
          <button
            class="obj-action"
            title="Export chart + objects as JSON"
            (click)="exportClick.emit()"
          >
            <span class="material-icons">file_download</span>
          </button>
          <span class="badge">{{ drawings().length }}</span>
        </div>
      </div>
      <div class="panel-body">
        @for (d of drawings(); track d.id) {
          <div
            class="obj-row"
            [class.selected]="d.id === selectedId()"
            (click)="selectClick.emit(d.id)"
          >
            <span class="material-icons obj-icon">{{ iconFor(d.type) }}</span>
            <span class="obj-name">{{ d.name }}</span>
            <button
              class="obj-action"
              [class.hidden-icon]="!d.visible"
              title="Toggle visibility"
              (click)="toggleClick.emit(d.id); $event.stopPropagation()"
            >
              <span class="material-icons">{{ d.visible ? 'visibility' : 'visibility_off' }}</span>
            </button>
            <button
              class="obj-action delete"
              title="Delete"
              (click)="deleteClick.emit(d.id); $event.stopPropagation()"
            >
              <span class="material-icons">close</span>
            </button>
          </div>
        } @empty {
          <div class="empty">No drawings</div>
        }
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .panel {
      width: 200px;
      background: var(--ab-surface);
      border-left: 1px solid var(--ab-border);
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    .panel-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 12px;
      font-size: 12px;
      font-weight: 600;
      color: var(--ab-text-secondary);
      border-bottom: 1px solid var(--ab-border);
    }
    .header-actions {
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .badge {
      background: var(--ab-surface-hover);
      border-radius: 10px;
      padding: 1px 8px;
      font-size: 10px;
    }
    .panel-body {
      flex: 1;
      overflow-y: auto;
    }
    .obj-row {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 6px 10px;
      cursor: pointer;
      font-size: 12px;
      color: var(--ab-text-secondary);
      transition: background 0.1s;
      &:hover { background: var(--ab-surface-hover); }
      &.selected {
        background: var(--ab-surface-hover);
        color: var(--ab-text);
        border-left: 2px solid var(--ab-accent);
      }
    }
    .obj-icon { font-size: 16px; width: 20px; text-align: center; }
    .material-icons { font-size: 14px; }
    .obj-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .obj-action {
      background: none;
      border: none;
      cursor: pointer;
      font-size: 11px;
      color: var(--ab-text-muted);
      padding: 2px 4px;
      border-radius: 3px;
      &:hover { background: var(--ab-surface-alt); }
      &.delete:hover { color: var(--ab-loss); }
      &.hidden-icon { opacity: 0.4; }
    }
    .empty {
      padding: 20px;
      text-align: center;
      color: var(--ab-text-muted);
      font-size: 12px;
    }
  `],
})
export class TvObjectsPanelComponent {
  drawings = input<DrawingObject[]>([]);
  selectedId = input<string | null>(null);

  selectClick = output<string>();
  toggleClick = output<string>();
  deleteClick = output<string>();
  exportClick = output<void>();

  iconFor(type: string): string {
    return (DRAWING_TOOL_ICONS as Record<string, string>)[type] ?? '?';
  }
}

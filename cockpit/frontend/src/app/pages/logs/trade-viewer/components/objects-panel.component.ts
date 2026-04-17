import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
  signal,
  computed,
} from '@angular/core';
import { DrawingObject, DRAWING_TOOL_ICONS } from '../models/trade-viewer.models';

@Component({
  selector: 'app-tv-objects-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (collapsed()) {
      <!-- Collapsed: vertical icon sidebar -->
      <div class="sidebar">
        <button class="sb-btn" title="Expand objects panel" (click)="collapsed.set(false)">
          <span class="material-icons">menu</span>
        </button>
        <div class="sb-divider"></div>
        <button class="sb-btn clear-btn" title="Clear all drawings" (click)="clearClick.emit()">
          <span class="material-icons">delete</span>
        </button>
        <button class="sb-btn" [title]="allVisible() ? 'Hide all objects' : 'Show all objects'" (click)="toggleAllClick.emit(!allVisible())">
          <span class="material-icons">{{ allVisible() ? 'visibility' : 'visibility_off' }}</span>
        </button>
        <button class="sb-btn" title="Export chart + objects as JSON" (click)="exportClick.emit()">
          <span class="material-icons">file_download</span>
        </button>
      </div>
    } @else {
      <!-- Expanded: full panel -->
      <div class="panel">
        <div class="panel-header">
          <span class="panel-title">Objects</span>
          <span class="badge">{{ drawings().length }}</span>
          <span class="spacer"></span>
          <button class="obj-action clear-btn" title="Clear all drawings" (click)="clearClick.emit()">
            <span class="material-icons">delete</span>
          </button>
          <button class="obj-action" [title]="allVisible() ? 'Hide all objects' : 'Show all objects'" (click)="toggleAllClick.emit(!allVisible())">
            <span class="material-icons">{{ allVisible() ? 'visibility' : 'visibility_off' }}</span>
          </button>
          <button class="obj-action" title="Export" (click)="exportClick.emit()">
            <span class="material-icons">file_download</span>
          </button>
          <button class="obj-action" title="Collapse panel" (click)="collapsed.set(true)">
            <span class="material-icons">chevron_right</span>
          </button>
        </div>
        <div class="panel-body">
          @for (d of drawings(); track d.id) {
            <div class="obj-row" [class.selected]="d.id === selectedId()" (click)="selectClick.emit(d.id)">
              <span class="material-icons obj-icon">{{ iconFor(d.type) }}</span>
              <span class="obj-name">{{ d.name }}</span>
              <button class="obj-action" [class.hidden-icon]="!d.visible" title="Toggle visibility" (click)="toggleClick.emit(d.id); $event.stopPropagation()">
                <span class="material-icons">{{ d.visible ? 'visibility' : 'visibility_off' }}</span>
              </button>
              <button class="obj-action delete" title="Delete" (click)="deleteClick.emit(d.id); $event.stopPropagation()">
                <span class="material-icons">close</span>
              </button>
            </div>
          } @empty {
            <div class="empty">No drawings</div>
          }
        </div>
      </div>
    }
  `,
  styles: [`
    :host { display: block; height: 100%; }

    /* ── Collapsed sidebar ── */
    .sidebar {
      width: 40px;
      height: 100%;
      background: var(--ab-surface);
      border-left: 1px solid var(--ab-border);
      display: flex;
      flex-direction: column;
      align-items: center;
      padding: 6px 0;
      gap: 2px;
    }
    .sb-divider {
      width: 24px;
      height: 1px;
      background: var(--ab-border);
      margin: 4px 0;
    }
    .sb-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      border: none;
      border-radius: var(--ab-radius-sm, 4px);
      background: transparent;
      color: var(--ab-text-muted);
      cursor: pointer;
      transition: all 0.15s;
      .material-icons { font-size: 18px; }
      &:hover {
        background: var(--ab-surface-hover);
        color: var(--ab-text);
      }
    }
    .sb-btn.clear-btn {
      color: var(--ab-loss, #e74c3c);
      &:hover { background: rgba(231, 76, 60, 0.15); }
    }

    /* ── Expanded panel ── */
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
      gap: 4px;
      padding: 6px 8px;
      font-size: 12px;
      font-weight: 600;
      color: var(--ab-text-secondary);
      border-bottom: 1px solid var(--ab-border);
    }
    .panel-title { white-space: nowrap; }
    .spacer { flex: 1; }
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
    .obj-action.clear-btn {
      color: var(--ab-loss, #e74c3c);
      &:hover { background: rgba(231, 76, 60, 0.15); }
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
  toggleAllClick = output<boolean>();
  deleteClick = output<string>();
  clearClick = output<void>();
  exportClick = output<void>();

  collapsed = signal(false);

  allVisible = computed(() => {
    const d = this.drawings();
    return d.length > 0 && d.every(x => x.visible);
  });

  iconFor(type: string): string {
    return (DRAWING_TOOL_ICONS as Record<string, string>)[type] ?? '?';
  }
}

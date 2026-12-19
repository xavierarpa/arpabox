import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
  signal,
  computed,
  ElementRef,
  viewChild,
  afterNextRender,
  OnDestroy,
} from '@angular/core';
import {
  DrawingObject,
  DrawingToolType,
  DRAWING_TOOL_ICONS,
  DRAWING_TOOL_COLORS,
} from '../models/trade-viewer.models';
import { FormsModule } from '@angular/forms';

/** Predefined color palette for quick color picking */
const COLOR_PALETTE = [
  '#f59e0b', '#3b82f6', '#8b5cf6', '#22c55e', '#ef4444',
  '#ec4899', '#06b6d4', '#f97316', '#ffffff', '#6b7280',
];

const LINE_WIDTHS = [1, 1.5, 2, 3, 4];

@Component({
  selector: 'app-tv-selection-toolbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    @if (drawing(); as d) {
      <div
        class="sel-toolbar"
        #toolbarEl
        [style.left.px]="posX()"
        [style.top.px]="posY()"
      >
        <!-- Drag handle -->
        <div class="drag-handle"
          (pointerdown)="onDragStart($event)"
        >
          <span class="material-icons">drag_indicator</span>
        </div>

        <!-- Type icon + name -->
        <span class="material-icons type-icon">{{ iconFor(d.type) }}</span>

        <div class="divider"></div>

        <!-- Color picker -->
        <div class="color-wrapper">
          <button class="tool-btn color-btn"
            [style.background]="d.style.color"
            title="Color"
            (click)="colorOpen.set(!colorOpen())"
          ></button>
          @if (colorOpen()) {
            <div class="color-dropdown">
              @for (c of colors; track c) {
                <button
                  class="color-swatch"
                  [style.background]="c"
                  [class.active]="c === d.style.color"
                  (click)="onColorPick(c)"
                ></button>
              }
            </div>
          }
        </div>

        <!-- Line width -->
        <div class="width-wrapper">
          <button class="tool-btn" title="Line width" (click)="widthOpen.set(!widthOpen())">
            <span class="width-preview">
              <span class="width-line" [style.height.px]="d.style.lineWidth"></span>
            </span>
          </button>
          @if (widthOpen()) {
            <div class="width-dropdown">
              @for (w of lineWidths; track w) {
                <button
                  class="width-option"
                  [class.active]="w === d.style.lineWidth"
                  (click)="onWidthPick(w)"
                >
                  <span class="width-line" [style.height.px]="w"></span>
                  <span class="width-label">{{ w }}px</span>
                </button>
              }
            </div>
          }
        </div>

        <!-- Line style -->
        <div class="style-wrapper">
          <button class="tool-btn" title="Line style" (click)="styleOpen.set(!styleOpen())">
            <span class="material-icons" style="font-size: 16px">
              @switch (d.style.lineStyle) {
                @case ('dashed') { remove }
                @case ('dotted') { more_horiz }
                @default { horizontal_rule }
              }
            </span>
          </button>
          @if (styleOpen()) {
            <div class="style-dropdown">
              <button class="style-option" [class.active]="d.style.lineStyle === 'solid'" (click)="onStylePick('solid')">
                <span class="material-icons">horizontal_rule</span> Solid
              </button>
              <button class="style-option" [class.active]="d.style.lineStyle === 'dashed'" (click)="onStylePick('dashed')">
                <span class="material-icons">remove</span> Dashed
              </button>
              <button class="style-option" [class.active]="d.style.lineStyle === 'dotted'" (click)="onStylePick('dotted')">
                <span class="material-icons">more_horiz</span> Dotted
              </button>
            </div>
          }
        </div>

        <div class="divider"></div>

        <!-- Settings (opens modal) -->
        <button class="tool-btn" title="Settings" (click)="settingsClick.emit()">
          <span class="material-icons">settings</span>
        </button>

        <!-- Lock toggle -->
        <button class="tool-btn" [class.active]="d.locked" title="Lock" (click)="lockClick.emit()">
          <span class="material-icons">{{ d.locked ? 'lock' : 'lock_open' }}</span>
        </button>

        <!-- Visibility toggle -->
        <button class="tool-btn" title="Visibility" (click)="visibilityClick.emit()">
          <span class="material-icons">{{ d.visible ? 'visibility' : 'visibility_off' }}</span>
        </button>

        <!-- Delete -->
        <button class="tool-btn delete-btn" title="Delete" (click)="deleteClick.emit()">
          <span class="material-icons">delete</span>
        </button>
      </div>
    }
  `,
  styles: [`
    :host { display: block; position: absolute; z-index: 50; pointer-events: none; }

    .sel-toolbar {
      position: absolute;
      display: flex;
      align-items: center;
      gap: 2px;
      padding: 3px 4px;
      background: var(--ab-surface);
      border: 1px solid var(--ab-border);
      border-radius: var(--ab-radius-sm);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
      pointer-events: all;
      white-space: nowrap;
      user-select: none;
    }

    .drag-handle {
      cursor: grab;
      display: flex;
      align-items: center;
      color: var(--ab-text-muted);
      padding: 0 2px;
      &:active { cursor: grabbing; }
      .material-icons { font-size: 16px; }
    }

    .type-icon { font-size: 16px; color: var(--ab-text-secondary); }

    .divider {
      width: 1px;
      height: 20px;
      background: var(--ab-border);
      margin: 0 2px;
    }

    .tool-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 26px;
      height: 26px;
      border: 1px solid transparent;
      border-radius: 3px;
      background: transparent;
      color: var(--ab-text-secondary);
      cursor: pointer;
      transition: all 0.1s;
      .material-icons { font-size: 16px; }
      &:hover { background: var(--ab-surface-hover); color: var(--ab-text); }
      &.active { color: var(--ab-accent); }
      &.delete-btn:hover { color: var(--ab-loss); }
    }

    .color-btn {
      width: 18px;
      height: 18px;
      border-radius: 50%;
      border: 2px solid var(--ab-border);
      padding: 0;
      min-width: 18px;
    }

    .color-wrapper, .width-wrapper, .style-wrapper {
      position: relative;
    }

    .color-dropdown {
      position: absolute;
      top: 100%;
      left: 50%;
      transform: translateX(-50%);
      margin-top: 6px;
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      gap: 4px;
      padding: 6px;
      background: var(--ab-surface);
      border: 1px solid var(--ab-border);
      border-radius: var(--ab-radius-sm);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
      z-index: 60;
    }

    .color-swatch {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      border: 2px solid transparent;
      cursor: pointer;
      transition: border-color 0.1s;
      &:hover { border-color: var(--ab-text-secondary); }
      &.active { border-color: #fff; }
    }

    .width-dropdown, .style-dropdown {
      position: absolute;
      top: 100%;
      left: 50%;
      transform: translateX(-50%);
      margin-top: 6px;
      padding: 4px;
      background: var(--ab-surface);
      border: 1px solid var(--ab-border);
      border-radius: var(--ab-radius-sm);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
      z-index: 60;
      min-width: 80px;
    }

    .width-option, .style-option {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      padding: 4px 8px;
      background: none;
      border: none;
      color: var(--ab-text-secondary);
      cursor: pointer;
      font-size: 11px;
      border-radius: 3px;
      .material-icons { font-size: 16px; }
      &:hover { background: var(--ab-surface-hover); color: var(--ab-text); }
      &.active { color: var(--ab-accent); }
    }

    .width-preview {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 18px;
      height: 18px;
    }

    .width-line {
      display: block;
      width: 18px;
      min-height: 1px;
      background: currentColor;
      border-radius: 1px;
    }

    .width-label { font-family: var(--ab-font-mono); }
  `],
})
export class TvSelectionToolbarComponent implements OnDestroy {
  drawing = input<DrawingObject | null>(null);
  /** Anchor position (top-left of bounds) — from parent */
  anchorX = input(0);
  anchorY = input(0);

  settingsClick = output<void>();
  lockClick = output<void>();
  visibilityClick = output<void>();
  deleteClick = output<void>();
  colorChange = output<string>();
  lineWidthChange = output<number>();
  lineStyleChange = output<'solid' | 'dashed' | 'dotted'>();

  private toolbarEl = viewChild<ElementRef<HTMLDivElement>>('toolbarEl');

  // Dropdown states
  colorOpen = signal(false);
  widthOpen = signal(false);
  styleOpen = signal(false);

  // Drag state
  private dragOffset = { x: 0, y: 0 };
  private userOffset = signal({ x: 0, y: 0 });
  private boundMove = this.onDragMove.bind(this);
  private boundUp = this.onDragEnd.bind(this);

  readonly colors = COLOR_PALETTE;
  readonly lineWidths = LINE_WIDTHS;

  // Position: anchor + user drag offset, clamped above drawing
  posX = computed(() => this.anchorX() + this.userOffset().x);
  posY = computed(() => this.anchorY() + this.userOffset().y - 40);

  iconFor(type: DrawingToolType): string {
    return DRAWING_TOOL_ICONS[type] ?? 'help';
  }

  onColorPick(color: string): void {
    this.colorChange.emit(color);
    this.colorOpen.set(false);
  }

  onWidthPick(w: number): void {
    this.lineWidthChange.emit(w);
    this.widthOpen.set(false);
  }

  onStylePick(s: 'solid' | 'dashed' | 'dotted'): void {
    this.lineStyleChange.emit(s);
    this.styleOpen.set(false);
  }

  closeAllDropdowns(): void {
    this.colorOpen.set(false);
    this.widthOpen.set(false);
    this.styleOpen.set(false);
  }

  resetOffset(): void {
    this.userOffset.set({ x: 0, y: 0 });
  }

  // ── Drag logic ─────────────────────────────────────────────────

  onDragStart(e: PointerEvent): void {
    this.closeAllDropdowns();
    const el = this.toolbarEl()?.nativeElement;
    if (!el) return;
    this.dragOffset = { x: e.clientX - el.offsetLeft, y: e.clientY - el.offsetTop };
    document.addEventListener('pointermove', this.boundMove);
    document.addEventListener('pointerup', this.boundUp);
    e.preventDefault();
  }

  private onDragMove(e: PointerEvent): void {
    const newX = e.clientX - this.dragOffset.x;
    const newY = e.clientY - this.dragOffset.y;
    this.userOffset.set({ x: newX - this.anchorX(), y: newY - this.anchorY() + 40 });
  }

  private onDragEnd(): void {
    document.removeEventListener('pointermove', this.boundMove);
    document.removeEventListener('pointerup', this.boundUp);
  }

  ngOnDestroy(): void {
    this.onDragEnd();
  }
}

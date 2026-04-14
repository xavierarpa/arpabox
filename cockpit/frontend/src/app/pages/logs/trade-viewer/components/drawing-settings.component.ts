import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
  signal,
  computed,
  effect,
  OnDestroy,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  DrawingObject,
  DrawingPoints,
  DrawingStyle,
  DrawingToolType,
  DRAWING_TOOL_ICONS,
} from '../models/trade-viewer.models';

/** Field definition for the generic settings form */
interface FieldDef {
  key: string;
  label: string;
  tab: 'style' | 'coords';
  type: 'color' | 'number' | 'select' | 'text';
  options?: { value: string; label: string }[];
  step?: number;
}

/** Type-specific field config */
const FIELDS_BY_TYPE: Record<DrawingToolType, FieldDef[]> = {
  hline: [
    { key: 'style.color', label: 'Color', tab: 'style', type: 'color' },
    { key: 'style.lineWidth', label: 'Width', tab: 'style', type: 'number', step: 0.5 },
    { key: 'style.lineStyle', label: 'Style', tab: 'style', type: 'select', options: [
      { value: 'solid', label: 'Solid' }, { value: 'dashed', label: 'Dashed' }, { value: 'dotted', label: 'Dotted' },
    ]},
    { key: 'points.price', label: 'Price', tab: 'coords', type: 'number', step: 0.00001 },
  ],
  box: [
    { key: 'style.color', label: 'Color', tab: 'style', type: 'color' },
    { key: 'style.lineWidth', label: 'Width', tab: 'style', type: 'number', step: 0.5 },
    { key: 'style.lineStyle', label: 'Style', tab: 'style', type: 'select', options: [
      { value: 'solid', label: 'Solid' }, { value: 'dashed', label: 'Dashed' }, { value: 'dotted', label: 'Dotted' },
    ]},
    { key: 'points.price1', label: 'Price 1', tab: 'coords', type: 'number', step: 0.00001 },
    { key: 'points.price2', label: 'Price 2', tab: 'coords', type: 'number', step: 0.00001 },
  ],
  trendline: [
    { key: 'style.color', label: 'Color', tab: 'style', type: 'color' },
    { key: 'style.lineWidth', label: 'Width', tab: 'style', type: 'number', step: 0.5 },
    { key: 'style.lineStyle', label: 'Style', tab: 'style', type: 'select', options: [
      { value: 'solid', label: 'Solid' }, { value: 'dashed', label: 'Dashed' }, { value: 'dotted', label: 'Dotted' },
    ]},
    { key: 'points.price1', label: 'Price 1', tab: 'coords', type: 'number', step: 0.00001 },
    { key: 'points.price2', label: 'Price 2', tab: 'coords', type: 'number', step: 0.00001 },
  ],
  metric: [
    { key: 'style.color', label: 'Color', tab: 'style', type: 'color' },
    { key: 'style.lineWidth', label: 'Width', tab: 'style', type: 'number', step: 0.5 },
    { key: 'style.lineStyle', label: 'Style', tab: 'style', type: 'select', options: [
      { value: 'solid', label: 'Solid' }, { value: 'dashed', label: 'Dashed' }, { value: 'dotted', label: 'Dotted' },
    ]},
    { key: 'points.price1', label: 'Price 1', tab: 'coords', type: 'number', step: 0.00001 },
    { key: 'points.price2', label: 'Price 2', tab: 'coords', type: 'number', step: 0.00001 },
  ],
  long_op: [
    { key: 'style.color', label: 'Color', tab: 'style', type: 'color' },
    { key: 'style.lineWidth', label: 'Width', tab: 'style', type: 'number', step: 0.5 },
    { key: 'style.lineStyle', label: 'Style', tab: 'style', type: 'select', options: [
      { value: 'solid', label: 'Solid' }, { value: 'dashed', label: 'Dashed' }, { value: 'dotted', label: 'Dotted' },
    ]},
    { key: 'points.price1', label: 'Entry', tab: 'coords', type: 'number', step: 0.00001 },
    { key: 'points.price2', label: 'SL', tab: 'coords', type: 'number', step: 0.00001 },
  ],
  short_op: [
    { key: 'style.color', label: 'Color', tab: 'style', type: 'color' },
    { key: 'style.lineWidth', label: 'Width', tab: 'style', type: 'number', step: 0.5 },
    { key: 'style.lineStyle', label: 'Style', tab: 'style', type: 'select', options: [
      { value: 'solid', label: 'Solid' }, { value: 'dashed', label: 'Dashed' }, { value: 'dotted', label: 'Dotted' },
    ]},
    { key: 'points.price1', label: 'Entry', tab: 'coords', type: 'number', step: 0.00001 },
    { key: 'points.price2', label: 'SL', tab: 'coords', type: 'number', step: 0.00001 },
  ],
};

type Tab = 'style' | 'coords';

@Component({
  selector: 'app-tv-drawing-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule],
  template: `
    @if (drawing(); as d) {
      <div class="backdrop" (click)="close.emit()"></div>
      <div class="settings-modal">
        <!-- Header -->
        <div class="modal-header">
          <span class="material-icons type-icon">{{ iconFor(d.type) }}</span>
          <input
            class="name-input"
            [ngModel]="editName()"
            (ngModelChange)="editName.set($event)"
            (blur)="applyName()"
            (keydown.enter)="applyName(); $event.preventDefault()"
          />
          <button class="close-btn" (click)="close.emit()">
            <span class="material-icons">close</span>
          </button>
        </div>

        <!-- Tabs -->
        <div class="tabs">
          <button
            class="tab"
            [class.active]="activeTab() === 'style'"
            (click)="activeTab.set('style')"
          >Style</button>
          <button
            class="tab"
            [class.active]="activeTab() === 'coords'"
            (click)="activeTab.set('coords')"
          >Coordinates</button>
        </div>

        <!-- Fields -->
        <div class="fields">
          @for (field of activeFields(); track field.key) {
            <div class="field-row">
              <label class="field-label">{{ field.label }}</label>
              @switch (field.type) {
                @case ('color') {
                  <input
                    type="color"
                    class="field-color"
                    [ngModel]="getFieldValue(d, field.key)"
                    (ngModelChange)="onFieldChange(field.key, $event)"
                  />
                }
                @case ('number') {
                  <input
                    type="number"
                    class="field-number"
                    [step]="field.step ?? 1"
                    [ngModel]="getFieldValue(d, field.key)"
                    (ngModelChange)="onFieldChange(field.key, +$event)"
                  />
                }
                @case ('select') {
                  <select
                    class="field-select"
                    [ngModel]="getFieldValue(d, field.key)"
                    (ngModelChange)="onFieldChange(field.key, $event)"
                  >
                    @for (opt of field.options; track opt.value) {
                      <option [value]="opt.value">{{ opt.label }}</option>
                    }
                  </select>
                }
                @case ('text') {
                  <input
                    type="text"
                    class="field-text"
                    [ngModel]="getFieldValue(d, field.key)"
                    (ngModelChange)="onFieldChange(field.key, $event)"
                  />
                }
              }
            </div>
          }
        </div>

        <!-- Toggles -->
        <div class="toggles">
          <label class="toggle-row">
            <span>Visible</span>
            <input
              type="checkbox"
              [ngModel]="d.visible"
              (ngModelChange)="visibilityChange.emit()"
            />
          </label>
          <label class="toggle-row">
            <span>Locked</span>
            <input
              type="checkbox"
              [ngModel]="d.locked"
              (ngModelChange)="lockChange.emit()"
            />
          </label>
        </div>
      </div>
    }
  `,
  styles: [`
    :host { display: block; position: absolute; inset: 0; z-index: 100; pointer-events: none; }

    .backdrop {
      position: absolute;
      inset: 0;
      background: rgba(0, 0, 0, 0.4);
      pointer-events: all;
    }

    .settings-modal {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%);
      width: 320px;
      max-height: 80%;
      background: var(--ab-surface);
      border: 1px solid var(--ab-border);
      border-radius: 6px;
      box-shadow: 0 8px 32px rgba(0, 0, 0, 0.6);
      pointer-events: all;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .modal-header {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 10px 12px;
      border-bottom: 1px solid var(--ab-border);
    }

    .type-icon { font-size: 18px; color: var(--ab-text-secondary); }

    .name-input {
      flex: 1;
      background: transparent;
      border: 1px solid transparent;
      color: var(--ab-text);
      font-size: 13px;
      font-family: var(--ab-font-mono);
      padding: 2px 6px;
      border-radius: 3px;
      &:focus {
        outline: none;
        border-color: var(--ab-accent);
      }
    }

    .close-btn {
      display: flex;
      align-items: center;
      background: none;
      border: none;
      color: var(--ab-text-muted);
      cursor: pointer;
      padding: 2px;
      border-radius: 3px;
      .material-icons { font-size: 18px; }
      &:hover { color: var(--ab-text); background: var(--ab-surface-hover); }
    }

    .tabs {
      display: flex;
      border-bottom: 1px solid var(--ab-border);
    }

    .tab {
      flex: 1;
      padding: 8px 0;
      background: none;
      border: none;
      border-bottom: 2px solid transparent;
      color: var(--ab-text-muted);
      font-size: 12px;
      cursor: pointer;
      transition: all 0.15s;
      &:hover { color: var(--ab-text-secondary); }
      &.active {
        color: var(--ab-accent);
        border-bottom-color: var(--ab-accent);
      }
    }

    .fields {
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      overflow-y: auto;
    }

    .field-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .field-label {
      font-size: 12px;
      color: var(--ab-text-secondary);
      white-space: nowrap;
    }

    .field-color {
      width: 32px;
      height: 24px;
      border: 1px solid var(--ab-border);
      border-radius: 3px;
      background: none;
      cursor: pointer;
      padding: 0;
      &::-webkit-color-swatch-wrapper { padding: 2px; }
      &::-webkit-color-swatch { border: none; border-radius: 2px; }
    }

    .field-number,
    .field-text,
    .field-select {
      width: 120px;
      background: var(--ab-surface-hover);
      border: 1px solid var(--ab-border);
      color: var(--ab-text);
      border-radius: 3px;
      padding: 4px 6px;
      font-size: 12px;
      font-family: var(--ab-font-mono);
      &:focus { outline: none; border-color: var(--ab-accent); }
    }

    .field-select { cursor: pointer; }

    .toggles {
      padding: 8px 12px 12px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      border-top: 1px solid var(--ab-border);
    }

    .toggle-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 12px;
      color: var(--ab-text-secondary);
      cursor: pointer;
      input { cursor: pointer; accent-color: var(--ab-accent); }
    }
  `],
})
export class TvDrawingSettingsComponent {
  drawing = input<DrawingObject | null>(null);

  close = output<void>();
  lockChange = output<void>();
  visibilityChange = output<void>();
  fieldChange = output<{ key: string; value: unknown }>();
  nameChange = output<string>();

  activeTab = signal<Tab>('style');
  editName = signal('');

  private nameEffect = effect(() => {
    const d = this.drawing();
    if (d) this.editName.set(d.name);
  });

  readonly fields = computed(() => {
    const d = this.drawing();
    if (!d) return [];
    return FIELDS_BY_TYPE[d.type] ?? [];
  });

  readonly activeFields = computed(() =>
    this.fields().filter(f => f.tab === this.activeTab())
  );

  iconFor(type: DrawingToolType): string {
    return DRAWING_TOOL_ICONS[type] ?? 'help';
  }

  getFieldValue(d: DrawingObject, key: string): unknown {
    const [group, prop] = key.split('.') as ['style' | 'points', string];
    return (d[group] as Record<string, unknown>)[prop];
  }

  onFieldChange(key: string, value: unknown): void {
    this.fieldChange.emit({ key, value });
  }

  applyName(): void {
    const name = this.editName().trim();
    const d = this.drawing();
    if (name && d && name !== d.name) {
      this.nameChange.emit(name);
    }
  }
}

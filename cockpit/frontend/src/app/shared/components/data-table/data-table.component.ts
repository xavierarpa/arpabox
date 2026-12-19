import {
  ChangeDetectionStrategy,
  Component,
  computed,
  contentChild,
  effect,
  input,
  signal,
  TemplateRef,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import { CdkDragDrop, DragDropModule, moveItemInArray } from '@angular/cdk/drag-drop';
import { InfoPopoverComponent } from '../info-popover/info-popover.component';
import { DataTableColumn, DataTablePreset, DataTableSort } from './data-table.types';

interface ColumnState {
  key: string;
  visible: boolean;
}

/**
 * Generic data table with the Trade Log column-management UX
 * (drag to reorder, checkboxes to show/hide, optional presets, localStorage
 * persistence). Supports client-side sorting, optional pagination, and
 * per-row action buttons via a projected `actions` template.
 *
 * Usage:
 *   <app-data-table
 *     [data]="rows"
 *     [columns]="cols"
 *     storageKey="my-table"
 *     [initialSort]="{ key: 'pnl', dir: 'desc' }"
 *     [pageSize]="25">
 *     <ng-template #actions let-row>
 *       <button (click)="close(row)">Close</button>
 *     </ng-template>
 *   </app-data-table>
 */
@Component({
  selector: 'app-data-table',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet, FormsModule, MatButtonModule, MatIconModule, MatTooltipModule, DragDropModule, InfoPopoverComponent],
  templateUrl: './data-table.component.html',
  styleUrl: './data-table.component.scss',
})
export class DataTableComponent<T> {
  data = input.required<T[]>();
  columns = input.required<DataTableColumn<T>[]>();
  /** localStorage key for column visibility + order. */
  storageKey = input.required<string>();
  /** Optional initial sort. */
  initialSort = input<DataTableSort | null>(null);
  /** Named presets shown next to Reset / Deselect All. */
  presets = input<DataTablePreset[]>([]);
  /** Title displayed above the table (empty → no header row). */
  title = input<string>('');
  /** Optional contextual help shown next to the title. */
  titleInfo = input<string | null>(null);
  /** Optional actions column label. */
  actionsLabel = input<string>('');
  /** Enable client-side pagination. 0/null disables. */
  pageSize = input<number>(0);
  /** Page size options when pagination is enabled. */
  pageSizeOptions = input<number[]>([10, 25, 50, 100]);
  /** Function to build a track key from a row. */
  rowTrackBy = input<(row: T) => unknown>((row: T) => row);
  /** Optional per-row CSS class (e.g. win/loss highlighting). */
  rowClass = input<((row: T) => string) | null>(null);
  /** Hide the horizontal scrollbar while keeping horizontal scrolling available. */
  hideHorizontalScrollbar = input(false);
  /** Render without the default card chrome when the parent already provides it. */
  embedded = input(false);
  /** Optional max height for the table scroll area. */
  maxTableHeight = input<string | null>(null);

  protected actionsTemplate = contentChild<TemplateRef<{ $implicit: T }>>('actions');

  protected configOpen = signal(false);
  protected columnOrder = signal<ColumnState[]>([]);
  protected sortKey = signal<string>('');
  protected sortDir = signal<'asc' | 'desc'>('desc');
  protected currentPageSize = signal<number>(0);
  protected pageIndex = signal<number>(0);

  /** Column map for O(1) lookup. */
  private readonly columnMap = computed(() => {
    const map = new Map<string, DataTableColumn<T>>();
    for (const c of this.columns()) map.set(c.key, c);
    return map;
  });

  protected visibleColumns = computed(() => {
    const order = this.columnOrder();
    const map = this.columnMap();
    return order
      .filter(s => s.visible)
      .map(s => map.get(s.key))
      .filter((c): c is DataTableColumn<T> => !!c);
  });

  protected configItems = computed(() => {
    const order = this.columnOrder();
    const map = this.columnMap();
    return order.map(s => ({
      key: s.key,
      visible: s.visible,
      label: map.get(s.key)?.label ?? s.key,
    }));
  });

  protected sortedData = computed(() => {
    const rows = this.data();
    const key = this.sortKey();
    if (!key) return rows;
    const col = this.columnMap().get(key);
    if (!col) return rows;
    const dir = this.sortDir() === 'asc' ? 1 : -1;
    const getValue = col.sortValue ?? ((row: T) => col.format(row));
    return [...rows].sort((a, b) => {
      const va = getValue(a);
      const vb = getValue(b);
      if (typeof va === 'string' && typeof vb === 'string') return dir * va.localeCompare(vb);
      return dir * ((va as number) - (vb as number));
    });
  });

  protected pagedData = computed(() => {
    const rows = this.sortedData();
    const size = this.currentPageSize();
    if (size <= 0) return rows;
    const maxIndex = Math.max(0, Math.ceil(rows.length / size) - 1);
    const idx = Math.min(this.pageIndex(), maxIndex);
    const start = idx * size;
    return rows.slice(start, start + size);
  });

  protected totalPages = computed(() => {
    const size = this.currentPageSize();
    if (size <= 0) return 1;
    return Math.max(1, Math.ceil(this.sortedData().length / size));
  });

  protected pageRangeText = computed(() => {
    const size = this.currentPageSize();
    const total = this.sortedData().length;
    if (size <= 0 || total === 0) return `${total} items`;
    const idx = Math.min(this.pageIndex(), this.totalPages() - 1);
    const from = idx * size + 1;
    const to = Math.min(total, (idx + 1) * size);
    return `${from} – ${to} of ${total}`;
  });

  constructor() {
    // Sync state with inputs when they change.
    effect(() => {
      const cols = this.columns();
      if (cols.length === 0) return;
      this.columnOrder.set(this.loadColumnState(cols));
    });
    effect(() => {
      const s = this.initialSort();
      if (s && !this.sortKey()) {
        this.sortKey.set(s.key);
        this.sortDir.set(s.dir);
      }
    });
    effect(() => {
      const size = this.pageSize();
      this.currentPageSize.set(size);
    });
    // Reset page when data shrinks below current page.
    effect(() => {
      const pages = this.totalPages();
      if (this.pageIndex() > pages - 1) this.pageIndex.set(Math.max(0, pages - 1));
    });
  }

  // ── Sorting ───────────────────────────────────────────────────────────────
  protected toggleSort(col: DataTableColumn<T>): void {
    if (col.sortable === false) return;
    if (this.sortKey() === col.key) {
      this.sortDir.set(this.sortDir() === 'asc' ? 'desc' : 'asc');
    } else {
      this.sortKey.set(col.key);
      this.sortDir.set('desc');
    }
  }

  protected getSortIcon(key: string): string {
    if (this.sortKey() !== key) return '';
    return this.sortDir() === 'asc' ? 'arrow_upward' : 'arrow_downward';
  }

  // ── Config panel ──────────────────────────────────────────────────────────
  protected toggleConfig(): void { this.configOpen.update(v => !v); }

  protected toggleColumnVisibility(key: string): void {
    this.columnOrder.update(order =>
      order.map(s => s.key === key ? { ...s, visible: !s.visible } : s),
    );
    this.saveColumnState();
  }

  protected onColumnDrop(event: CdkDragDrop<ColumnState[]>): void {
    this.columnOrder.update(order => {
      const copy = [...order];
      moveItemInArray(copy, event.previousIndex, event.currentIndex);
      return copy;
    });
    this.saveColumnState();
  }

  protected deselectAll(): void {
    this.columnOrder.update(order => order.map(s => ({ ...s, visible: false })));
    this.saveColumnState();
  }

  protected applyPreset(preset: DataTablePreset): void {
    const keys = new Set(preset.keys);
    this.columnOrder.update(order => order.map(s => ({ ...s, visible: keys.has(s.key) })));
    this.saveColumnState();
  }

  protected resetColumns(): void {
    const defaults = this.columns().map(c => ({ key: c.key, visible: true }));
    this.columnOrder.set(defaults);
    localStorage.removeItem(this.storageKey());
  }

  private loadColumnState(cols: DataTableColumn<T>[]): ColumnState[] {
    const defaults = cols.map(c => ({ key: c.key, visible: true }));
    try {
      const raw = localStorage.getItem(this.storageKey());
      if (!raw) return defaults;
      const saved: ColumnState[] = JSON.parse(raw);
      const known = new Set(cols.map(c => c.key));
      const validSaved = saved.filter(s => known.has(s.key));
      const savedKeys = new Set(validSaved.map(s => s.key));
      const missing = defaults.filter(s => !savedKeys.has(s.key));
      return [...validSaved, ...missing];
    } catch {
      return defaults;
    }
  }

  private saveColumnState(): void {
    localStorage.setItem(this.storageKey(), JSON.stringify(this.columnOrder()));
  }

  // ── Pagination ────────────────────────────────────────────────────────────
  protected onPageSizeChange(size: number): void {
    this.currentPageSize.set(size);
    this.pageIndex.set(0);
  }

  protected prevPage(): void {
    if (this.pageIndex() > 0) this.pageIndex.update(i => i - 1);
  }

  protected nextPage(): void {
    if (this.pageIndex() < this.totalPages() - 1) this.pageIndex.update(i => i + 1);
  }

  // ── Cell helpers ──────────────────────────────────────────────────────────
  protected cellText(col: DataTableColumn<T>, row: T): string {
    return col.format(row);
  }

  protected cellColorClass(col: DataTableColumn<T>, row: T): string {
    const cls = col.color?.(row) ?? '';
    const extra = col.extraClass?.(row) ?? '';
    return [cls, extra].filter(Boolean).join(' ');
  }

  protected trackRow = (_: number, row: T): unknown => this.rowTrackBy()(row);
  protected trackCol = (_: number, col: DataTableColumn<T>): string => col.key;
  protected trackConfig = (_: number, item: { key: string }): string => item.key;
}

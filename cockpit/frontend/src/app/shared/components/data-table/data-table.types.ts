/**
 * Column definition for the generic DataTableComponent.
 *
 * Kept intentionally minimal: a column owns how to label itself, how to sort
 * (via `sortValue`), and how to render (`format` + optional `color` class).
 */
export interface DataTableColumn<T> {
  /** Stable identifier (used for persistence and drag ordering). */
  key: string;
  /** Header label. */
  label: string;
  /** Tooltip shown on header hover. */
  tooltip?: string;
  /** Cell alignment. */
  align?: 'right' | 'center';
  /** Whether the column is sortable (default true). */
  sortable?: boolean;
  /**
   * Value used when sorting. Defaults to the raw value extracted from format
   * being not useful; callers should supply this for numeric columns so
   * sorting is monotonic (rather than lexicographic on the formatted text).
   */
  sortValue?: (row: T) => number | string;
  /** Rendered cell text. */
  format: (row: T) => string;
  /** Apply a semantic color class to the cell (profit / loss). */
  color?: (row: T) => 'profit' | 'loss' | null;
  /** Extra CSS classes (e.g. `buy` / `sell` / `mono`). */
  extraClass?: (row: T) => string;
}

export interface DataTableSort {
  key: string;
  dir: 'asc' | 'desc';
}

export interface DataTablePreset {
  /** Button label. */
  label: string;
  /** Keys visible when this preset is applied. */
  keys: string[];
}

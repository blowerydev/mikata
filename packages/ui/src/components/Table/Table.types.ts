import type { MikataSize, MikataBaseProps, ClassNamesInput } from '../../types';

export type TableParts = 'root' | 'table' | 'thead' | 'tbody' | 'tr' | 'th' | 'td' | 'empty';
export type SortDirection = 'asc' | 'desc';

export interface TableColumn<T = any> {
  key: string;
  title: string;
  render?: (row: T, index: number) => Node | string;
  width?: string;
  align?: 'left' | 'center' | 'right';
  /** Enable sorting on this column */
  sortable?: boolean;
  /** Optional custom comparator for client-side sorting */
  sortCompare?: (a: T, b: T) => number;
}

export interface TableProps<T = any> extends MikataBaseProps {
  columns: TableColumn<T>[];
  /** Row records (supports reactive getters via JSX compilation) */
  data: T[];
  /** Accessible table caption */
  caption?: string;
  striped?: boolean;
  highlightOnHover?: boolean;
  withBorder?: boolean;
  withColumnBorders?: boolean;
  /** Keep header row stuck to top while scrolling vertically */
  stickyHeader?: boolean;
  /** Show skeleton placeholder rows while loading */
  loading?: boolean;
  /** Number of skeleton rows shown when loading (default: 4) */
  loadingRows?: number;
  /** Custom empty-state content rendered when data is empty and not loading */
  emptyState?: Node | string;
  /** Controlled active sort column key */
  sortBy?: string | null;
  /** Controlled sort direction (default: 'asc') */
  sortDirection?: SortDirection;
  /** Called when a sortable header is clicked */
  onSortChange?: (key: string, direction: SortDirection) => void;
  /** Enable row selection checkboxes */
  selectable?: boolean;
  /** Extract a stable key for each row (defaults to `row.id ?? index`) */
  getRowKey?: (row: T, index: number) => string | number;
  /** Controlled selected row keys */
  selectedKeys?: (string | number)[];
  /** Called when row selection changes */
  onSelectionChange?: (keys: (string | number)[]) => void;
  size?: MikataSize;
  classNames?: ClassNamesInput<TableParts>;
  onRowClick?: (row: T, index: number) => void;
}

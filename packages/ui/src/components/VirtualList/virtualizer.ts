import { signal, effect, type ReadSignal } from '@mikata/reactivity';
import { onCleanup } from '@mikata/runtime';
import type { VirtualizerOptions, VirtualItem } from './VirtualList.types';

export interface Virtualizer {
  /** Visible items (with index, start offset, size). */
  virtualItems: ReadSignal<VirtualItem[]>;
  /** Total scroll size in pixels. */
  totalSize: ReadSignal<number>;
  /** Scroll to a specific index. */
  scrollToIndex: (index: number, align?: 'start' | 'center' | 'end') => void;
  /** Re-read item sizes, viewport and scroll offset. The item count is fixed at creation. */
  measure: () => void;
}

/**
 * Compute offsets for each item and expose a reactive visible range based on
 * the scroll container's scroll position and client size.
 *
 * Fixed-size items use O(1) arithmetic and allocate no offset table;
 * variable-size items use a cumulative offset array rebuilt by `measure()`.
 */
export function createVirtualizer(options: VirtualizerOptions): Virtualizer {
  const { count, itemSize, overscan = 3, scrollElement, orientation = 'vertical' } = options;
  const horizontal = orientation === 'horizontal';
  const fixedSize = typeof itemSize === 'number' ? itemSize : null;

  const readScroll = () => (horizontal ? scrollElement.scrollLeft : scrollElement.scrollTop);
  const readViewport = () => (horizontal ? scrollElement.clientWidth : scrollElement.clientHeight);

  const [scrollOffset, setScrollOffset] = signal(0);
  const [viewport, setViewport] = signal(readViewport());

  // Variable sizes only: offsets[i] = start offset of item i,
  // offsets[count] = total size.
  const [offsets, setOffsets] = signal<number[] | null>(
    fixedSize === null ? buildOffsets(count, itemSize as (i: number) => number) : null,
  );

  function buildOffsets(n: number, sz: (i: number) => number): number[] {
    const out: number[] = new Array(n + 1);
    out[0] = 0;
    for (let i = 0; i < n; i++) out[i + 1] = out[i] + sz(i);
    return out;
  }

  const startOf = (off: number[] | null, index: number): number =>
    off ? off[index] ?? off[count] ?? 0 : index * fixedSize!;
  const totalOf = (off: number[] | null): number =>
    off ? off[count] ?? 0 : count * fixedSize!;

  function measure() {
    if (fixedSize === null) setOffsets(buildOffsets(count, itemSize as (i: number) => number));
    setViewport(readViewport());
    setScrollOffset(readScroll());
  }

  const onScroll = () => {
    setScrollOffset(readScroll());
  };
  scrollElement.addEventListener('scroll', onScroll, { passive: true });
  onCleanup(() => scrollElement.removeEventListener('scroll', onScroll));

  const resizeObserver = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(() => {
        setViewport(readViewport());
      })
    : null;
  if (resizeObserver) {
    resizeObserver.observe(scrollElement);
    onCleanup(() => resizeObserver.disconnect());
  }

  const [virtualItems, setVirtualItems] = signal<VirtualItem[]>([]);
  const [totalSize, setTotalSize] = signal(0);

  // Last published range. Most scroll events move within the same range,
  // and republishing an identical item list would re-run every consumer.
  let lastStart = -1;
  let lastEnd = -1;
  let lastOffsets: number[] | null = null;

  effect(() => {
    const off = offsets();
    const view = viewport();
    const scroll = scrollOffset();
    setTotalSize(totalOf(off));

    if (count === 0) {
      if (lastEnd !== -1) {
        lastStart = lastEnd = -1;
        setVirtualItems([]);
      }
      return;
    }

    // First index whose end > scroll.
    let first: number;
    if (off) {
      let lo = 0, hi = count;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (off[mid + 1] <= scroll) lo = mid + 1;
        else hi = mid;
      }
      first = lo;
    } else {
      first = fixedSize! > 0 ? Math.min(count, Math.floor(scroll / fixedSize!)) : 0;
    }
    const startIdx = Math.max(0, first - overscan);

    // First index at or after startIdx whose start >= scroll + view.
    const limit = scroll + view;
    let endIdx: number;
    if (off) {
      endIdx = startIdx;
      while (endIdx < count && off[endIdx] < limit) endIdx++;
    } else {
      endIdx = fixedSize! > 0 ? Math.min(count, Math.ceil(limit / fixedSize!)) : count;
      if (endIdx < startIdx) endIdx = startIdx;
    }
    endIdx = Math.min(count - 1, endIdx + overscan);

    if (startIdx === lastStart && endIdx === lastEnd && off === lastOffsets) return;
    lastStart = startIdx;
    lastEnd = endIdx;
    lastOffsets = off;

    const items: VirtualItem[] = [];
    for (let i = startIdx; i <= endIdx; i++) {
      const start = startOf(off, i);
      items.push({ index: i, start, size: startOf(off, i + 1) - start });
    }
    setVirtualItems(items);
  });

  function scrollToIndex(index: number, align: 'start' | 'center' | 'end' = 'start') {
    const off = offsets();
    const clamped = Math.max(0, Math.min(index, count));
    const start = startOf(off, clamped);
    const sz = startOf(off, Math.min(clamped + 1, count)) - start;
    const view = viewport();
    let target = start;
    if (align === 'center') target = start - view / 2 + sz / 2;
    else if (align === 'end') target = start - view + sz;
    target = Math.max(0, Math.min(target, totalOf(off) - view));
    if (horizontal) scrollElement.scrollLeft = target;
    else scrollElement.scrollTop = target;
  }

  return { virtualItems, totalSize, scrollToIndex, measure };
}

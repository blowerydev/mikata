import { signal, type ReadSignal } from '@mikata/reactivity';
import { useEventListener } from '@mikata/runtime';

export interface ViewportSize {
  width: number;
  height: number;
}

/**
 * Track the viewport dimensions. Updates on window resize.
 *
 * Usage:
 *   const size = createViewportSize();
 *   effect(() => console.log(size().width, size().height));
 */
export function createViewportSize(): ReadSignal<ViewportSize> {
  const read = (): ViewportSize => ({
    width: window.innerWidth,
    height: window.innerHeight,
  });

  const [size, setSize] = signal<ViewportSize>(read());

  const handler = () => setSize(read());
  useEventListener(window, 'resize', handler);
  useEventListener(window, 'orientationchange', handler);

  return size;
}

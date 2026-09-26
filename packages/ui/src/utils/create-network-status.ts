import { signal, type ReadSignal } from '@mikata/reactivity';
import { useEventListener } from '@mikata/runtime';

/**
 * Track `navigator.onLine`. Updates when the browser fires online/offline.
 *
 * Usage:
 *   const online = createNetworkStatus();
 *   show({ when: () => !online(), children: <OfflineBanner /> });
 */
export function createNetworkStatus(): ReadSignal<boolean> {
  const [online, setOnline] = signal(navigator.onLine);
  const onUp = () => setOnline(true);
  const onDown = () => setOnline(false);
  useEventListener(window, 'online', onUp);
  useEventListener(window, 'offline', onDown);
  return online;
}

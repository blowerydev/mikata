/**
 * Dev-mode detection of forgotten subscription cleanups.
 *
 * When an `effect()` / `renderEffect()` callback calls
 * `addEventListener`, `setInterval`, or `setTimeout` but does NOT return a
 * cleanup function AND does NOT call `onCleanup(...)` during the run, we
 * log a warning. The subscription will live past the effect's lifetime —
 * the classic Mikata leak.
 *
 * Enabled only under `__DEV__`. The global patches are installed lazily on
 * first effect run, so production bundles have zero cost (the installer is
 * gated on `__DEV__`).
 */

interface LeakFrame {
  label: string | undefined;
  kind: 'effect' | 'renderEffect';
  addListenerCount: number;
  setIntervalCount: number;
  setTimeoutCount: number;
  onCleanupCalled: boolean;
}

/** Stack of currently-running effect invocations being observed. */
const frameStack: LeakFrame[] = [];
let patched = false;
/** Effect nodes already warned about, so a repeatedly firing effect warns once. */
let reported = new WeakSet<object>();

/**
 * Reentrant counter for `suppressLeakTracking`. While > 0, the patched
 * subscription primitives skip incrementing the active frame's counters
 * so framework-internal calls (e.g. `_spread` swapping event handlers,
 * `_delegate` registering the page-wide document listener) don't get
 * blamed as leaks. The suppression is a no-op outside `__DEV__`.
 */
let suppressionDepth = 0;

/** Forget which effects have already been warned about. For tests. */
export function resetLeakReports(): void {
  reported = new WeakSet();
}

let isHydrating = false;

/** For the runtime: whether the elements in the page are being taken over by the components that made them. */
export function _noteHydrating(value: boolean): void {
  isHydrating = value;
}

/**
 * Whether `target` goes away with what the effect renders, and its listeners with
 * it: an element that is not in the page yet. When the effect runs again for the
 * same one, it is in the page.
 */
function isNewElement(target: EventTarget | undefined): boolean {
  const element = target as Element | undefined;
  if (element?.nodeType !== 1) return false;
  const page = element.ownerDocument;
  return !element.isConnected || (isHydrating && element !== page.body && element !== page.documentElement);
}

function installPatches(): void {
  if (patched) return;
  patched = true;

  if (typeof EventTarget !== 'undefined') {
    const origAdd = EventTarget.prototype.addEventListener;
    EventTarget.prototype.addEventListener = function (this: EventTarget, ...args: Parameters<EventTarget['addEventListener']>): void {
      const top = frameStack[frameStack.length - 1];
      if (top && suppressionDepth === 0 && !isNewElement(this)) top.addListenerCount++;
      return origAdd.apply(this, args);
    } as EventTarget['addEventListener'];
  }

  const g = globalThis as typeof globalThis & {
    setInterval: typeof setInterval;
    setTimeout: typeof setTimeout;
  };

  const origSetInterval = g.setInterval;
  g.setInterval = function (this: unknown, ...args: Parameters<typeof setInterval>): ReturnType<typeof setInterval> {
    const top = frameStack[frameStack.length - 1];
    if (top && suppressionDepth === 0) top.setIntervalCount++;
    return origSetInterval.apply(this as typeof globalThis, args);
  } as typeof setInterval;

  const origSetTimeout = g.setTimeout;
  g.setTimeout = function (this: unknown, ...args: Parameters<typeof setTimeout>): ReturnType<typeof setTimeout> {
    const top = frameStack[frameStack.length - 1];
    if (top && suppressionDepth === 0) top.setTimeoutCount++;
    return origSetTimeout.apply(this as typeof globalThis, args);
  } as typeof setTimeout;
}

/**
 * Run `fn` with leak-detector counting suspended for any
 * `addEventListener` / `setInterval` / `setTimeout` calls it makes.
 *
 * Use for framework-internal subscriptions that the runtime knows are
 * tied to element lifecycle (so they GC with the element) or to a
 * matching `removeEventListener` / `clear*` call elsewhere - in other
 * words, things the user can't possibly clean up because they don't
 * own the call site. Do NOT use to silence warnings on subscriptions
 * the user *should* be cleaning up.
 *
 * No-op outside `__DEV__`.
 */
export function suppressLeakTracking<T>(fn: () => T): T {
  if (typeof __DEV__ !== 'undefined' && !__DEV__) return fn();
  suppressionDepth++;
  try {
    return fn();
  } finally {
    suppressionDepth--;
  }
}

/**
 * Called by the effect runner before invoking the user callback.
 * Returns a frame that must be passed back to `endLeakFrame`.
 */
export function beginLeakFrame(kind: 'effect' | 'renderEffect', label: string | undefined): LeakFrame | null {
  if (typeof __DEV__ !== 'undefined' && !__DEV__) return null;
  installPatches();
  const frame: LeakFrame = {
    label,
    kind,
    addListenerCount: 0,
    setIntervalCount: 0,
    setTimeoutCount: 0,
    onCleanupCalled: false,
  };
  frameStack.push(frame);
  return frame;
}

/**
 * Called by the effect runner after the user callback returns.
 * `nodeKey` identifies the effect so repeated fires of the same leaky
 * effect don't spam the console.
 */
export function endLeakFrame(
  frame: LeakFrame | null,
  nodeKey: object,
  hasReturnedCleanup: boolean,
): void {
  if (!frame) return;
  const popped = frameStack.pop();
  if (popped !== frame) {
    // Mismatched stack — swallow, something above us unwound oddly.
    return;
  }
  if (hasReturnedCleanup || frame.onCleanupCalled) return;

  const subs =
    frame.addListenerCount + frame.setIntervalCount + frame.setTimeoutCount;
  if (subs === 0) return;
  if (reported.has(nodeKey)) return;
  reported.add(nodeKey);

  const parts: string[] = [];
  if (frame.addListenerCount) parts.push(`${frame.addListenerCount}× addEventListener`);
  if (frame.setIntervalCount) parts.push(`${frame.setIntervalCount}× setInterval`);
  if (frame.setTimeoutCount) parts.push(`${frame.setTimeoutCount}× setTimeout`);
  const who = frame.label ? `\`${frame.label}\`` : `(unlabeled ${frame.kind})`;

  // eslint-disable-next-line no-console
  console.warn(
    `[mikata] Possible subscription leak in ${frame.kind} ${who}: ${parts.join(', ')} without teardown. ` +
      `Return a cleanup function, call onCleanup(), or use use${'EventListener'}/useInterval/useTimeout helpers.`,
  );
}

/** Called by `onCleanup()` so the current frame knows cleanup was registered. */
export function notifyOnCleanupCalled(): void {
  const top = frameStack[frameStack.length - 1];
  if (top) top.onCleanupCalled = true;
}

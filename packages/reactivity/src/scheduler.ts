/**
 * Unified scheduler for reactive effects.
 *
 * Handles batching, priority ordering, and microtask-based flushing.
 * Both signals and reactive proxies notify through this scheduler.
 */

import type { ReactiveNode } from './tracking';
import { handleError, type Scope } from './scope';

export type EffectPriority = 'render' | 'user';

const renderEffects: ReactiveNode[] = [];
const userEffects: ReactiveNode[] = [];
let isFlushing = false;
let batchDepth = 0;
let microtaskQueued = false;

/**
 * Schedule a dirty node for re-execution.
 * If not currently batching or flushing, queues a microtask to flush.
 *
 * The node's own `_priority` (set when the effect was created) wins over
 * any passed priority - that's how renderEffect's render-before-user
 * ordering guarantee survives propagation through computeds and
 * selectors, where the intermediate caller doesn't know whether the
 * leaf is a render or user effect.
 */
export function scheduleDirty(
  node: ReactiveNode,
  priority: EffectPriority = 'user'
): void {
  if (!node._run) return; // Only schedule nodes with a run function (effects)
  if (node._dirty) return;

  node._dirty = true;
  const queue = (node._priority ?? priority) === 'render'
    ? renderEffects
    : userEffects;
  queue.push(node);

  if (!isFlushing && batchDepth === 0 && !microtaskQueued) {
    microtaskQueued = true;
    queueMicrotask(flush);
  }
}

/**
 * Flush all pending effects in priority order.
 * Render-priority effects run first (DOM updates), then user effects.
 *
 * An effect that throws does not stop the flush: the error is routed to
 * the nearest error handler above the effect's owner scope (see
 * `handleError`), and every other queued effect still runs. The first
 * error nobody handled is rethrown once the flush completes; any further
 * ones are rethrown from their own microtasks so none are swallowed.
 */
function flush(): void {
  if (isFlushing) return;
  isFlushing = true;
  microtaskQueued = false;
  let renderIndex = 0;
  let userIndex = 0;
  let unhandled: { error: unknown } | null = null;

  try {
    // Process all pending effects
    // New effects may be added during processing. Re-select the next
    // highest-priority item on every loop so transitive render effects
    // queued mid-flush still run before any pending user effects.
    const runCounts = __DEV__ ? new Map<ReactiveNode, number>() : null;
    let guard = 0;
    while (renderIndex < renderEffects.length || userIndex < userEffects.length) {
      if (++guard > 100000) {
        throw new Error(
          '[mikata] Circular reactive dependency detected. ' +
            'An effect is triggering itself during its own execution. ' +
            'Check for effects that write to signals they also read.'
        );
      }

      const node = renderIndex < renderEffects.length
        ? renderEffects[renderIndex++]!
        : userEffects[userIndex++]!;
      if (node._dirty) {
        node._dirty = false;
        if (__DEV__ && runCounts) {
          const count = (runCounts.get(node) ?? 0) + 1;
          runCounts.set(node, count);
          if (count > 1000) {
            throw new Error(
              '[mikata] Circular reactive dependency detected. ' +
                'The same effect re-ran more than 1000 times in one flush. ' +
                'Check for effects that write to signals they also read.',
            );
          }
          if (count === 100) {
            console.warn(
              `[mikata] Unusually high number of re-runs (${count}) for the same effect in a single flush. ` +
              `This may indicate an effect that triggers itself. ` +
              `Check for effects that write to signals they also read.`,
            );
          }
        }
        try {
          node._run?.();
        } catch (err) {
          try {
            handleError((node as { _owner?: Scope | null })._owner ?? null, err);
          } catch (rethrown) {
            if (!unhandled) unhandled = { error: rethrown };
            else queueMicrotask(() => { throw rethrown; });
          }
        }
      }
    }
  } finally {
    // Anything still queued (only possible when a circular-dependency
    // guard aborted the flush) must drop its dirty flag, or scheduleDirty
    // would treat it as already queued and never run it again.
    for (let i = renderIndex; i < renderEffects.length; i++) renderEffects[i]!._dirty = false;
    for (let i = userIndex; i < userEffects.length; i++) userEffects[i]!._dirty = false;
    renderEffects.length = 0;
    userEffects.length = 0;
    isFlushing = false;
  }

  if (unhandled) throw unhandled.error;
}

/**
 * Batch multiple mutations together. Effects are deferred until the
 * outermost batch completes, then flushed synchronously before `batch()`
 * returns, so the DOM is up to date on the next line.
 *
 * Note: mutations in the same synchronous block are already auto-batched
 * via microtask scheduling. Use batch() when code after the writes needs
 * to observe their effects immediately.
 *
 * Inside an effect that is re-running in a flush, `batch()` returns without
 * flushing: the flush in progress picks the writes up afterwards.
 *
 * Usage:
 *   batch(() => {
 *     setFirstName('John');
 *     setLastName('Doe');
 *   });
 *   // Dependent effects have run once, with both writes applied
 */
export function batch<T>(fn: () => T): T {
  batchDepth++;
  try {
    return fn();
  } finally {
    batchDepth--;
    if (
      batchDepth === 0 &&
      !isFlushing &&
      (renderEffects.length > 0 || userEffects.length > 0)
    ) {
      flush();
    }
  }
}

/**
 * Synchronously flush all pending effects instead of waiting for the
 * next microtask. Useful in tests and in imperative code that needs
 * scheduled updates applied immediately. Does nothing when called during
 * a flush, which already runs everything that is queued.
 */
export function flushSync(): void {
  flush();
}

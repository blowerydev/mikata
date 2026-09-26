import type { Ref } from '@mikata/runtime';

type RefTarget<T> = Ref<T> | ((el: T) => void) | { current: T | null } | null | undefined;

/**
 * Hand `el` to a component's `ref` prop: call it when it's a callback
 * (including `createRef()` refs, which are callable), otherwise set
 * `.current`. No-op when no ref was passed.
 */
export function assignRef<T>(ref: RefTarget<T>, el: T): void {
  if (!ref) return;
  if (typeof ref === 'function') ref(el);
  else ref.current = el;
}

/**
 * Forward an element to multiple refs / ref callbacks. Returns a callback
 * that, when attached via `ref`, populates each target in turn.
 *
 * Usage:
 *   <div ref={mergeRefs(localRef, props.ref)} />
 */
export function mergeRefs<T>(
  ...refs: (Ref<T> | ((el: T | null) => void) | null | undefined)[]
): (el: T | null) => void {
  return (el) => {
    for (const ref of refs) assignRef(ref as RefTarget<T | null>, el);
  };
}

/**
 * Props objects: merging, splitting and building them while keeping
 * getter descriptors (and so reactivity) intact.
 */

import { isReactive } from '@mikata/reactivity';

type UnionToIntersection<U> =
  (U extends unknown ? (x: U) => void : never) extends (x: infer I) => void
    ? I
    : never;

/**
 * Merge multiple props objects into a new one, preserving getter
 * descriptors. Later sources win on key collisions.
 *
 * This is the escape hatch for *programmatic* prop construction - the
 * JSX compiler already emits getters for `<Component attr={expr} />`
 * call sites, so reactivity is automatic there. The moment you build a
 * props object in user code (default-merging, forwarding, overriding in
 * a loop), plain property assignment snapshots the value and breaks
 * reactivity. `mergeProps` threads each source through
 * `Object.getOwnPropertyDescriptors` so a `get foo()` getter on any
 * source survives the merge and re-reads on access. The properties of a store or
 * `reactive()` object get one, so `<Row {...row} />` follows them too. Those that
 * are added later are not in the result.
 *
 * The result type is the intersection of the source types, so callers
 * get typed output without a trailing `as` cast. Pair with `splitProps`
 * for the inverse (extract a typed subset while keeping getters live).
 *
 * Exported under two names:
 *   - `_mergeProps` is the compiler-emitted import - keep the underscore
 *     prefix in generated code so user code and compiler output never
 *     collide in searches.
 *   - `mergeProps` is the stable user-facing name. Use this in
 *     components and app code.
 */
export function _mergeProps<Sources extends readonly object[]>(
  ...sources: Sources
): UnionToIntersection<Sources[number]> {
  const result = {} as Record<string, unknown>;
  for (const source of sources) {
    const descriptors = liveDescriptors(source);
    Object.defineProperties(result, descriptors);
  }
  return result as UnionToIntersection<Sources[number]>;
}

/** The properties of `source`, with getters for those that are tracked when they are read. */
function liveDescriptors(source: object): PropertyDescriptorMap {
  const descriptors: PropertyDescriptorMap = Object.getOwnPropertyDescriptors(source);
  if (!isReactive(source)) return descriptors;
  for (const key of Object.keys(descriptors)) {
    descriptors[key] = {
      get: () => (source as Record<string, unknown>)[key],
      enumerable: descriptors[key]!.enumerable,
      configurable: true,
    };
  }
  return descriptors;
}

export { _mergeProps as mergeProps };

/**
 * Extract a typed subset of a props object, returning `[picked, rest]`.
 * Both halves preserve getter descriptors - reactivity survives the
 * split on either side. The inverse of `mergeProps`.
 *
 * The canonical use is forwarding: pluck the keys a component handles
 * itself, spread the remainder onto the underlying element. Because
 * getters survive, downstream reads inside `renderEffect` still track
 * the upstream signals, so the component updates in place when a
 * forwarded prop changes.
 *
 * Example:
 *   function MyButton(props: ButtonProps & { extra?: string }) {
 *     const [local, rest] = splitProps(props, ['extra']);
 *     // `rest` is typed ButtonProps, `local` is { extra?: string }
 *     return <Button {...rest} data-extra={local.extra} />;
 *   }
 *
 * Keys listed but absent on `source` are not defined on `picked`, so
 * `mergeProps(defaults, picked)` doesn't get spuriously overridden by
 * undefined slots.
 */
export function splitProps<
  T extends object,
  const K extends readonly (keyof T)[],
>(
  source: T,
  keys: K,
): [Pick<T, K[number]>, Omit<T, K[number]>] {
  const picked = {} as Record<PropertyKey, unknown>;
  const rest = {} as Record<PropertyKey, unknown>;
  const pickSet = new Set<PropertyKey>(keys as readonly PropertyKey[]);
  const descriptors: PropertyDescriptorMap = liveDescriptors(source);
  for (const name of Object.keys(source)) {
    const descriptor = descriptors[name];
    if (!descriptor) continue;
    if (pickSet.has(name)) {
      Object.defineProperty(picked, name, descriptor);
    } else {
      Object.defineProperty(rest, name, descriptor);
    }
  }
  return [
    picked as Pick<T, K[number]>,
    rest as Omit<T, K[number]>,
  ];
}

/**
 * Wrap a map of `{ key: () => value }` into a props-shaped object whose
 * every property is a getter. Pass the result to a component and each
 * `props.key` access inside a `renderEffect` subscribes to the getter's
 * reactive dependencies - the component is created once and updates in
 * place as the underlying signals change.
 *
 * This is what you reach for when building props from a dynamic source
 * (a list of controls, a loader result keyed by name, etc.) rather than
 * JSX attributes. For JSX (`<Button size={x()} />`) the compiler already
 * emits getters, so you don't need this helper there.
 *
 * Example:
 *   const [size, setSize] = signal<'sm' | 'md'>('md');
 *   const props = reactiveProps({ size });      // getter-backed
 *   Button(props);                              // mount once
 *   setSize('sm');                              // Button updates in place
 */
export function reactiveProps<T extends Record<string, unknown>>(
  getters: { readonly [K in keyof T]: () => T[K] },
): T {
  const out = {} as Record<string, unknown>;
  for (const key of Object.keys(getters)) {
    Object.defineProperty(out, key, {
      // Enumerable so `_mergeProps` / `{ ...out }` still pick it up;
      // configurable so downstream helpers can redefine on top.
      get: getters[key as keyof T] as () => unknown,
      enumerable: true,
      configurable: true,
    });
  }
  return out as T;
}

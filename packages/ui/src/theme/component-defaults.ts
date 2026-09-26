import { createContext, provide, inject, mergeProps } from '@mikata/runtime';

type ComponentDefaultsMap = Record<string, Record<string, unknown>>;

const EMPTY_DEFAULTS: ComponentDefaultsMap = {};
const ComponentDefaultsContext = createContext<ComponentDefaultsMap>(EMPTY_DEFAULTS);

/**
 * Install per-component default props. ThemeProvider wires this from
 * `theme.components` - callers should generally not use it directly.
 */
export function provideComponentDefaults(defaults: ComponentDefaultsMap | undefined): void {
  provide(ComponentDefaultsContext, defaults ?? EMPTY_DEFAULTS);
}

/**
 * Read the default props for `name` from the current ThemeProvider.
 * Returns an empty object when no defaults are configured. Components
 * use `useProps` instead, which also merges the caller's props.
 */
export function useComponentDefaults<P>(name: string): Partial<P> {
  const all = inject(ComponentDefaultsContext);
  return (all[name] ?? {}) as Partial<P>;
}

/**
 * Resolve a component's props: the ThemeProvider's defaults for `name`
 * (`theme.components[name]`), overridden by the caller's props. Uses
 * `mergeProps`, so getter-backed props stay live - never spread them.
 *
 * Usage:
 *   export function Button(userProps: ButtonProps = {}) {
 *     const props = useProps('Button', userProps);
 *     ...
 *   }
 */
export function useProps<P extends object>(name: string, userProps: P): P {
  return mergeProps(useComponentDefaults<P>(name), userProps) as P;
}

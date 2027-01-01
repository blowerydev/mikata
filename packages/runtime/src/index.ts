// DOM helpers (used by compiler output)
export {
  _createElement,
  _setProp,
  _setClass,
  _setStyle,
  _setAttr,
  _insert,
  _insertNode,
  _insertText,
  _createFragment,
  _fragmentRoot,
  _spread,
  _spreads,
  _attributeValue,
  _keepSelected,
  _detached,
  _placed,
  _child,
  _nodesOf,
  _hydrateChildren,
  _ref,
  adoptElement,
} from './dom';
export { _template } from './template';
// Used by @mikata/server for spreads.
export { _svgAttributeName } from './svg-names';
export { _delegate } from './events';
export { _mergeProps } from './props';

// Public prop helpers. `mergeProps` is the user-facing alias of
// `_mergeProps`; `reactiveProps` wraps a getter map into a props object
// with getter descriptors, for programmatic prop construction outside
// JSX (where the compiler handles getters automatically). `splitProps`
// is the inverse of mergeProps - extracts a typed subset while keeping
// getters live on both halves.
export { mergeProps, reactiveProps, splitProps } from './props';

// Component model
export {
  _createComponent,
  disposeComponent,
  onMount,
  onCleanup,
  onError,
  createRef,
} from './component';
export type { Ref } from './component';

// Control flow
export { show, each, switchMatch, Dynamic } from './control-flow';
export type { ShowOptions, EachOptions } from './control-flow';

// Raw HTML insertion (sanctioned wrapper for the innerHTML JSX prop -
// pre-highlighted code, MDX output, sanitised CMS payloads).
export { RawHTML } from './raw-html';
export type { RawHTMLProps } from './raw-html';

// Prop helpers
export { createDerivedSignal } from './derived';

// Transitions
export { transition, transitionGroup } from './transition';
export type { TransitionOptions, TransitionGroupOptions } from './transition';

// Portal
export { portal } from './portal';

// Form bindings
export { model } from './model';

// Subscription hooks
export {
  useEventListener,
  useInterval,
  useTimeout,
  useSubscription,
  useResizeObserver,
  useMutationObserver,
  useIntersectionObserver,
} from './hooks';

// Context
export { createContext, provide, inject } from './context';
export type { Context } from './context';

// Error boundary
export { ErrorBoundary } from './error-boundary';

// Suspense
export { Suspense, SUSPENSE_CONTEXT_KEY } from './suspense';
export type { SuspenseProps, SuspenseBoundary } from './suspense';

// Lazy loading
export { lazy } from './lazy';
export type { LazyOptions } from './lazy';

// Render
export { render, hydrate } from './render';
export type { RenderOptions, HydrateOptions } from './render';

// Deferred-hydration helpers - usable directly or via hydrate({ defer })
export {
  whenStylesheetsReady,
  whenLoad,
  whenIdle,
  resolveDefer as _resolveDefer,
} from './defer';
export type { HydrateDeferStrategy } from './defer';

// Dev-mode error overlay
export {
  installErrorOverlay,
  uninstallErrorOverlay,
  reportOverlayError,
} from './error-overlay';

// HMR (Hot Module Replacement)
export { _registerComponent, _hotReplace } from './hmr';
// Used by @mikata/router for the root it swaps.
export { _heldRoot, _holdNode, _swapNode } from './replaced-nodes';

// DevTools
export { installDevTools } from './devtools';

// SSR env flag (read + toggle — toggle is internal, used by @mikata/server)
export { isSSR, _setSSR, _setSSRStore } from './env';

// Hydration cursor introspection (used by @mikata/server tests, advanced
// integrations, and custom compiler output).
export { isHydrating } from './hydration';
// Used by @mikata/ui for nodes its components build outside the cursor.
export {
  _replaceServerNode,
  withoutHydration as _withoutHydration,
  _clientOnly,
} from './hydration';

// JSX types
export type {
  HTMLAttributes,
  DOMEventHandlers,
  AriaAttributes,
  SVGAttributes,
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  FormHTMLAttributes,
  ImgHTMLAttributes,
  InputHTMLAttributes,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
  VideoHTMLAttributes,
  AudioHTMLAttributes,
} from './jsx';
export type { JSX } from './jsx';

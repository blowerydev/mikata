// Re-export everything from sub-packages for convenient single-import usage
// import { signal, render, createStore, show } from 'mikata';
//
// Rule: every public export of the sub-packages below is re-exported here,
// except those excluded in `__tests__/exports.test.ts`. That test fails when
// a sub-package gains a value export that is neither; type exports have to be
// kept in step by hand.

// Reactivity
export {
  signal,
  subscribe,
  isSignal,
  computed,
  reactive,
  isReactive,
  toRaw,
  effect,
  renderEffect,
  untrack,
  batch,
  on,
  createScope,
  createRoot,
  createLazyScope,
  onCleanup,
  onError,
  getCurrentScope,
  runWithOwner,
  handleError,
  createSelector,
  flushSync,
} from '@mikata/reactivity';

export type {
  Signal,
  ReadSignal,
  WriteSignal,
  SignalOptions,
  ComputedOptions,
  Scope,
  ReactiveNode,
} from '@mikata/reactivity';

// Runtime
export {
  render,
  hydrate,
  mergeProps,
  reactiveProps,
  splitProps,
  disposeComponent,
  onMount,
  createRef,
  show,
  each,
  switchMatch,
  Dynamic,
  RawHTML,
  createDerivedSignal,
  transition,
  transitionGroup,
  portal,
  model,
  useEventListener,
  useInterval,
  useTimeout,
  useSubscription,
  useResizeObserver,
  useMutationObserver,
  useIntersectionObserver,
  createContext,
  provide,
  inject,
  ErrorBoundary,
  Suspense,
  lazy,
  whenStylesheetsReady,
  whenLoad,
  whenIdle,
  installErrorOverlay,
  uninstallErrorOverlay,
  reportOverlayError,
  installDevTools,
  isSSR,
} from '@mikata/runtime';

export type {
  Context,
  Ref,
  RenderOptions,
  HydrateOptions,
  HydrateDeferStrategy,
  ShowOptions,
  EachOptions,
  RawHTMLProps,
  TransitionOptions,
  TransitionGroupOptions,
  SuspenseProps,
  SuspenseBoundary,
  LazyOptions,
  JSX,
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
} from '@mikata/runtime';

// Store
export {
  createStore,
  createQuery,
  createMutation,
  invalidateTags,
  createQueryClient,
  provideQueryClient,
  useQueryClient,
} from '@mikata/store';

export type {
  SetStoreFunction,
  QueryOptions,
  QueryResult,
  MutationOptions,
  MutationResult,
  QueryClient,
  QueryClientOptions,
  PrefetchQueryOptions,
} from '@mikata/store';

// i18n
export {
  createI18n,
  provideI18n,
  useI18n,
} from '@mikata/i18n';

export type {
  I18nOptions,
  I18nInstance,
  TranslateFunction,
  Formatters,
  TranslationKeys,
  PluralCategory,
  PluralMessages,
} from '@mikata/i18n';

// Form
export {
  createForm,
  createFieldArray,
  getPath,
  setPath,
} from '@mikata/form';

export type {
  FieldPath,
  FieldPathValue,
  FormOptions,
  FormError,
  FormErrors,
  FieldValidator,
  ValidatorObject,
  ValidatorFunction,
  ValidatorResolver,
  ValidatorSpec,
  GetInputPropsOptions,
  InputProps,
  MikataForm,
  FormScope,
  FieldArrayHandle,
  FieldArrayEntry,
} from '@mikata/form';

// Icons
export { createIcon } from '@mikata/icons';

export type {
  IconNode,
  ReadonlyIconNode,
  IconProps,
  IconAttrs,
  IconChild,
} from '@mikata/icons';

// Router
export {
  createRouter,
  createBrowserHistory,
  createHashHistory,
  createMemoryHistory,
  defineRoutes,
  joinPaths,
  normalizeBase,
  stripBase,
  searchParam,
  provideRouter,
  routeOutlet,
  Link,
  useRouter,
  useParams,
  useSearchParams,
  useGuard,
  useMatch,
  useRoute,
} from '@mikata/router';

export type {
  RouteDefinition,
  RouterOptions,
  RoutePreparation,
  ResolvedTarget,
  Router,
  MatchedRoute,
  RouteMatch,
  NavigateTarget,
  NavigateOptions,
  NavigationStatus,
  NavigationResult,
  SearchParamsOptions,
  SetSearchParams,
  RouteGuard,
  GuardResult,
  SearchParamDef,
  ScrollBehaviorOption,
  HistoryAdapter,
  HistoryLocation,
  LinkProps,
  ExtractParams,
  PathParams,
  InferSearchSchema,
} from '@mikata/router';

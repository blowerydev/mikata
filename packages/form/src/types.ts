import type { ReadSignal } from '@mikata/reactivity';

type LeafObject = Date | RegExp | Function;

type Keys1<T> = 0 extends 1 & T
  ? never
  : T extends readonly (infer U)[]
    ? `${number}` | (U extends object ? (U extends LeafObject ? never : `${number}.${Keys2<U>}`) : never)
    : T extends object
      ? string extends keyof T
        ? never
        : {
            [K in keyof T & (string | number)]: T[K] extends readonly (infer U)[]
              ? `${K}` | `${K}.${number}` | (U extends object ? (U extends LeafObject ? never : `${K}.${number}.${Keys2<U>}`) : never)
              : T[K] extends object
                ? T[K] extends LeafObject
                  ? `${K}`
                  : `${K}` | `${K}.${Keys2<T[K]>}`
                : `${K}`;
          }[keyof T & (string | number)]
      : never;

type Keys2<T> = 0 extends 1 & T
  ? never
  : T extends readonly (infer U)[]
    ? `${number}` | (U extends object ? (U extends LeafObject ? never : `${number}.${Keys3<U>}`) : never)
    : T extends object
      ? string extends keyof T
        ? never
        : {
            [K in keyof T & (string | number)]: T[K] extends readonly (infer U)[]
              ? `${K}` | `${K}.${number}` | (U extends object ? (U extends LeafObject ? never : `${K}.${number}.${Keys3<U>}`) : never)
              : T[K] extends object
                ? T[K] extends LeafObject
                  ? `${K}`
                  : `${K}` | `${K}.${Keys3<T[K]>}`
                : `${K}`;
          }[keyof T & (string | number)]
      : never;

type Keys3<T> = 0 extends 1 & T
  ? never
  : T extends readonly unknown[]
    ? `${number}`
    : T extends object
      ? string extends keyof T
        ? never
        : keyof T & (string | number)
      : never;

/**
 * Dot-separated field paths for an object shape `T` (up to 3 nested levels).
 * Includes an open `(string & {})` union member so dynamic template paths
 * like `` `items.${i}.name` `` remain assignable alongside autocomplete for
 * static paths.
 */
export type FieldPath<T> = Keys1<T> | (string & {});

/** Resolve the value type at a dotted field path `P` within `T`. */
export type FieldPathValue<T, P extends string> = string extends P
  ? unknown
  : P extends `${infer Head}.${infer Tail}`
    ? Head extends keyof T
      ? FieldPathValue<T[Head], Tail>
      : T extends readonly (infer U)[]
        ? Head extends `${number}`
          ? FieldPathValue<U, Tail>
          : unknown
        : unknown
    : P extends keyof T
      ? T[P]
      : T extends readonly (infer U)[]
        ? P extends `${number}`
          ? U
          : unknown
        : unknown;

/**
 * A form error is either a string or a DOM Node. Pass `t('errors.key')` from
 * @mikata/i18n for a translated message; it is resolved when validation runs
 * and does not follow later locale changes.
 */
export type FormError = string | Node;

/**
 * Flat map of dotted paths to errors (e.g. `{ 'address.city': 'Required' }`).
 */
export type FormErrors = Record<string, FormError>;

/**
 * A single-field validator. Receives the field's current value, the full
 * values snapshot, and the dotted path. Return `null`/`undefined` for valid,
 * or a `FormError`.
 *
 * Async: return a `Promise` to validate against remote state (e.g. a uniqueness
 * check). The form dedupes in-flight checks per path, so only the latest
 * result is applied. Async results are only used for single-field validation
 * (on change, on blur, or `validateField`); `validate()` and `onSubmit`
 * ignore them.
 */
export type FieldValidator<Values = unknown> = (
  value: unknown,
  values: Values,
  path: string
) => FormError | null | undefined | Promise<FormError | null | undefined>;

/**
 * Object-shaped validator spec mirroring the values shape. Leaves are
 * `FieldValidator`s. For arrays, pass an object spec and it will be applied to
 * every element.
 */
export type ValidatorObject<Values = unknown> = {
  [key: string]: FieldValidator<Values> | ValidatorObject<Values>;
};

/**
 * Full-values validator function - returns a flat FormErrors map.
 */
export type ValidatorFunction<Values> = (values: Values) => FormErrors;

/**
 * Resolver returned by `zodResolver`, `yupResolver`, etc. Runs a schema and
 * returns a flat FormErrors map on failure.
 */
export type ValidatorResolver<Values> = (values: Values) => FormErrors;

export type ValidatorSpec<Values> =
  | ValidatorObject<Values>
  | ValidatorFunction<Values>
  | ValidatorResolver<Values>;

export interface FormOptions<Values> {
  initialValues: Values;
  validate?: ValidatorSpec<Values>;
  /** Validate the single field on every change. Default: false. */
  validateInputOnChange?: boolean;
  /** Validate the single field on blur. Default: false. */
  validateInputOnBlur?: boolean;
  /** Clear a field's error when its value changes. Default: true. */
  clearInputErrorOnChange?: boolean;
  /** Applied by `getTransformedValues()`; `onSubmit` receives the untransformed values. */
  transformValues?: (values: Values) => unknown;
  /** Enhance the form handle - called once at creation. */
  enhance?: (form: MikataForm<Values>) => void;
  /**
   * Debounce window (ms) applied before invoking validators triggered by
   * `validateInputOnChange`. Useful when validators are async and hit the
   * network - set to 300–500 so fast typing doesn't fire a request per key.
   * Default: 0 (no debounce - validator runs on every change).
   */
  asyncDebounceMs?: number;
}

export interface GetInputPropsOptions {
  /**
   * Input binding mode:
   * - `'input'` (default): text/select inputs using `value` + `onInput`/`onChange`.
   * - `'checkbox'`: boolean toggles using `checked` + `onChange`.
   * - `'number'`: numeric inputs (`NumberInput`, `Slider`) coercing numeric strings and wiring `onValueChange`.
   * - `'value'`: custom value controls (`Slider`, `RangeSlider`, `Rating`, pickers) wiring `onValueChange` + `onChange`.
   */
  type?: 'input' | 'checkbox' | 'number' | 'value';
  /** Include the field's error in the returned props. Default: true. */
  withError?: boolean;
  /** Register a ref so onSubmit can focus the first invalid field. Default: true. */
  withFocus?: boolean;
}

export interface InputProps {
  /** The field's value (reactive getter). `any`, so the props can be spread onto a typed input. */
  value?: any;
  /** The field's boolean checked state (reactive getter) when `type: 'checkbox'`. */
  checked?: boolean;
  onChange: (eventOrValue: unknown) => void;
  onInput?: (eventOrValue: unknown) => void;
  onValueChange?: (value: any) => void;
  onBlur: (event: FocusEvent) => void;
  /**
   * Reactive error getter. Reads the current error for the bound path from the
   * form's signal, so consuming UI components can subscribe (via `effect`) and
   * update the error display when validation runs.
   */
  error?: () => FormError | null | undefined;
  ref?: (el: HTMLElement | null) => void;
}

/**
 * One item in a field array's reactive entries list. `key` is stable across
 * inserts/removes/reorders driven through the handle - use it as the iteration
 * key so focused inputs survive list mutations. `path` is the fully-qualified
 * dotted path to this item on the parent form.
 */
export interface FieldArrayEntry<T> {
  key: string;
  path: string;
  value: T;
  index: number;
}

/**
 * Handle returned by `form.fieldArray(path)`. All reads (`items`, `entries`,
 * `keys`, `length`) are reactive - subscribe in an `effect` / `each` and they
 * re-run when the underlying array changes. Mutators update the form's values
 * and the internal key array atomically.
 */
export interface FieldArrayHandle<T = unknown> {
  /** Fully-qualified dotted path this handle targets. */
  readonly path: string;
  /** Reactive length of the array. */
  length: () => number;
  /** Reactive values of the array. */
  items: () => T[];
  /** Reactive stable keys aligned with `items()`. */
  keys: () => string[];
  /** Reactive `{ key, path, value, index }` entries - convenient for `each()`. */
  entries: () => FieldArrayEntry<T>[];
  append: (item: T) => void;
  prepend: (item: T) => void;
  insert: (index: number, item: T) => void;
  remove: (index: number) => void;
  /** Move an item from `from` to `to`, shifting others. */
  move: (from: number, to: number) => void;
  /** Swap two items at `a` and `b`. Per-index errors are not migrated. */
  swap: (a: number, b: number) => void;
  /** Replace the item at `index`. Emits a new key for it. */
  replace: (index: number, item: T) => void;
  /** Remove every item. */
  clear: () => void;
}

/**
 * A scoped view of a form, rooted at a dotted path. Every method appends the
 * scope's prefix before delegating to the underlying form, so
 * `form.scope('addresses.0').getInputProps('street')` writes to
 * `addresses.0.street` on the parent form.
 *
 * Nest with `.scope(subPath)` to drill further without rebuilding strings.
 */
export interface FormScope {
  /** Fully-qualified path this scope is rooted at (dotted, no trailing `.`). */
  readonly path: string;
  getInputProps: (path: string, options?: GetInputPropsOptions) => InputProps;
  setFieldValue: (path: string, value: unknown) => void;
  getValue: (path: string) => unknown;
  /** Reactive errors whose keys fall under this scope, with the prefix stripped. */
  readonly errors: FormErrors;
  insertListItem: (path: string, item: unknown, index?: number) => void;
  removeListItem: (path: string, index: number) => void;
  reorderListItem: (path: string, range: { from: number; to: number }) => void;
  replaceListItem: (path: string, index: number, item: unknown) => void;
  fieldArray: <T = unknown>(path: string) => FieldArrayHandle<T>;
  scope: (subPath: string) => FormScope;
}

export interface MikataForm<Values> {
  // Values
  readonly values: Values;
  getValue: <P extends FieldPath<Values>>(path: P) => FieldPathValue<Values, P>;
  setValues: (values: Partial<Values> | ((prev: Values) => Values)) => void;
  setFieldValue: <P extends FieldPath<Values>>(path: P, value: FieldPathValue<Values, P>) => void;
  reset: () => void;
  initialize: (values: Values) => void;

  // Errors
  readonly errors: FormErrors;
  setErrors: (errors: FormErrors) => void;
  setFieldError: (path: FieldPath<Values>, error: FormError) => void;
  clearErrors: () => void;
  clearFieldError: (path: FieldPath<Values>) => void;

  // Status
  isValid: () => boolean;
  isDirty: (path?: FieldPath<Values>) => boolean;
  isTouched: (path?: FieldPath<Values>) => boolean;
  /** Reactive: `true` while an async `onSubmit` handler or async submit validation is running. */
  isSubmitting: ReadSignal<boolean>;
  getTouched: () => Record<string, boolean>;
  getDirty: () => Record<string, boolean>;
  resetTouched: () => void;
  resetDirty: () => void;

  // Validation
  validate: () => { hasErrors: boolean; errors: FormErrors };
  /** Run all sync and async validators and resolve once every check completes. */
  validateAsync: () => Promise<{ hasErrors: boolean; errors: FormErrors }>;
  validateField: (path: FieldPath<Values>) => { hasError: boolean; error: FormError | null };
  /**
   * Reactive: `true` when at least one async validator is pending. Pass a
   * path to narrow to a specific field.
   */
  isValidating: (path?: FieldPath<Values>) => boolean;

  // Binding
  getInputProps: (path: FieldPath<Values>, options?: GetInputPropsOptions) => InputProps;

  // Array helpers
  insertListItem: (path: FieldPath<Values>, item: unknown, index?: number) => void;
  removeListItem: (path: FieldPath<Values>, index: number) => void;
  reorderListItem: (path: FieldPath<Values>, range: { from: number; to: number }) => void;
  replaceListItem: (path: FieldPath<Values>, index: number, item: unknown) => void;
  /**
   * Bind a dynamic list at `path` to a stable-key handle. Memoized per path
   * so repeated calls share the same key state.
   */
  fieldArray: <T = unknown>(path: FieldPath<Values>) => FieldArrayHandle<T>;

  // Submit
  /**
   * Build a submit handler that runs validation first (awaiting async
   * validators when present) and tracks `isSubmitting()` for async `onValid`
   * handlers.
   */
  onSubmit: (
    onValid: (values: Values, event: Event) => void | Promise<void>,
    onInvalid?: (errors: FormErrors, event: Event) => void
  ) => (event: Event) => void;
  onReset: (handler?: (event: Event) => void) => (event: Event) => void;

  // Transform + watch
  getTransformedValues: () => unknown;
  watch: <P extends FieldPath<Values>>(
    path: P,
    callback: (value: FieldPathValue<Values, P>) => void,
  ) => () => void;

  // Scoped sub-form for nested/array fields
  scope: (path: FieldPath<Values>) => FormScope;
}

import {
  signal,
  computed,
  untrack,
  effect,
  getCurrentScope,
  type Signal,
} from '@mikata/reactivity';
import type {
  FieldArrayHandle,
  FieldPath,
  FieldPathValue,
  FormError,
  FormErrors,
  FormOptions,
  FormScope,
  GetInputPropsOptions,
  InputProps,
  MikataForm,
} from './types';
import { createFieldArray } from './field-array';
import { deepClone } from './utils/deep-clone';
import { deepEqual } from './utils/deep-equal';
import { getPath } from './utils/get-path';
import { setPath } from './utils/set-path';
import {
  isThenable,
  runValidator,
  runValidatorMaybeAsync,
  validateSingleFieldMaybeAsync,
} from './validate';

/**
 * Create a reactive form handle. Setup-once: call `createForm({...})` inside a
 * component body, store the returned handle, and use it for the component's
 * lifetime. `form.values` and `form.errors` are each backed by one signal, so
 * an effect that reads either re-runs when any field changes. Use
 * `form.watch(path, callback)` to react to a single field.
 */
export function createForm<Values extends object>(
  options: FormOptions<Values>
): MikataForm<Values> {
  const {
    initialValues,
    validate: validatorSpec,
    validateInputOnChange = false,
    validateInputOnBlur = false,
    clearInputErrorOnChange = true,
    transformValues,
    enhance,
    asyncDebounceMs = 0,
  } = options;

  const [initialSnapshot, setInitialSnapshot] = signal<Values>(deepClone(initialValues));
  const [valuesSignal, setValuesSignal] = signal<Values>(deepClone(initialValues));
  const [errorsSignal, setErrorsSignal] = signal<FormErrors>({});
  const [touchedSignal, setTouchedSignal] = signal<Record<string, boolean>>({});
  const [validatingSignal, setValidatingSignal] = signal<Record<string, boolean>>({});
  const [isSubmitting, setIsSubmitting] = signal(false);
  // Per-path monotonic token - every new async run increments it, stale
  // resolutions compare their captured token against the current and bail if
  // they've been superseded.
  const validationTokens = new Map<string, number>();
  const debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
  // Field refs for focusing the first invalid field on submit failure.
  const fieldRefs = new Map<string, HTMLElement>();
  // Per-path signals for fine-grained field reads so typing into one field
  // doesn't notify inputs bound to unrelated fields.
  const fieldSignals = new Map<string, Signal<unknown>>();
  let hasNestedFieldPaths = false;
  // Per-path error & touched signals so setting/clearing one field's error or
  // touched flag doesn't fan out to every other field in the form.
  const errorSignals = new Map<string, Signal<FormError | undefined>>();
  const touchedSignals = new Map<string, Signal<boolean>>();
  // Incremental top-level dirty tracking: `isDirty()` stays O(1) on keystrokes
  // instead of recursively deep-comparing the entire form object every time.
  const dirtyRootKeys = new Set<string>();
  const [isDirtySignal, setIsDirtySignal] = signal(false);
  // Memoized field-array handles per path so repeated calls share key state.
  const fieldArrays = new Map<string, FieldArrayHandle<any>>();

  // Clean up any pending debounce timers and cancel in-flight async
  // validations when the owning component/scope disposes.
  getCurrentScope()?.addCleanup(() => {
    for (const timer of debounceTimers.values()) clearTimeout(timer);
    debounceTimers.clear();
    for (const [path, token] of validationTokens) {
      validationTokens.set(path, token + 1);
    }
  });

  function getFieldSignal(path: string): Signal<unknown> {
    let entry = fieldSignals.get(path);
    if (!entry) {
      if (path.indexOf('.') >= 0) hasNestedFieldPaths = true;
      entry = signal<unknown>(getPath(untrack(valuesSignal), path));
      fieldSignals.set(path, entry);
    }
    return entry;
  }

  function getErrorSignal(path: string): Signal<FormError | undefined> {
    let entry = errorSignals.get(path);
    if (!entry) {
      entry = signal<FormError | undefined>(untrack(errorsSignal)[path]);
      errorSignals.set(path, entry);
    }
    return entry;
  }

  function getTouchedSignal(path: string): Signal<boolean> {
    let entry = touchedSignals.get(path);
    if (!entry) {
      entry = signal<boolean>(!!untrack(touchedSignal)[path]);
      touchedSignals.set(path, entry);
    }
    return entry;
  }

  function pathsOverlap(a: string, b: string): boolean {
    return a === b || a.startsWith(b + '.') || b.startsWith(a + '.');
  }

  function syncDirtyForRootKey(init: Values, cur: Values, rootKey: string): void {
    const initHas = Object.prototype.hasOwnProperty.call(init, rootKey);
    const curHas = Object.prototype.hasOwnProperty.call(cur, rootKey);
    const equal =
      initHas === curHas &&
      deepEqual(
        (init as Record<string, unknown>)[rootKey],
        (cur as Record<string, unknown>)[rootKey],
      );
    if (equal) dirtyRootKeys.delete(rootKey);
    else dirtyRootKeys.add(rootKey);
    setIsDirtySignal(dirtyRootKeys.size > 0);
  }

  function recomputeAllDirty(init: Values, cur: Values): void {
    dirtyRootKeys.clear();
    const initRec = init as Record<string, unknown>;
    const curRec = cur as Record<string, unknown>;
    for (const k of Object.keys(initRec)) {
      if (
        !Object.prototype.hasOwnProperty.call(curRec, k) ||
        !deepEqual(initRec[k], curRec[k])
      ) {
        dirtyRootKeys.add(k);
      }
    }
    for (const k of Object.keys(curRec)) {
      if (!Object.prototype.hasOwnProperty.call(initRec, k)) {
        dirtyRootKeys.add(k);
      }
    }
    setIsDirtySignal(dirtyRootKeys.size > 0);
  }

  function writeValues(next: Values, changedPath?: string): void {
    setValuesSignal(() => next);
    const init = untrack(initialSnapshot);
    if (changedPath !== undefined) {
      const dot = changedPath.indexOf('.');
      const rootKey = dot >= 0 ? changedPath.slice(0, dot) : changedPath;
      syncDirtyForRootKey(init, next, rootKey);
      if (!hasNestedFieldPaths && dot < 0) {
        const entry = fieldSignals.get(changedPath);
        if (entry) {
          const nextVal = (next as Record<string, unknown>)[changedPath];
          entry[1](() => nextVal);
        }
        return;
      }
    } else {
      recomputeAllDirty(init, next);
    }

    for (const [path, [, setField]] of fieldSignals) {
      if (changedPath === undefined || pathsOverlap(path, changedPath)) {
        const nextVal = getPath(next, path);
        setField(() => nextVal);
      }
    }
  }

  function writeErrors(next: FormErrors, changedPath?: string): void {
    setErrorsSignal(next);
    if (changedPath !== undefined) {
      const entry = errorSignals.get(changedPath);
      if (entry) entry[1](() => next[changedPath]);
      return;
    }
    for (const [path, [, setErr]] of errorSignals) {
      const nextErr = next[path];
      setErr(() => nextErr);
    }
  }

  function writeTouched(next: Record<string, boolean>, changedPath?: string): void {
    setTouchedSignal(next);
    if (changedPath !== undefined) {
      const entry = touchedSignals.get(changedPath);
      if (entry) entry[1](!!next[changedPath]);
      return;
    }
    for (const [path, [, setTouched]] of touchedSignals) {
      setTouched(!!next[path]);
    }
  }

  const isValidComputed = computed(() => Object.keys(errorsSignal()).length === 0);

  function getValue<P extends FieldPath<Values>>(path: P): FieldPathValue<Values, P> {
    return getFieldSignal(path)[0]() as FieldPathValue<Values, P>;
  }

  function setPathValidating(path: string, pending: boolean): void {
    const cur = validatingSignal();
    const already = !!cur[path];
    if (already === pending) return;
    const next = { ...cur };
    if (pending) next[path] = true;
    else delete next[path];
    setValidatingSignal(next);
  }

  function runFieldValidation(path: string): void {
    const raw = validateSingleFieldMaybeAsync(validatorSpec, valuesSignal(), path);
    if (isThenable(raw)) {
      const token = (validationTokens.get(path) ?? 0) + 1;
      validationTokens.set(path, token);
      setPathValidating(path, true);
      raw.then(
        (result) => {
          if (validationTokens.get(path) !== token) return;
          if (result) setFieldError(path, result as FormError);
          else clearFieldError(path);
          setPathValidating(path, false);
        },
        (err) => {
          if (validationTokens.get(path) !== token) return;
          setPathValidating(path, false);
          // Surface unexpected rejections; users who want to swallow should
          // catch inside the validator itself.
          if (typeof console !== 'undefined') {
            console.error(`[mikata/form] async validator for "${path}" rejected:`, err);
          }
        },
      );
    } else {
      // This result is newer than any async one still pending.
      validationTokens.set(path, (validationTokens.get(path) ?? 0) + 1);
      setPathValidating(path, false);
      if (raw) setFieldError(path, raw);
      // `undefined`: nothing validates this path, so its error isn't ours to clear.
      else if (raw === null) clearFieldError(path);
    }
  }

  function scheduleFieldValidation(path: string): void {
    if (asyncDebounceMs > 0) {
      const prev = debounceTimers.get(path);
      if (prev) clearTimeout(prev);
      // Bump the token pre-emptively so any in-flight run whose timer has
      // already fired discards its result when the debounced call lands.
      validationTokens.set(path, (validationTokens.get(path) ?? 0) + 1);
      const timer = setTimeout(() => {
        debounceTimers.delete(path);
        runFieldValidation(path);
      }, asyncDebounceMs);
      debounceTimers.set(path, timer);
    } else {
      runFieldValidation(path);
    }
  }

  function setFieldValue<P extends FieldPath<Values>>(
    path: P,
    value: FieldPathValue<Values, P>,
  ): void {
    writeValues(setPath(untrack(valuesSignal), path, value), path);
    if (clearInputErrorOnChange) clearFieldError(path);
    if (validateInputOnChange) {
      scheduleFieldValidation(path);
    }
  }

  function setValues(next: Partial<Values> | ((prev: Values) => Values)): void {
    const current = untrack(valuesSignal);
    const updated = typeof next === 'function'
      ? next(current)
      : ({ ...current, ...next } as Values);
    writeValues(updated);
  }

  function reset(): void {
    writeValues(deepClone(untrack(initialSnapshot)));
    writeErrors({});
    writeTouched({});
  }

  function initialize(values: Values): void {
    const cloned = deepClone(values);
    setInitialSnapshot(() => cloned);
    writeValues(deepClone(cloned));
    writeErrors({});
    writeTouched({});
  }

  function setErrors(errors: FormErrors): void {
    writeErrors({ ...errors });
  }

  function setFieldError(path: string, error: FormError): void {
    const cur = untrack(errorsSignal);
    if (Object.is(cur[path], error)) return;
    writeErrors({ ...cur, [path]: error }, path);
  }

  function clearErrors(): void {
    writeErrors({});
  }

  function clearFieldError(path: string): void {
    const cur = untrack(errorsSignal);
    if (!(path in cur)) return;
    const next = { ...cur };
    delete next[path];
    writeErrors(next, path);
  }

  function validate(): { hasErrors: boolean; errors: FormErrors } {
    const errors = runValidator(validatorSpec, untrack(valuesSignal));
    writeErrors(errors);
    return { hasErrors: Object.keys(errors).length > 0, errors };
  }

  async function validateAsync(): Promise<{ hasErrors: boolean; errors: FormErrors }> {
    const errors = await runValidatorMaybeAsync(validatorSpec, untrack(valuesSignal));
    writeErrors(errors);
    return { hasErrors: Object.keys(errors).length > 0, errors };
  }

  function validateField(path: string): { hasError: boolean; error: FormError | null } {
    const raw = validateSingleFieldMaybeAsync(validatorSpec, valuesSignal(), path);
    if (isThenable(raw)) {
      // Kick off the async path so the result lands eventually.
      runFieldValidation(path);
      // Return the current known state; the async result will update errors
      // when it resolves.
      const existing = untrack(errorsSignal)[path] ?? null;
      return { hasError: !!existing, error: (existing as FormError) ?? null };
    }
    if (raw) {
      setFieldError(path, raw);
      return { hasError: true, error: raw };
    }
    clearFieldError(path);
    return { hasError: false, error: null };
  }

  function isValidating(path?: string): boolean {
    const map = validatingSignal();
    if (path == null) return Object.keys(map).length > 0;
    return !!map[path];
  }

  function isDirty(path?: FieldPath<Values>): boolean {
    if (path == null) return isDirtySignal();
    return !deepEqual(getPath(initialSnapshot(), path), getFieldSignal(path)[0]());
  }

  function isTouched(path?: string): boolean {
    if (path != null) return getTouchedSignal(path)[0]();
    const t = touchedSignal();
    return Object.values(t).some(Boolean);
  }

  function getTouched(): Record<string, boolean> {
    return { ...touchedSignal() };
  }

  function getDirty(): Record<string, boolean> {
    const init = initialSnapshot();
    const cur = valuesSignal();
    const result: Record<string, boolean> = {};
    walkDirty(init, cur, '', result);
    return result;
  }

  function resetTouched(): void {
    writeTouched({});
  }

  function resetDirty(): void {
    const snap = deepClone(untrack(valuesSignal));
    setInitialSnapshot(() => snap);
    dirtyRootKeys.clear();
    setIsDirtySignal(false);
  }

  function markTouched(path: string): void {
    const cur = untrack(touchedSignal);
    if (cur[path]) return;
    writeTouched({ ...cur, [path]: true }, path);
  }

  function getInputProps(path: string, opts: GetInputPropsOptions = {}): InputProps {
    const type = opts.type ?? 'input';
    const withError = opts.withError ?? true;
    const withFocus = opts.withFocus ?? true;

    const onChange = (eventOrValue: unknown): void => {
      let nextValue: unknown;
      if (
        eventOrValue != null &&
        typeof eventOrValue === 'object' &&
        'target' in eventOrValue
      ) {
        const target = (eventOrValue as { target: HTMLInputElement }).target;
        if (type === 'checkbox') {
          nextValue = target.checked;
        } else if (type === 'number') {
          const raw = target.value.trim();
          nextValue = raw === '' ? undefined : Number.isFinite(Number(raw)) ? Number(raw) : raw;
        } else {
          nextValue = target.value;
        }
      } else {
        nextValue = eventOrValue;
      }
      setFieldValue(path as string as FieldPath<Values>, nextValue as never);
    };

    const onBlur = (): void => {
      markTouched(path);
      if (validateInputOnBlur) {
        // Blur bypasses debounce - commit-time signals should feel immediate.
        runFieldValidation(path);
      }
    };

    const props: InputProps = {
      onChange,
      onBlur,
    };

    if (type === 'checkbox') {
      // Enumerable getter so compiled JSX (`_mergeProps`) and Mikata UI
      // `renderEffect`s reactively update on `reset()`, `setFieldValue()`, etc.
      Object.defineProperty(props, 'checked', {
        enumerable: true,
        configurable: true,
        get: () => !!getFieldSignal(path)[0](),
      });
    } else {
      Object.defineProperty(props, 'value', {
        enumerable: true,
        configurable: true,
        get: () => getFieldSignal(path)[0](),
      });
      // Mikata UI inputs use `onInput` for live updates (following DOM
      // conventions); `onChange` fires on blur. Emit both so the spread works
      // whether the target treats onChange as input (React-style) or change.
      if (type === 'input') {
        props.onInput = onChange;
      } else {
        props.onValueChange = (val: unknown) =>
          setFieldValue(path as string as FieldPath<Values>, val as never);
      }
    }

    if (withError) {
      props.error = getErrorSignal(path)[0];
    }

    if (withFocus) {
      props.ref = (el: HTMLElement | null) => {
        if (el) fieldRefs.set(path, el);
        else fieldRefs.delete(path);
      };
    }

    return props;
  }

  // ── Array helpers ────────────────────────────────
  function insertListItem(path: string, item: unknown, index?: number): void {
    const current = untrack(valuesSignal);
    const list = (getPath(current, path) as unknown[] | undefined) ?? [];
    const next = list.slice();
    if (index == null || index >= next.length) next.push(item);
    else next.splice(index, 0, item);
    writeValues(setPath(current, path, next), path);
  }

  function removeListItem(path: string, index: number): void {
    const current = untrack(valuesSignal);
    const list = (getPath(current, path) as unknown[] | undefined) ?? [];
    const next = list.slice();
    next.splice(index, 1);
    writeValues(setPath(current, path, next), path);
    // Shift errors/touched for following indices.
    shiftPathMap(path, index, -1, untrack(errorsSignal), writeErrors);
    shiftPathMap(path, index, -1, untrack(touchedSignal), writeTouched);
  }

  function reorderListItem(path: string, { from, to }: { from: number; to: number }): void {
    const current = untrack(valuesSignal);
    const list = (getPath(current, path) as unknown[] | undefined) ?? [];
    if (from === to) return;
    const next = list.slice();
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    writeValues(setPath(current, path, next), path);
  }

  function replaceListItem(path: string, index: number, item: unknown): void {
    const current = untrack(valuesSignal);
    const list = (getPath(current, path) as unknown[] | undefined) ?? [];
    const next = list.slice();
    next[index] = item;
    writeValues(setPath(current, path, next), path);
  }

  function getOrCreateFieldArray<T = unknown>(path: string): FieldArrayHandle<T> {
    let handle = fieldArrays.get(path);
    if (!handle) {
      handle = createFieldArray<T, Values>(form, path);
      fieldArrays.set(path, handle);
    }
    return handle as FieldArrayHandle<T>;
  }

  function finishSubmitValidation(
    errors: FormErrors,
    event: Event,
    onValid: (values: Values, event: Event) => void | Promise<void>,
    onInvalid?: (errors: FormErrors, event: Event) => void,
  ): void {
    writeErrors(errors);
    if (Object.keys(errors).length > 0) {
      // Mark all errored fields as touched so error UI shows immediately.
      writeTouched({
        ...untrack(touchedSignal),
        ...Object.fromEntries(Object.keys(errors).map((k) => [k, true])),
      });
      // Focus the first invalid field that registered a ref.
      for (const key of Object.keys(errors)) {
        const el = fieldRefs.get(key);
        if (el) {
          const focusable = findFocusable(el);
          focusable?.focus();
          break;
        }
      }
      setIsSubmitting(false);
      onInvalid?.(errors, event);
      return;
    }
    const maybePromise = onValid(untrack(() => valuesSignal()), event);
    if (isThenable(maybePromise)) {
      setIsSubmitting(true);
      Promise.resolve(maybePromise).finally(() => setIsSubmitting(false));
    } else {
      setIsSubmitting(false);
    }
  }

  // ── Submit / reset ───────────────────────────────
  function onSubmit(
    onValid: (values: Values, event: Event) => void | Promise<void>,
    onInvalid?: (errors: FormErrors, event: Event) => void
  ): (event: Event) => void {
    return (event: Event) => {
      event.preventDefault();
      const result = runValidatorMaybeAsync(validatorSpec, untrack(valuesSignal));
      if (isThenable(result)) {
        setIsSubmitting(true);
        Promise.resolve(result).then(
          (errors) => finishSubmitValidation(errors, event, onValid, onInvalid),
          (err) => {
            setIsSubmitting(false);
            if (typeof console !== 'undefined') {
              console.error('[mikata/form] async submit validation rejected:', err);
            }
          },
        );
        return;
      }
      finishSubmitValidation(result, event, onValid, onInvalid);
    };
  }

  function onReset(handler?: (event: Event) => void): (event: Event) => void {
    return (event: Event) => {
      event.preventDefault();
      reset();
      handler?.(event);
    };
  }

  function getTransformedValues(): unknown {
    return transformValues ? transformValues(valuesSignal()) : valuesSignal();
  }

  /**
   * Call `callback` when the value at `path` changes (deep comparison).
   * Returns an unsubscribe function.
   */
  function watch<P extends FieldPath<Values>>(
    path: P,
    callback: (value: FieldPathValue<Values, P>) => void,
  ): () => void {
    const [readField] = getFieldSignal(path);
    let last = untrack(readField);
    let primed = false;
    const dispose = effect(() => {
      const cur = readField();
      if (!primed) {
        primed = true;
        last = cur;
        return;
      }
      if (!deepEqual(cur, last)) {
        last = cur;
        callback(cur as FieldPathValue<Values, P>);
      }
    });
    return dispose as unknown as () => void;
  }

  function scope(scopePath: string): FormScope {
    const prefix = scopePath ? `${scopePath}.` : '';
    const join = (sub: string): string =>
      sub ? (prefix ? `${prefix}${sub}` : sub) : scopePath;

    return {
      path: scopePath,
      getInputProps: (path, opts) => getInputProps(join(path) as FieldPath<Values>, opts),
      setFieldValue: (path, value) =>
        setFieldValue(join(path) as FieldPath<Values>, value as never),
      getValue: (path) => getValue(join(path) as FieldPath<Values>),
      get errors(): FormErrors {
        const all = errorsSignal();
        if (!prefix) return { ...all };
        const result: FormErrors = {};
        for (const key of Object.keys(all)) {
          if (key === scopePath) {
            result[''] = all[key];
          } else if (key.startsWith(prefix)) {
            result[key.slice(prefix.length)] = all[key];
          }
        }
        return result;
      },
      insertListItem: (path, item, index) => insertListItem(join(path), item, index),
      removeListItem: (path, index) => removeListItem(join(path), index),
      reorderListItem: (path, range) => reorderListItem(join(path), range),
      replaceListItem: (path, index, item) => replaceListItem(join(path), index, item),
      fieldArray: <T = unknown>(path: string): FieldArrayHandle<T> =>
        getOrCreateFieldArray<T>(join(path)),
      scope: (subPath) => scope(scopePath ? `${scopePath}.${subPath}` : subPath),
    };
  }

  const form: MikataForm<Values> = {
    get values() {
      return valuesSignal();
    },
    getValue,
    setValues,
    setFieldValue,
    reset,
    initialize,
    get errors() {
      return errorsSignal();
    },
    setErrors,
    setFieldError,
    clearErrors,
    clearFieldError,
    isValid: () => isValidComputed(),
    isDirty,
    isTouched,
    isSubmitting,
    getTouched,
    getDirty,
    resetTouched,
    resetDirty,
    validate,
    validateAsync,
    validateField,
    isValidating,
    getInputProps,
    insertListItem,
    removeListItem,
    reorderListItem,
    replaceListItem,
    fieldArray: <T = unknown>(path: FieldPath<Values>): FieldArrayHandle<T> =>
      getOrCreateFieldArray<T>(path),
    onSubmit,
    onReset,
    getTransformedValues,
    watch,
    scope,
  };

  enhance?.(form);
  return form;
}

function walkDirty(
  init: unknown,
  cur: unknown,
  path: string,
  out: Record<string, boolean>
): void {
  if (deepEqual(init, cur)) return;
  if (
    init == null ||
    cur == null ||
    typeof init !== 'object' ||
    typeof cur !== 'object' ||
    Array.isArray(init) !== Array.isArray(cur)
  ) {
    if (path) out[path] = true;
    return;
  }
  const keys = new Set([...Object.keys(init as object), ...Object.keys(cur as object)]);
  for (const k of keys) {
    const child = path ? `${path}.${k}` : k;
    walkDirty(
      (init as Record<string, unknown>)[k],
      (cur as Record<string, unknown>)[k],
      child,
      out
    );
  }
}

function shiftPathMap<T>(
  prefix: string,
  fromIndex: number,
  delta: number,
  source: Record<string, T>,
  write: (next: Record<string, T>) => void
): void {
  const result: Record<string, T> = {};
  const rx = new RegExp(`^${escapeRegex(prefix)}\\.(\\d+)(\\..*)?$`);
  let changed = false;
  for (const key of Object.keys(source)) {
    const m = key.match(rx);
    if (!m) {
      result[key] = source[key];
      continue;
    }
    const idx = Number(m[1]);
    const rest = m[2] ?? '';
    if (idx < fromIndex) {
      result[key] = source[key];
    } else if (idx === fromIndex && delta < 0) {
      changed = true;
      // dropped
    } else {
      const newKey = `${prefix}.${idx + delta}${rest}`;
      result[newKey] = source[key];
      if (newKey !== key) changed = true;
    }
  }
  if (changed) write(result);
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function findFocusable(root: HTMLElement): HTMLElement | null {
  const selector =
    'input, textarea, select, button, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
  if (root.matches(selector)) return root;
  return root.querySelector(selector) as HTMLElement | null;
}

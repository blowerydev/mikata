import { renderEffect } from '@mikata/reactivity';

/**
 * Whether a field's `error` prop holds an error. Errors may be given as a
 * function (`() => t('errors.required')`) so they re-render on locale
 * change; that function is called to see what it currently returns.
 */
export function hasError(err: unknown): boolean {
  if (err == null || err === false || err === '') return false;
  if (typeof err === 'function') {
    const v = (err as () => unknown)();
    return v != null && v !== false && v !== '';
  }
  return true;
}

/** Mirror `props.required` onto `aria-required`. */
export function bindAriaRequired(el: Element, props: { required?: boolean }): void {
  renderEffect(() => {
    if (props.required) el.setAttribute('aria-required', 'true');
    else el.removeAttribute('aria-required');
  });
}

/** Mirror `props.error` onto `aria-invalid`. */
export function bindAriaInvalid(el: Element, props: { error?: unknown }): void {
  renderEffect(() => {
    if (hasError(props.error)) el.setAttribute('aria-invalid', 'true');
    else el.removeAttribute('aria-invalid');
  });
}

/**
 * Point `aria-describedby` at the description and error elements that
 * `InputWrapper` renders as `${id}-description` / `${id}-error`.
 */
export function bindAriaDescribedBy(
  el: Element,
  id: string,
  props: { description?: unknown; error?: unknown },
): void {
  renderEffect(() => {
    const parts: string[] = [];
    if (props.description) parts.push(`${id}-description`);
    if (hasError(props.error)) parts.push(`${id}-error`);
    if (parts.length) el.setAttribute('aria-describedby', parts.join(' '));
    else el.removeAttribute('aria-describedby');
  });
}

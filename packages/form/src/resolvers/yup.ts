import type { FormErrors, ValidatorResolver } from '../types';

export interface YupLike {
  validateSync: (value: unknown, options?: { abortEarly?: boolean }) => unknown;
}

export interface YupError {
  inner: { path?: string; message: string; type?: string }[];
  path?: string;
  message: string;
}

export interface YupResolverOptions {
  messages?: (err: { path?: string; message: string; type?: string }) => string | Node | null | undefined;
}

/**
 * Yup resolver. Maps validation errors to a flat `FormErrors` map keyed by
 * dotted path, keeping the first error per path. Errors about the whole object
 * are keyed by `''`. Runs `validateSync`, so schemas with async tests are not
 * supported: Yup throws for those, and so does this resolver. Return `null` from `messages` to keep
 * Yup's message.
 */
export function yupResolver<Values>(
  schema: YupLike,
  options: YupResolverOptions = {}
): ValidatorResolver<Values> {
  return (values: Values) => {
    try {
      schema.validateSync(values, { abortEarly: false });
      return {};
    } catch (e) {
      // Only a ValidationError has `inner`. Treating anything else as "no
      // errors" would let the form submit unvalidated.
      if (!Array.isArray((e as Partial<YupError> | null)?.inner)) throw e;
      const err = e as YupError;
      const errors: FormErrors = {};
      const list = err.inner.length > 0 ? err.inner : [err];
      for (const item of list) {
        const key = toDottedPath(item.path ?? '');
        if (!(key in errors)) {
          const translated = options.messages?.(item);
          errors[key] = translated != null ? translated : item.message;
        }
      }
      return errors;
    }
  };
}

/** Yup writes `friends[0].name` and `["odd.key"]`; forms use `friends.0.name`. */
function toDottedPath(path: string): string {
  return path.replace(/\["?([^\]"]*)"?\]/g, '.$1').replace(/^\./, '');
}

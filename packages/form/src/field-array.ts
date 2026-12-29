import { batch } from '@mikata/reactivity';
import type { MikataForm, FieldArrayHandle, FieldArrayEntry } from './types';
import { getPath } from './utils/get-path';

let counter = 0;
const makeKey = (): string => `fa_${++counter}`;

/**
 * Create a reactive field-array handle bound to a path on a form. Tracks a
 * stable key per item so each-iteration in the UI does not rebuild focused
 * inputs when items are inserted, removed, or reordered.
 *
 * Mutators update the key array and the form values inside the same `batch()`
 * so subscribers (`each(arr.entries, ...)`) observe the updated keys and
 * items atomically when the batch flushes.
 */
export function createFieldArray<T = unknown, Values extends object = object>(
  form: MikataForm<Values>,
  path: string
): FieldArrayHandle<T> {
  const keys: string[] = [];

  function currentList(): T[] {
    return ((form.getValue(path as never) as T[] | undefined) ?? []);
  }

  function ensureKeys(len: number): void {
    if (keys.length > len) keys.length = len;
    while (keys.length < len) keys.push(makeKey());
  }

  function length(): number {
    return currentList().length;
  }

  function items(): T[] {
    return currentList();
  }

  function keysSnapshot(): string[] {
    const list = currentList();
    ensureKeys(list.length);
    return keys.slice();
  }

  function entries(): FieldArrayEntry<T>[] {
    const list = currentList();
    ensureKeys(list.length);
    const out: FieldArrayEntry<T>[] = new Array(list.length);
    for (let i = 0; i < list.length; i++) {
      out[i] = {
        key: keys[i],
        path: `${path}.${i}`,
        value: list[i],
        index: i,
      };
    }
    return out;
  }

  function append(item: T): void {
    batch(() => {
      const len = ((getPath(form.values as unknown as object, path) as T[] | undefined) ?? []).length;
      ensureKeys(len);
      keys.push(makeKey());
      form.insertListItem(path as never, item);
    });
  }

  function prepend(item: T): void {
    batch(() => {
      const len = ((getPath(form.values as unknown as object, path) as T[] | undefined) ?? []).length;
      ensureKeys(len);
      keys.unshift(makeKey());
      form.insertListItem(path as never, item, 0);
    });
  }

  function insert(index: number, item: T): void {
    batch(() => {
      const len = ((getPath(form.values as unknown as object, path) as T[] | undefined) ?? []).length;
      const i = Math.max(0, Math.min(index, len));
      ensureKeys(len);
      keys.splice(i, 0, makeKey());
      form.insertListItem(path as never, item, i);
    });
  }

  function remove(index: number): void {
    batch(() => {
      const len = ((getPath(form.values as unknown as object, path) as T[] | undefined) ?? []).length;
      if (index < 0 || index >= len) return;
      ensureKeys(len);
      keys.splice(index, 1);
      form.removeListItem(path as never, index);
    });
  }

  function move(from: number, to: number): void {
    batch(() => {
      const len = ((getPath(form.values as unknown as object, path) as T[] | undefined) ?? []).length;
      if (from === to) return;
      if (from < 0 || from >= len || to < 0 || to >= len) return;
      ensureKeys(len);
      const [k] = keys.splice(from, 1);
      keys.splice(to, 0, k);
      form.reorderListItem(path as never, { from, to });
    });
  }

  function swap(a: number, b: number): void {
    batch(() => {
      const list = ((getPath(form.values as unknown as object, path) as T[] | undefined) ?? []).slice();
      if (a === b) return;
      if (a < 0 || a >= list.length || b < 0 || b >= list.length) return;
      ensureKeys(list.length);
      const kt = keys[a];
      keys[a] = keys[b];
      keys[b] = kt;
      const tmp = list[a];
      list[a] = list[b];
      list[b] = tmp;
      form.setFieldValue(path as never, list as never);
    });
  }

  function replace(index: number, item: T): void {
    batch(() => {
      const len = ((getPath(form.values as unknown as object, path) as T[] | undefined) ?? []).length;
      ensureKeys(len);
      if (index >= 0 && index < keys.length) keys[index] = makeKey();
      form.replaceListItem(path as never, index, item);
    });
  }

  function clear(): void {
    batch(() => {
      keys.length = 0;
      form.setFieldValue(path as never, [] as never);
    });
  }

  return {
    path,
    length,
    items,
    keys: keysSnapshot,
    entries,
    append,
    prepend,
    insert,
    remove,
    move,
    swap,
    replace,
    clear,
  };
}

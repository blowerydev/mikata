import { describe, it, expect, vi } from 'vitest';
import { createScope, effect, flushSync } from '@mikata/reactivity';
import { createForm } from '../src/create-form';

describe('createForm - values', () => {
  it('starts with a deep clone of initialValues', () => {
    const initial = { a: { b: 1 }, items: [{ n: 1 }] };
    const form = createForm({ initialValues: initial });
    expect(form.values).toEqual(initial);
    expect(form.values).not.toBe(initial);
  });

  it('setFieldValue updates nested paths', () => {
    const form = createForm({ initialValues: { a: { b: 1 } } });
    form.setFieldValue('a.b', 42);
    expect(form.getValue('a.b')).toBe(42);
  });

  it('setValues merges top-level', () => {
    const form = createForm({ initialValues: { a: 1, b: 2 } });
    form.setValues({ a: 10 });
    expect(form.values).toEqual({ a: 10, b: 2 });
  });

  it('setValues accepts an updater function', () => {
    const form = createForm({ initialValues: { count: 0 } });
    form.setValues((prev) => ({ count: prev.count + 1 }));
    expect(form.getValue('count')).toBe(1);
  });

  it('reset restores initialValues and clears errors', () => {
    const form = createForm({ initialValues: { a: 1 } });
    form.setFieldValue('a', 5);
    form.setFieldError('a', 'bad');
    form.reset();
    expect(form.getValue('a')).toBe(1);
    expect(form.errors).toEqual({});
  });

  it('initialize replaces the initial snapshot', () => {
    const form = createForm({ initialValues: { a: 1 } });
    form.setFieldValue('a', 9);
    expect(form.isDirty()).toBe(true);
    form.initialize({ a: 9 });
    expect(form.isDirty()).toBe(false);
  });
});

describe('createForm - errors', () => {
  it('setFieldError / clearFieldError round-trip', () => {
    const form = createForm({ initialValues: { a: 1 } });
    form.setFieldError('a', 'bad');
    expect(form.errors.a).toBe('bad');
    form.clearFieldError('a');
    expect(form.errors.a).toBeUndefined();
  });

  it('clearInputErrorOnChange clears error when value changes', () => {
    const form = createForm({ initialValues: { a: 1 }, clearInputErrorOnChange: true });
    form.setFieldError('a', 'bad');
    form.setFieldValue('a', 2);
    expect(form.errors.a).toBeUndefined();
  });

  it('clearInputErrorOnChange: false preserves error', () => {
    const form = createForm({ initialValues: { a: 1 }, clearInputErrorOnChange: false });
    form.setFieldError('a', 'bad');
    form.setFieldValue('a', 2);
    expect(form.errors.a).toBe('bad');
  });
});

describe('createForm - validation', () => {
  it('runs object spec and returns errors', () => {
    const form = createForm({
      initialValues: { email: '', password: '' },
      validate: {
        email: (v) => (v ? null : 'Required'),
        password: (v) => ((v as string).length < 8 ? 'Too short' : null),
      },
    });
    const { hasErrors, errors } = form.validate();
    expect(hasErrors).toBe(true);
    expect(errors.email).toBe('Required');
    expect(errors.password).toBe('Too short');
  });

  it('runs function spec', () => {
    const form = createForm({
      initialValues: { a: 0 },
      validate: (values) => (values.a < 10 ? { a: 'Too small' } : {}),
    });
    expect(form.validate().errors.a).toBe('Too small');
  });

  it('validates array element specs', () => {
    const form = createForm({
      initialValues: { items: [{ n: '' }, { n: 'ok' }] },
      validate: { items: { n: (v) => (v ? null : 'Required') } },
    });
    const { errors } = form.validate();
    expect(errors['items.0.n']).toBe('Required');
    expect(errors['items.1.n']).toBeUndefined();
  });

  it('validateField runs only one path', () => {
    const form = createForm({
      initialValues: { a: '', b: '' },
      validate: {
        a: (v) => (v ? null : 'a required'),
        b: (v) => (v ? null : 'b required'),
      },
    });
    form.validateField('a');
    expect(form.errors.a).toBe('a required');
    expect(form.errors.b).toBeUndefined();
  });

  it('isValid reflects current errors', () => {
    const form = createForm({
      initialValues: { a: '' },
      validate: { a: (v) => (v ? null : 'req') },
    });
    expect(form.isValid()).toBe(true);
    form.validate();
    expect(form.isValid()).toBe(false);
  });
});

describe('createForm - dirty / touched', () => {
  it('isDirty toggles after setFieldValue', () => {
    const form = createForm({ initialValues: { a: 1 } });
    expect(form.isDirty()).toBe(false);
    form.setFieldValue('a', 2);
    expect(form.isDirty()).toBe(true);
  });

  it('isDirty(path) checks a single field', () => {
    const form = createForm({ initialValues: { a: 1, b: 2 } });
    form.setFieldValue('a', 9);
    expect(form.isDirty('a')).toBe(true);
    expect(form.isDirty('b')).toBe(false);
  });

  it('getDirty returns a flat map of changed paths', () => {
    const form = createForm({ initialValues: { a: { b: 1 }, c: 2 } });
    form.setFieldValue('a.b', 99);
    expect(form.getDirty()).toEqual({ 'a.b': true });
  });

  it('onBlur marks a field as touched (via getInputProps)', () => {
    const form = createForm({ initialValues: { a: 1 } });
    const props = form.getInputProps('a');
    props.onBlur(new FocusEvent('blur'));
    expect(form.isTouched('a')).toBe(true);
  });
});

describe('createForm - submit', () => {
  it('calls onValid with raw values when valid', () => {
    const form = createForm({ initialValues: { a: 'hi' }, validate: { a: () => null } });
    const onValid = vi.fn();
    const handler = form.onSubmit(onValid);
    const event = new Event('submit');
    event.preventDefault = vi.fn();
    handler(event);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(onValid).toHaveBeenCalledWith({ a: 'hi' }, event);
  });

  it('calls onInvalid with errors when invalid', () => {
    const form = createForm({
      initialValues: { a: '' },
      validate: { a: (v) => (v ? null : 'Required') },
    });
    const onValid = vi.fn();
    const onInvalid = vi.fn();
    const handler = form.onSubmit(onValid, onInvalid);
    const event = new Event('submit');
    event.preventDefault = vi.fn();
    handler(event);
    expect(onValid).not.toHaveBeenCalled();
    expect(onInvalid).toHaveBeenCalledWith({ a: 'Required' }, event);
  });

  it('onReset restores initial values', () => {
    const form = createForm({ initialValues: { a: 1 } });
    form.setFieldValue('a', 5);
    const handler = form.onReset();
    const event = new Event('reset');
    event.preventDefault = vi.fn();
    handler(event);
    expect(form.getValue('a')).toBe(1);
  });
});

describe('createForm - getInputProps', () => {
  it("default type='input' returns value/onChange/onBlur", () => {
    const form = createForm({ initialValues: { name: 'alice' } });
    const props = form.getInputProps('name');
    expect(props.value).toBe('alice');
    expect(typeof props.onChange).toBe('function');
    expect(typeof props.onBlur).toBe('function');
    expect(props.checked).toBeUndefined();
  });

  it("type='checkbox' returns checked instead of value", () => {
    const form = createForm({ initialValues: { agreed: true } });
    const props = form.getInputProps('agreed', { type: 'checkbox' });
    expect(props.checked).toBe(true);
    expect(props.value).toBeUndefined();
  });

  it('onChange handles DOM events (input type)', () => {
    const form = createForm({ initialValues: { name: '' } });
    const props = form.getInputProps('name');
    props.onChange({ target: { value: 'bob' } });
    expect(form.getValue('name')).toBe('bob');
  });

  it('onChange handles DOM events (checkbox type)', () => {
    const form = createForm({ initialValues: { agreed: false } });
    const props = form.getInputProps('agreed', { type: 'checkbox' });
    props.onChange({ target: { checked: true } });
    expect(form.getValue('agreed')).toBe(true);
  });

  it('onChange accepts raw values too', () => {
    const form = createForm({ initialValues: { qty: 0 } });
    const props = form.getInputProps('qty');
    props.onChange(42);
    expect(form.getValue('qty')).toBe(42);
  });

  it('exposes a reactive error getter bound to the field path', () => {
    const form = createForm({ initialValues: { name: '' } });
    const props = form.getInputProps('name');
    expect(typeof props.error).toBe('function');
    expect(props.error!()).toBeUndefined();
    form.setFieldError('name', 'Required');
    expect(props.error!()).toBe('Required');
    form.clearFieldError('name');
    expect(props.error!()).toBeUndefined();
  });

  it('exposes reactive value and checked getters that track setFieldValue, setValues, reset, and initialize', () => {
    const form = createForm({ initialValues: { name: 'alice', agreed: false } });
    const nameProps = form.getInputProps('name');
    const agreedProps = form.getInputProps('agreed', { type: 'checkbox' });

    expect(nameProps.value).toBe('alice');
    expect(agreedProps.checked).toBe(false);

    form.setFieldValue('name', 'bob');
    form.setFieldValue('agreed', true);
    expect(nameProps.value).toBe('bob');
    expect(agreedProps.checked).toBe(true);

    form.reset();
    expect(nameProps.value).toBe('alice');
    expect(agreedProps.checked).toBe(false);

    form.initialize({ name: 'carol', agreed: true });
    expect(nameProps.value).toBe('carol');
    expect(agreedProps.checked).toBe(true);
  });

  it("supports type='number' and type='value' with onValueChange", () => {
    const form = createForm({ initialValues: { count: 1 as number | undefined, range: [10, 50] } });
    const numProps = form.getInputProps('count', { type: 'number' });
    numProps.onChange({ target: { value: '42.5' } });
    expect(form.getValue('count')).toBe(42.5);
    numProps.onChange({ target: { value: '' } });
    expect(form.getValue('count')).toBeUndefined();
    numProps.onValueChange!(7);
    expect(form.getValue('count')).toBe(7);

    const valProps = form.getInputProps('range', { type: 'value' });
    valProps.onValueChange!([20, 80]);
    expect(form.getValue('range')).toEqual([20, 80]);
  });
});

describe('createForm - list helpers', () => {
  it('insertListItem appends by default', () => {
    const form = createForm({ initialValues: { items: [{ n: 1 }] } });
    form.insertListItem('items', { n: 2 });
    expect(form.getValue('items')).toEqual([{ n: 1 }, { n: 2 }]);
  });

  it('insertListItem at index', () => {
    const form = createForm({ initialValues: { items: [{ n: 1 }, { n: 3 }] } });
    form.insertListItem('items', { n: 2 }, 1);
    expect(form.getValue('items')).toEqual([{ n: 1 }, { n: 2 }, { n: 3 }]);
  });

  it('removeListItem drops by index', () => {
    const form = createForm({ initialValues: { items: [1, 2, 3] } });
    form.removeListItem('items', 1);
    expect(form.getValue('items')).toEqual([1, 3]);
  });

  it('removeListItem shifts errors for subsequent indices', () => {
    const form = createForm({ initialValues: { items: [{ n: '' }, { n: '' }, { n: '' }] } });
    form.setFieldError('items.1.n', 'b');
    form.setFieldError('items.2.n', 'c');
    form.removeListItem('items', 0);
    expect(form.errors['items.0.n']).toBe('b');
    expect(form.errors['items.1.n']).toBe('c');
    expect(form.errors['items.2.n']).toBeUndefined();
  });

  it('reorderListItem swaps', () => {
    const form = createForm({ initialValues: { items: ['a', 'b', 'c'] } });
    form.reorderListItem('items', { from: 0, to: 2 });
    expect(form.getValue('items')).toEqual(['b', 'c', 'a']);
  });

  it('replaceListItem replaces element', () => {
    const form = createForm({ initialValues: { items: [1, 2, 3] } });
    form.replaceListItem('items', 1, 99);
    expect(form.getValue('items')).toEqual([1, 99, 3]);
  });
});

describe('createForm - watch', () => {
  it('fires when the watched path changes', () => {
    const form = createForm({ initialValues: { a: 1 } });
    const cb = vi.fn();
    const dispose = form.watch('a', cb);
    flushSync();
    form.setFieldValue('a', 2);
    flushSync();
    expect(cb).toHaveBeenCalledWith(2);
    dispose();
  });

  it('does not fire after dispose', () => {
    const form = createForm({ initialValues: { a: 1 } });
    const cb = vi.fn();
    const dispose = form.watch('a', cb);
    flushSync();
    dispose();
    form.setFieldValue('a', 2);
    flushSync();
    expect(cb).not.toHaveBeenCalled();
  });
});

describe('stale field errors', () => {
  it('clears an error when the field passes validation on change', () => {
    const form = createForm({
      initialValues: { a: '' },
      validate: { a: (v) => (v ? null : 'Required') },
      validateInputOnChange: true,
      clearInputErrorOnChange: false,
    });
    form.setFieldValue('a', '');
    expect(form.errors).toEqual({ a: 'Required' });
    form.setFieldValue('a', 'x');
    expect(form.errors).toEqual({});
  });

  it('keeps an error set by hand on a field with no validator', () => {
    const form = createForm({
      initialValues: { a: '', b: '' },
      validate: { b: () => null },
      validateInputOnChange: true,
      clearInputErrorOnChange: false,
    });
    form.setFieldError('a', 'Taken');
    form.setFieldValue('a', 'x');
    expect(form.errors).toEqual({ a: 'Taken' });
  });

  it('ignores an async result overtaken by a synchronous one', async () => {
    let finish!: (error: string) => void;
    const form = createForm({
      initialValues: { a: '' },
      validate: { a: (v) => (v === 'taken' ? new Promise<string>((r) => (finish = r)) : null) },
      validateInputOnChange: true,
    });
    form.setFieldValue('a', 'taken');
    expect(form.isValidating('a')).toBe(true);
    form.setFieldValue('a', '');
    expect(form.isValidating('a')).toBe(false);
    finish('Already taken');
    await Promise.resolve();
    await Promise.resolve();
    expect(form.errors).toEqual({});
  });

  it('tracks fine-grained per-field reads without notifying unrelated fields', () => {
    const form = createForm({ initialValues: { a: '1', b: '2' } });
    let aRuns = 0;
    let bRuns = 0;
    const scope = createScope(() => {
      effect(() => {
        form.getValue('a');
        aRuns++;
      });
      effect(() => {
        form.getValue('b');
        bRuns++;
      });
    });

    expect(aRuns).toBe(1);
    expect(bRuns).toBe(1);

    form.setFieldValue('a', '10');
    flushSync();
    expect(aRuns).toBe(2);
    expect(bRuns).toBe(1);
    scope.dispose();
  });

  it('validateAsync and async onSubmit await async validators and track isSubmitting', async () => {
    const onValid = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 15));
    });
    const onInvalid = vi.fn();

    const form = createForm({
      initialValues: { username: 'taken' },
      validate: {
        username: async (val) => {
          await new Promise((r) => setTimeout(r, 5));
          return val === 'taken' ? 'Already taken' : null;
        },
      },
    });

    const res = await form.validateAsync();
    expect(res.hasErrors).toBe(true);
    expect(res.errors).toEqual({ username: 'Already taken' });

    const submit = form.onSubmit(onValid, onInvalid);
    submit(new Event('submit'));
    expect(form.isSubmitting()).toBe(true);
    await vi.waitFor(() => expect(form.isSubmitting()).toBe(false));
    expect(onInvalid).toHaveBeenCalledTimes(1);
    expect(onValid).not.toHaveBeenCalled();

    form.setFieldValue('username', 'alice');
    submit(new Event('submit'));
    expect(form.isSubmitting()).toBe(true);
    await vi.waitFor(() => expect(form.isSubmitting()).toBe(false));
    expect(onValid).toHaveBeenCalledTimes(1);
  });

  it('memoizes fieldArray handles per path and updates keys atomically inside reactive effects', () => {
    const form = createForm({ initialValues: { tags: ['a', 'b'] as string[] } });
    const arr1 = form.fieldArray<string>('tags');
    const arr2 = form.fieldArray<string>('tags');
    expect(arr1).toBe(arr2);

    const observedKeys: string[][] = [];
    const scope = createScope(() => {
      effect(() => {
        observedKeys.push(arr1.entries().map((e) => `${e.key}:${e.value}`));
      });
    });

    const initialKeys = arr1.keys();
    arr1.prepend('z');
    flushSync();

    // The reactive effect must see the prepended key immediately, preserving original keys for 'a' and 'b'.
    const latest = observedKeys.at(-1)!;
    expect(latest).toHaveLength(3);
    expect(latest[1]).toBe(`${initialKeys[0]}:a`);
    expect(latest[2]).toBe(`${initialKeys[1]}:b`);
    scope.dispose();
  });
});

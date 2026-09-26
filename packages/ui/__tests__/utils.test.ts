import { describe, it, expect, beforeEach } from 'vitest';
import { mergeClasses } from '../src/utils/class-merge';
import { uniqueId, _resetIdCounter } from '../src/utils/unique-id';
import { createDisclosure } from '../src/utils/create-disclosure';
import { onScrollLock } from '../src/utils/on-scroll-lock';
import { createScope } from '@mikata/reactivity';
import { createRef } from '@mikata/runtime';
import { assignRef, mergeRefs } from '../src/utils/merge-refs';
import { stepActiveIndex } from '../src/components/_internal/combobox';
import { hasError } from '../src/components/_internal/field-aria';

describe('mergeClasses', () => {
  it('joins multiple class names', () => {
    expect(mergeClasses('a', 'b', 'c')).toBe('a b c');
  });

  it('filters out falsy values', () => {
    expect(mergeClasses('a', false, null, undefined, 'b')).toBe('a b');
  });

  it('returns empty string when all inputs are falsy', () => {
    expect(mergeClasses(false, null, undefined)).toBe('');
  });

  it('handles single class', () => {
    expect(mergeClasses('solo')).toBe('solo');
  });

  it('handles no arguments', () => {
    expect(mergeClasses()).toBe('');
  });
});

describe('uniqueId', () => {
  beforeEach(() => {
    _resetIdCounter();
  });

  it('generates unique IDs with default prefix', () => {
    const id1 = uniqueId();
    const id2 = uniqueId();
    expect(id1).toBe('mkt-1');
    expect(id2).toBe('mkt-2');
    expect(id1).not.toBe(id2);
  });

  it('uses custom prefix', () => {
    const id = uniqueId('btn');
    expect(id).toBe('btn-1');
  });

  it('increments counter across different prefixes', () => {
    const id1 = uniqueId('a');
    const id2 = uniqueId('b');
    expect(id1).toBe('a-1');
    expect(id2).toBe('b-2');
  });
});

describe('createDisclosure', () => {
  it('starts closed by default', () => {
    const { opened } = createDisclosure();
    expect(opened()).toBe(false);
  });

  it('accepts initial state', () => {
    const { opened } = createDisclosure(true);
    expect(opened()).toBe(true);
  });

  it('open() sets state to true', () => {
    const { opened, open } = createDisclosure();
    open();
    expect(opened()).toBe(true);
  });

  it('close() sets state to false', () => {
    const { opened, close } = createDisclosure(true);
    close();
    expect(opened()).toBe(false);
  });

  it('toggle() flips state', () => {
    const { opened, toggle } = createDisclosure();
    toggle();
    expect(opened()).toBe(true);
    toggle();
    expect(opened()).toBe(false);
  });
});

describe('onScrollLock', () => {
  beforeEach(() => {
    document.body.style.overflow = '';
  });

  it('restores body overflow only after the last lock is disposed', () => {
    const first = createScope(() => onScrollLock());
    const second = createScope(() => onScrollLock());

    expect(document.body.style.overflow).toBe('hidden');
    first.dispose();
    expect(document.body.style.overflow).toBe('hidden');
    second.dispose();
    expect(document.body.style.overflow).toBe('');
  });
});

describe('assignRef / mergeRefs', () => {
  it('handles callbacks, createRef refs, plain objects and no ref', () => {
    const el = document.createElement('div');
    let called: HTMLElement | null = null;
    const ref = createRef<HTMLElement>();
    const plain = { current: null as HTMLElement | null };
    assignRef((e: HTMLElement) => { called = e; }, el);
    assignRef(ref, el);
    assignRef(plain, el);
    assignRef(undefined, el);
    expect(called).toBe(el);
    expect(ref.current).toBe(el);
    expect(plain.current).toBe(el);
  });

  it('mergeRefs forwards to every target', () => {
    const el = document.createElement('div');
    const a = createRef<HTMLElement>();
    const b = createRef<HTMLElement>();
    mergeRefs(a, null, b)(el);
    expect(a.current).toBe(el);
    expect(b.current).toBe(el);
  });
});

describe('stepActiveIndex', () => {
  it('wraps and starts from the right end when nothing is active', () => {
    expect(stepActiveIndex(-1, 1, 3)).toBe(0);
    expect(stepActiveIndex(-1, -1, 3)).toBe(2);
    expect(stepActiveIndex(2, 1, 3)).toBe(0);
    expect(stepActiveIndex(0, -1, 3)).toBe(2);
    expect(stepActiveIndex(0, 1, 0)).toBe(-1);
  });
});

describe('hasError', () => {
  it('treats empty values as no error and unwraps function errors', () => {
    expect(hasError(undefined)).toBe(false);
    expect(hasError('')).toBe(false);
    expect(hasError(false)).toBe(false);
    expect(hasError('Required')).toBe(true);
    expect(hasError(() => '')).toBe(false);
    expect(hasError(() => 'Required')).toBe(true);
  });
});

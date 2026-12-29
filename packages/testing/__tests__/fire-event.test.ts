import { describe, it, expect, afterEach } from 'vitest';
import { signal } from '@mikata/reactivity';
import { cleanup, fireEvent, renderContent, waitFor } from '../src/index';

describe('fireEvent.click', () => {
  it('dispatches a real MouseEvent with the actual element as target', () => {
    const button = document.createElement('button');
    document.body.appendChild(button);
    let seenTarget: EventTarget | null = null;
    let seenType: string | null = null;
    button.addEventListener('click', (e) => {
      seenTarget = e.target;
      seenType = e.constructor.name;
    });
    fireEvent.click(button);
    expect(seenTarget).toBe(button);
    expect(seenType).toBe('MouseEvent');
    button.remove();
  });
});

describe('fireEvent.input', () => {
  it('sets element.value before dispatch and target points at the element', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    let seenValue: string | null = null;
    let seenTarget: EventTarget | null = null;
    let seenType: string | null = null;
    input.addEventListener('input', (e) => {
      seenValue = (e.target as HTMLInputElement).value;
      seenTarget = e.target;
      seenType = e.constructor.name;
    });
    fireEvent.input(input, { target: { value: 'hello' } });
    expect(input.value).toBe('hello');
    expect(seenValue).toBe('hello');
    expect(seenTarget).toBe(input);
    expect(seenType).toBe('InputEvent');
    input.remove();
  });
});

describe('fireEvent.change', () => {
  it('dispatches a plain Event (NOT InputEvent) with target = element', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    let seenType: string | null = null;
    let seenTarget: EventTarget | null = null;
    input.addEventListener('change', (e) => {
      seenType = e.constructor.name;
      seenTarget = e.target;
    });
    fireEvent.change(input, { target: { value: 'world' } });
    expect(input.value).toBe('world');
    // Real browsers dispatch Event for `change`, never InputEvent.
    expect(seenType).toBe('Event');
    expect(seenTarget).toBe(input);
    input.remove();
  });

  it('updates checkbox `checked` from init.target.checked', () => {
    const input = document.createElement('input');
    input.type = 'checkbox';
    document.body.appendChild(input);
    fireEvent.change(input, { target: { checked: true } });
    expect(input.checked).toBe(true);
    input.remove();
  });
});

describe('fireEvent.focus', () => {
  it('moves document.activeElement to the focused input', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    expect(document.activeElement).not.toBe(input);
    fireEvent.focus(input);
    // Without the .focus() call, dispatching a FocusEvent leaves
    // document.activeElement unchanged - tests would silently miss
    // focus-management bugs.
    expect(document.activeElement).toBe(input);
    input.remove();
  });
});

describe('fireEvent.blur', () => {
  it('moves document.activeElement off the blurred input', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    expect(document.activeElement).toBe(input);
    fireEvent.blur(input);
    expect(document.activeElement).not.toBe(input);
    input.remove();
  });
});

describe('semantic queries, cleanup(), and waitFor()', () => {
  afterEach(() => cleanup());

  it('supports getByRole, getByLabelText, getByTestId, and cleanup()', () => {
    const res = renderContent(() => {
      const wrap = document.createElement('div');
      wrap.innerHTML =
        '<label for="email">Email</label>' +
        '<input id="email" type="text" data-testid="email-input" />' +
        '<button>Submit Form</button>';
      return wrap;
    });

    expect(res.getByRole('button', { name: 'Submit' }).tagName).toBe('BUTTON');
    expect(res.getByLabelText('Email').id).toBe('email');
    expect(res.getByTestId('email-input').id).toBe('email');
    expect(document.body.contains(res.container)).toBe(true);

    cleanup();
    expect(document.body.contains(res.container)).toBe(false);
  });

  it('waitFor() retries until an async update settles', async () => {
    const [ready, setReady] = signal(false);
    setTimeout(() => setReady(true), 20);
    await waitFor(() => {
      if (!ready()) throw new Error('not ready');
    });
    expect(ready()).toBe(true);
  });
});

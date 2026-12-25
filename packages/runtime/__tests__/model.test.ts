import { describe, expect, it } from 'vitest';
import { flushSync, signal } from '@mikata/reactivity';
import { _spread, model, render } from '../src/index';

describe('model() for radio inputs', () => {
  function group<T>(values: T[], initial: T) {
    const [value, setValue] = signal<T>(initial);
    const host = document.createElement('div');
    const dispose = render(() => {
      const root = document.createElement('div');
      for (const option of values) {
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'group';
        _spread(input, () => model(value, setValue, 'radio', option));
        root.appendChild(input);
      }
      return root;
    }, host);
    const inputs = [...host.querySelectorAll('input')];
    return { value, setValue, inputs, dispose, checked: () => inputs.map((i) => i.checked) };
  }

  it('checks the input whose value matches', () => {
    const g = group(['red', 'green', 'blue'], 'green');
    expect(g.inputs.map((i) => i.value)).toEqual(['red', 'green', 'blue']);
    expect(g.checked()).toEqual([false, true, false]);
    g.setValue('blue');
    flushSync();
    expect(g.checked()).toEqual([false, false, true]);
    g.dispose();
  });

  it('writes the value it was given, keeping its type', () => {
    const g = group([1, 2], 1);
    g.inputs[1]!.checked = true;
    g.inputs[1]!.dispatchEvent(new Event('change', { bubbles: true }));
    expect(g.value()).toBe(2);
    g.dispose();
  });
});

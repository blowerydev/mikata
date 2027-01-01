/** What the user entered before the page hydrates counts like what they enter after it. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as runtime from '@mikata/runtime';
import { flushSync, signal } from '@mikata/reactivity';
import { renderToString } from '@mikata/server';
import { Checkbox, NumberInput, Select, TextInput } from '@mikata/ui';
import { compileApp } from './compile-app';

const disposers: (() => void)[] = [];
afterEach(() => { for (const dispose of disposers.splice(0)) dispose(); document.body.textContent = ''; vi.restoreAllMocks(); });

const settled = async () => { await new Promise((done) => setTimeout(done)); flushSync(); await Promise.resolve(); };

/** Hydrate `jsx` after `enter` ran on the server's HTML. */
async function hydrate(jsx: string, scope: Record<string, unknown>, enter: (form: HTMLFormElement) => void) {
  const App = compileApp(`<form>${jsx}</form>`, { ...runtime, Checkbox, NumberInput, Select, TextInput, ...scope });
  const container = document.body.appendChild(document.createElement('div'));
  container.innerHTML = (await renderToString(App)).html;
  const form = container.querySelector('form')!;
  enter(form);
  disposers.push(runtime.hydrate(App, container));
  await settled();
  expect(container.querySelector('form')).toBe(form);
  return form;
}
const field = (form: HTMLFormElement, i = 0) => form.elements[i] as HTMLInputElement;
const options = '<option>a</option><option>b</option><option>c</option>';

describe('the state of the app follows', () => {
  it.each<[jsx: string, first: unknown, entered: unknown, enter: (form: HTMLFormElement) => void]>([
    ['<input value={v()} onInput={(e) => set(e.target.value)} />', 'b', 'typed', (form) => { field(form).value = 'typed'; }],
    ['<input value={v()} onChange={(e) => set(e.target.value)} />', 'b', '', (form) => { field(form).value = ''; }],
    ['<input onInput={(e) => set(e.target.value)} />', '', 'typed', (form) => { field(form).value = 'typed'; }],
    ['<input {...model(v, set)} />', 'b', 'typed', (form) => { field(form).value = 'typed'; }],
    ['<input type="number" {...model(v, set, "number")} />', 1, 7, (form) => { field(form).value = '7'; }],
    ['<textarea {...model(v, set)} />', 'b', 'x\ny', (form) => { field(form).value = 'x\ny'; }],
    ['<input type="checkbox" {...model(v, set, "checkbox")} />', true, false, (form) => { field(form).checked = false; }],
    ['<input type="checkbox" checked={v()} onClick={(e) => set(e.target.checked)} />', false, true, (form) => { field(form).checked = true; }],
    ['{["a", "b", "c"].map((x) => <input type="radio" name="r" {...model(v, set, "radio", x)} />)}', 'b', 'c', (form) => { field(form, 2).checked = true; }],
    [`<select {...model(v, set, "select")}>${options}</select>`, 'b', 'c', (form) => { field(form).value = 'c'; }],
    [`<select onChange={(e) => set(e.target.value)}>${options}</select>`, 'a', 'c', (form) => { field(form).value = 'c'; }],
    ['<select value={v()} onChange={(e) => set(e.target.value)}>{["a", "b", "c"].map((x) => <option>{x}!</option>)}</select>', 'b!', 'c!', (form) => { field(form).value = 'c!'; }],
    [`<select multiple value={v()} onChange={(e) => set([...e.target.selectedOptions].map((o) => o.value))}>${options}</select>`,
      ['a', 'b'], ['b', 'c'], (form) => { for (const option of form.querySelectorAll('option')) option.selected = option.value !== 'a'; }],
    ['<TextInput label="n" value={v()} onInput={(e) => set(e.target.value)} />', 'b', 'typed', (form) => { field(form).value = 'typed'; }],
    ['<Checkbox label="n" checked={v()} onChange={(e) => set(e.target.checked)} />', false, true, (form) => { field(form).checked = true; }],
    ['<Select value={v()} onChange={(e) => set(e.target.value)} data={["a", "b"].map((x) => ({ value: x, label: x }))} />', 'a', 'b', (form) => { field(form).value = 'b'; }],
  ])('%s', async (jsx, first, entered, enter) => {
    const [v, set] = signal(first);
    const spy = vi.fn(set as (value: unknown) => void);
    const state = (form: HTMLFormElement) => [...form.elements].map((el) => {
      const { value, checked } = el as HTMLInputElement;
      return [value, checked, [...((el as unknown as HTMLSelectElement).selectedOptions ?? [])].map((o) => o.value)];
    });
    let wanted: unknown;
    const form = await hydrate(jsx, { v, set: spy }, (form) => { enter(form); wanted = state(form); });
    expect(v()).toEqual(entered);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(state(form)).toEqual(wanted);
    // And it goes on as usual.
    set(first as never);
    await settled();
    if (/model|value=|checked=/.test(jsx)) expect(state(form)).not.toEqual(wanted);
  });
});

it('enters nothing again if the user changed nothing', async () => {
  const seen = vi.fn();
  const form = await hydrate(`
    <input value={server() ? "a" : "b"} /><input type="range" max="5" value={9} /><input type="number" value="x" /><input type="color" value="#FFF" />
    <input type="email" value=" a@b.c " /><textarea value={"\\n a\\r\\nb"} /><textarea>{"\\nx"}</textarea><input type="hidden" value="1" /><input type="submit" />
    <input type="checkbox" checked /><input type="radio" name="r" checked /><input type="radio" name="r" checked /><input type="file" />
    <select><option>a</option></select><select><option disabled>-</option><option>b</option></select><select multiple><option>a</option></select>
    <select size="3"><option>a</option></select><select value="zz"><option>a</option></select><select />`,
  { server: () => runtime.isSSR?.() ?? false }, (form) => {
    for (const type of ['input', 'change', 'click']) form.addEventListener(type, seen);
  });
  expect(seen).not.toHaveBeenCalled();
  expect(field(form).value).toBe('b');
});

it('keeps the cursor of someone who is still typing', async () => {
  const [v, set] = signal('');
  const form = await hydrate('<input value={v()} onInput={(e) => set(e.target.value)} />', { v, set }, (form) => {
    field(form).focus();
    field(form).value = 'typed';
    field(form).setSelectionRange(2, 3);
  });
  expect(document.activeElement).toBe(field(form));
  expect([field(form).value, field(form).selectionStart, field(form).selectionEnd]).toEqual(['typed', 2, 3]);
});

it('leaves a field that is disabled or read-only to the app', async () => {
  const seen = vi.fn();
  const form = await hydrate('<input value={v()} disabled onInput={seen} /><input value={v()} readOnly onInput={seen} /><input type="checkbox" checked disabled onChange={seen} />', { seen, v: () => 'a' }, (form) => {
    field(form, 0).value = 'x'; field(form, 1).value = 'x'; field(form, 2).checked = false;
  });
  expect(seen).not.toHaveBeenCalled();
  expect([field(form, 0).value, field(form, 1).value]).toEqual(['a', 'a']);
});

it('runs handlers that a component adds when it is mounted', async () => {
  const seen = vi.fn();
  const listen = (el: Element) => { runtime.onMount(() => { el.addEventListener('input', seen); }); };
  await hydrate('<input ref={listen} value="a" />', { listen }, (form) => { field(form).value = 'x'; });
  expect(seen).toHaveBeenCalledTimes(1);
});

it('a reset goes back to what the server sent', async () => {
  const [v, set] = signal('b');
  const form = await hydrate(`<input value={v()} onInput={(e) => set(e.target.value)} /><select value="b">${options}</select>`, { v, set }, (form) => {
    field(form).value = 'typed'; field(form, 1).value = 'c';
  });
  expect([field(form).value, field(form, 1).value]).toEqual(['typed', 'c']);
  form.reset();
  expect([field(form).value, field(form, 1).value]).toEqual(['b', 'b']);
});

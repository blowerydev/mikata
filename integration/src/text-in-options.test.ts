/** Text next to text in an `<option>` has to stay apart in the server's HTML, or hydration builds it again. */
import { expect, it } from 'vitest';
import * as runtime from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { compileApp } from './compile-app';

it.each([
  '<select><option>{x}!</option></select>',
  '<select><option>!{x}</option></select>',
  '<select><option>{x}{x} and {n()}</option></select>',
  '<select><option>{x}!</option><option>{n()}!</option></select>',
  '<select>{["a", "b"].map((y) => <option value={y}>{y}!</option>)}</select>',
  '<select>{each(() => ["a", "b"], (y) => <option>{y} ({x})</option>)}</select>',
  '<select><optgroup label="g">{["a"].map((y) => <option>{y}!</option>)}</optgroup></select>',
  '<select><option>{["p", "q"]}!</option></select>',
  '<select><option>{<>p{x}</>}!</option></select>',
])('%s', async (jsx) => {
  const App = compileApp(jsx, { ...runtime, x: 'x', n: () => 1 });
  const client = document.createElement('div');
  runtime.render(App, client);
  const text = (container: Element) => [...container.querySelectorAll('option')].map((option) => option.text);

  const container = document.createElement('div');
  container.innerHTML = (await renderToString(App)).html;
  expect(text(container)).toEqual(text(client));
  const options = [...container.querySelectorAll('option')];
  const select = container.querySelector('select')!;
  select.selectedIndex = options.length - 1;

  const dispose = runtime.hydrate(App, container);
  expect([...container.querySelectorAll('option')]).toEqual(options);
  options.forEach((option, i) => expect(container.querySelectorAll('option')[i]).toBe(option));
  expect(select.selectedIndex).toBe(options.length - 1);
  expect(container.querySelector('mkt-slot')).toBeNull();
  expect(text(container)).toEqual(text(client));
  dispose();
});

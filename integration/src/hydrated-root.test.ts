/** What the server rendered beside the root of the app is removed when the client does not render it. */
import { afterEach, expect, it } from 'vitest';
import * as runtime from '@mikata/runtime';
import { hydrate } from '@mikata/runtime';
import { flushSync, signal } from '@mikata/reactivity';
import { renderToString } from '@mikata/server';
import { compileApp } from './compile-app';

let dispose: (() => void) | undefined;
afterEach(() => dispose?.());

it.each([
  ['an element', '<main>a</main>'],
  ['a branch', 'show(on, () => <main>a</main>, () => <main>b</main>)'],
  ['a list', 'each(() => [1, 2], (x) => <i>{x}</i>)'],
  ['a fragment', '<><i>1</i><i>2</i></>'],
  ['text', '<>text</>'],
])('removes what is beside %s, but not the scripts of a streamed page', async (_, jsx) => {
  const [on, setOn] = signal(true);
  const App = compileApp(jsx, { ...runtime, on });
  const { html } = await renderToString(App);
  const container = document.createElement('div');
  container.innerHTML = `${html}<p>old</p>old<script>1</script><template><b>t</b></template>`;
  const kept = container.querySelector('main, i');
  dispose = hydrate(App, container);
  expect(container.querySelector('p')).toBeNull();
  expect(container.querySelector('script')).not.toBeNull();
  expect(container.querySelector('template')).not.toBeNull();
  const plain = document.createElement('div');
  plain.innerHTML = html;
  expect(container.textContent).toBe(`${plain.textContent}1`);
  expect(container.querySelector('main, i')).toBe(kept);
  setOn(false);
  flushSync();
  if (jsx.startsWith('show')) expect(container.textContent).toBe('b1');
});

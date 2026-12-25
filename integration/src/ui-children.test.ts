/**
 * UI components attach themselves to their parent while its children are
 * read; plain JSX elements and icons don't. Checks that mixing them keeps
 * JSX order on the client and the server, and that hydration matches.
 */
import { expect, it } from 'vitest';
import { show } from '@mikata/runtime';
import * as ui from '@mikata/ui';
import { createIcon, Star } from '@mikata/icons';
import { compileApp, mountClient, mountHydrated } from './compile-app';

/** Tag names of the root element's children, without generated `<style>` tags. */
const tags = (container: Element): string[] =>
  [...container.firstElementChild!.children]
    .map((el) => el.localName)
    .filter((tag) => tag !== 'style');

it.each([
  ['an element before a component', '<Group><span>a</span><Text>b</Text></Group>', ['span', 'p']],
  ['components around an element', '<Stack><Text>a</Text><i>b</i><Button>c</Button></Stack>', ['p', 'i', 'button']],
  ['an icon first', '<Group>{createIcon(Star)}<Text>a</Text></Group>', ['svg', 'p']],
  ['an icon last', '<Group><Text>a</Text>{createIcon(Star)}</Group>', ['p', 'svg']],
  ['icons between elements', '<Group>{createIcon(Star)}<b>a</b>{createIcon(Star)}<Text>c</Text></Group>', ['svg', 'b', 'svg', 'p']],
  ['a conditional child', '<Stack>{show(() => true, () => <i>a</i>)}<Text>b</Text><b>c</b></Stack>', ['i', 'p', 'b']],
  ['a legend and mixed fields', '<Fieldset legend="L"><b>a</b><Text>b</Text></Fieldset>', ['legend', 'b', 'p']],
  ['a themed page', '<ThemeProvider><header>a</header><Stack><p>b</p></Stack><footer>c</footer></ThemeProvider>', ['header', 'div', 'footer']],
])('keeps %s in JSX order', async (_, jsx, expected) => {
  const { Button, Fieldset, Group, Stack, Text, ThemeProvider } = ui;
  const App = compileApp(jsx, {
    Button, Fieldset, Group, Stack, Text, ThemeProvider, show, createIcon, Star,
  });
  const client = mountClient(App);
  expect(tags(client.container)).toEqual(expected);
  client.dispose();

  const hydrated = await mountHydrated(App);
  expect(tags(hydrated.container)).toEqual(expected);
  hydrated.dispose();
});

it('leaves components inside plain elements where the server put them', async () => {
  const { Button, Group, Stack, TextInput, ThemeProvider } = ui;
  let submitted = 0;
  const App = compileApp(`<ThemeProvider>
    <nav><Button>Menu</Button></nav>
    <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
      <Stack><TextInput label="Name" /><p>Hint</p><Group><Button type="submit">Send</Button></Group></Stack>
    </form>
  </ThemeProvider>`, {
    Button, Group, Stack, TextInput, ThemeProvider, submit: () => submitted++,
  });
  const { container, dispose } = await mountHydrated(App);
  expect(tags(container)).toEqual(['nav', 'form']);
  expect(container.querySelectorAll('nav > button')).toHaveLength(1);
  expect(container.querySelectorAll('form input')).toHaveLength(1);
  document.body.append(container);
  container.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
  expect(submitted).toBe(1);
  dispose();
  container.remove();
});

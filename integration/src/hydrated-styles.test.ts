/** Inline styles are the same in the server's HTML, after hydration and on the client. */
import { expect, it } from 'vitest';
import { lazy, show } from '@mikata/runtime';
import { flushSync, signal } from '@mikata/reactivity';
import * as ui from '@mikata/ui';
import { compileApp, mountClient, mountHydrated } from './compile-app';

function parse(html: string): Element {
  const container = document.createElement('div');
  container.innerHTML = html;
  return container;
}

/** Every element with its inline style. */
function styles(container: Element): string[] {
  return [...container.querySelectorAll<HTMLElement>('*')]
    .map((el) => `${el.localName} { ${el.style.cssText} }`);
}

it('keep-alive show() wraps its content in a box-less element', async () => {
  const [on, setOn] = signal(true);
  const App = compileApp(
    '<main>{show(on, () => <u>u</u>, () => <i>i</i>, { keepAlive: true })}</main>', { show, on },
  );
  const client = mountClient(App);
  const hydrated = await mountHydrated(App);
  const expectStyles = (expected: string[]) => {
    expect(styles(client.container)).toEqual(expected);
    expect(styles(hydrated.container)).toEqual(expected);
  };
  expect(hydrated.serverHtml).toContain('<div style="display: contents;"><u>u</u></div>');
  expectStyles(['main {  }', 'div { display: contents; }', 'u {  }']);

  setOn(false);
  flushSync();
  expectStyles([
    'main {  }', 'div { display: none; }', 'u {  }', 'div { display: contents; }', 'i {  }',
  ]);

  setOn(true);
  flushSync();
  expectStyles([
    'main {  }', 'div { display: contents; }', 'u {  }', 'div { display: none; }', 'i {  }',
  ]);
  client.dispose();
  hydrated.dispose();
});

it('a lazy() placeholder has no box', async () => {
  const jsx = '<main><Page /></main>';
  const scope = () => ({
    Page: lazy(() => new Promise<never>(() => {}), { fallback: () => document.createElement('u') }),
  });
  const client = mountClient(compileApp(jsx, scope()));
  const hydrated = await mountHydrated(compileApp(jsx, scope()));
  const expected = ['main {  }', 'div { display: contents; }', 'u {  }'];
  expect(styles(client.container)).toEqual(expected);
  expect(styles(parse(hydrated.serverHtml))).toEqual(expected);
  expect(styles(hydrated.container)).toEqual(expected);
  client.dispose();
  hydrated.dispose();
});

it.each([
  ['Calendar', '<Calendar date={day} hideOutsideDates hideWeekdays />', 'visibility: hidden'],
  ['Collapse', '<Collapse in={false} timing="ease"><i>x</i></Collapse>', 'height: 0px'],
  ['Divider', '<Divider color="red" />', 'border-top-color: red'],
  ['Flex', '<Flex gap="4px" align="center"><i>x</i></Flex>', 'gap: 4px'],
  ['Image', '<Image src="a.png" width={10} radius={4} />', 'object-fit: cover'],
  ['Popover', '<Popover target={<b>t</b>}><i>x</i></Popover>', 'display: inline-block'],
  ['RangeSlider', '<RangeSlider defaultValue={[20, 60]} />', 'inset-inline-start: 20%'],
  ['Table', '<Table columns={[{ key: "a", title: "A", align: "right" }]} data={[{ a: 1 }]} />', 'text-align: right'],
  ['ThemeProvider', '<ThemeProvider colorScheme="dark"><p>x</p></ThemeProvider>', 'color-scheme: dark'],
])('%s has its styles before it hydrates', async (_, jsx, style) => {
  const App = compileApp(jsx, { ...ui, day: new Date(2026, 4, 15) });
  const client = mountClient(App);
  const hydrated = await mountHydrated(App);
  const expected = styles(client.container);
  expect(expected.join()).toContain(style);
  expect(styles(parse(hydrated.serverHtml))).toEqual(expected);
  expect(styles(hydrated.container)).toEqual(expected);
  client.dispose();
  hydrated.dispose();
});

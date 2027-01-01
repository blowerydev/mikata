/** `transition()` that is off when the page hydrates shows its content later, in its place. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { show, transition } from '@mikata/runtime';
import { flushSync, signal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

const visible = (container: Element) => container.innerHTML
  .replace(/<!--.*?-->|<\/?mkt-slot[^>]*>| class="[^"]*"/g, '');

let mounted: Mounted[] = [];
let [on, setOn] = signal(false);
let [outer, setOuter] = signal(true);
let hits = 0;

beforeEach(() => {
  [on, setOn] = signal(false);
  [outer, setOuter] = signal(true);
  hits = 0;
});

afterEach(() => {
  for (const { container, dispose } of mounted) {
    dispose();
    container.remove();
  }
  mounted = [];
});

const settle = () => new Promise((r) => setTimeout(r));

const places: [string, (content: string) => string][] = [
  ['between siblings', (c) => `<main><h1>x</h1>${c}<h2 onClick={hit}>{"z"}</h2></main>`],
  ['first', (c) => `<main>${c}<h2 onClick={hit}>{"z"}</h2></main>`],
  ['last', (c) => `<main><h2 onClick={hit}>{"z"}</h2>${c}</main>`],
  ['alone', (c) => `<main>${c}</main>`],
  ['in a component', (c) => `<main><Card>${c}<h2 onClick={hit}>{"z"}</h2></Card></main>`],
  ['next to another one', (c) => `<main>${c}${c}<h2 onClick={hit}>{"z"}</h2></main>`],
  ['in show()', (c) => `<main>{show(() => outer(), () => ${c.slice(1, -1)}, () => <s>off</s>)}<h2 onClick={hit}>{"z"}</h2></main>`],
];

const hooks = 'onEnter: (_, done) => done(), onLeave: (_, done) => done()';
const kinds: [string, string][] = [
  ['without animation', ''],
  ['animated', `, { ${hooks} }`],
  ['animated out-in', `, { ${hooks}, mode: 'out-in' }`],
  ['animated on appear', `, { ${hooks}, appear: true }`],
];

for (const [place, page] of places) {
  describe(`transition() ${place}`, () => {
    it.each(kinds)('shows its content after hydrating while off, %s', async (_, options) => {
      const App = compileApp(page(`{transition(() => on(), () => <b onClick={hit}>b</b>${options})}`), {
        show, transition, on: () => on(), outer: () => outer(), hit: () => { hits++; },
      }, 'function Card(props) { return <section>{props.children}</section>; }');
      const both = [mountClient(App), await mountHydrated(App)];
      mounted.push(...both);
      const [client, hydrated] = both.map(({ container }) => container) as [Element, Element];
      document.body.append(client, hydrated);
      const sibling = hydrated.querySelector('h2');
      const expectSame = async (change: () => void, shown: boolean) => {
        change();
        flushSync();
        await settle();
        expect(visible(hydrated)).toBe(visible(client));
        for (const root of [client, hydrated]) expect(root.querySelector('b') !== null).toBe(shown);
      };
      await expectSame(() => {}, false);
      for (let i = 0; i < 2; i++) {
        await expectSame(() => setOn(true), true);
        await expectSame(() => setOn(false), false);
      }
      await expectSame(() => setOn(true), true);
      expect(hydrated.querySelector('h2')).toBe(sibling);
      hits = 0;
      const targets = hydrated.querySelectorAll<HTMLElement>('b, h2');
      for (const target of targets) target.click();
      expect(hits).toBe(targets.length);
      if (place === 'in show()') await expectSame(() => setOuter(false), false);
    });
  });
}

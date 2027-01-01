/** Control flow that the app keeps in a variable, and shows and hides itself. */
import { afterEach, expect, it, describe } from 'vitest';
import * as runtime from '@mikata/runtime';
import { flushSync, signal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

let mounted: Mounted[] = [];
afterEach(() => {
  for (const { dispose } of mounted) dispose();
  mounted = [];
  document.body.textContent = '';
});

const kept: [string, string][] = [
  ['show', 'show(on, () => <i>on</i>, () => <b>off</b>)'],
  ['show without a fallback', 'show(() => !on(), () => <b>off</b>)'],
  ['show with several roots', 'show(on, () => <i>on</i>, () => <><b>o</b><b>ff</b></>)'],
  ['nested show', 'show(() => true, () => show(on, () => <i>on</i>, () => <b>off</b>))'],
  ['switchMatch', 'switchMatch(() => (on() ? "a" : "b"), { a: () => <i>on</i>, b: () => <b>off</b> })'],
  ['transition', 'transition(on, () => <i>on</i>, () => <b>off</b>)'],
];
const places: [string, string][] = [
  ['an expression', '<main>{open() ? kept : null}<p>z</p></main>'],
  ['show', '<main>{show(open, () => kept)}<p>z</p></main>'],
  ['a fragment', '<main>{show(open, () => <>{kept}<u/></>)}<p>z</p></main>'],
  ['an element', '<main>{show(open, () => <div>{kept}</div>)}<p>z</p></main>'],
  ['a component', '<main><Box>{open() ? kept : null}<p>z</p></Box></main>'],
];

describe.each([['client', mountClient], ['hydrated', mountHydrated]] as const)('%s', (_, mount) => {
  it.each(kept.flatMap(([flow, code]) => places.map(([place, jsx]) => [flow, place, code, jsx])))(
    '%s in %s shows its current branch again', async (_flow, _place, code, jsx) => {
      const [on, setOn] = signal(true);
      const [open, setOpen] = signal(true);
      const page = await mount(compileApp('<Kept />', { ...runtime, on, open }, `
        function Box(props) { return <div>{props.children}</div>; }
        function Kept() { const kept = ${code}; return ${jsx}; }
      `));
      mounted.push(page);
      document.body.append(page.container);
      const text = () => page.container.textContent;
      const onText = code.includes('!on') ? 'z' : 'onz';
      expect(text()).toBe(onText);
      for (let round = 0; round < 3; round++) {
        setOpen(false);
        flushSync();
        expect(text()).toBe('z');
        setOn(false);
        flushSync();
        expect(text()).toBe('z');
        setOpen(true);
        flushSync();
        expect(text()).toBe('offz');
        setOn(true);
        flushSync();
        expect(text()).toBe(onText);
        setOn(false);
        flushSync();
        expect(text()).toBe('offz');
        setOpen(false);
        setOn(true);
        flushSync();
        setOpen(true);
        flushSync();
        expect(text()).toBe(onText);
      }
    },
  );

  it('shows a node that a branch used to show, when the app asks for that node', async () => {
    const [on, setOn] = signal(true);
    const page = await mount(compileApp('<Kept />', { ...runtime, on }, `
      function Kept() {
        const a = <i>a</i>;
        return <main>{show(on, () => a, () => <b>b</b>)}{on() ? null : a}</main>;
      }
    `));
    mounted.push(page);
    document.body.append(page.container);
    expect(page.container.textContent).toBe('a');
    setOn(false);
    flushSync();
    expect(page.container.textContent).toBe('ba');
  });
});

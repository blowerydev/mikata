/** ARIA attributes say "true" or "false". Other attributes are there or not. */
import { afterEach, describe, expect, it } from 'vitest';
import * as runtime from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { flushSync, signal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

const mounted: Mounted[] = [];
afterEach(() => { for (const { dispose } of mounted.splice(0)) dispose(); });

const attributesOf = (container: Element) =>
  Object.fromEntries([...container.firstElementChild!.attributes].map(({ name, value }) => [name, value]));

const aria = (on: boolean) => ({ 'aria-pressed': String(on) });
const cases: [jsx: string, expected: (on: boolean) => Record<string, string>][] = [
  ['<button aria-pressed={on()} />', aria],
  ['<button {...{ "aria-pressed": on() }} />', aria],
  ['<button {...{ "aria-pressed": !on() }} aria-pressed={on()} />', aria],
  ['<button {...{ "aria-pressed": on() }} aria-pressed={false} />', () => aria(false)],
  ['<button aria-pressed {...{ "aria-pressed": on() }} />', aria],
  ['<button aria-pressed={yes} aria-busy={no} />', () => ({ 'aria-pressed': 'true', 'aria-busy': 'false' })],
  ['<button aria-pressed={true} aria-busy={false} aria-atomic />', () => ({ 'aria-pressed': 'true', 'aria-busy': 'false', 'aria-atomic': 'true' })],
  ['<button aria-pressed="mixed" aria-level={2} aria-label="" />', () => ({ 'aria-pressed': 'mixed', 'aria-level': '2', 'aria-label': '' })],
  ['<button aria-label={on() ? "a" : undefined} aria-current={null} />', (on) => (on ? { 'aria-label': 'a' } : {})],
  ['<svg aria-hidden={on()} />', (on) => ({ 'aria-hidden': String(on) })],
  ['<svg aria-hidden={true} {...{ "aria-busy": on() }} />', (on) => ({ 'aria-hidden': 'true', 'aria-busy': String(on) })],
  // Styles select these with `[data-active]`.
  ['<button data-active={on()} />', (on) => (on ? { 'data-active': '' } : {})],
  ['<button {...{ "data-active": on() }} />', (on) => (on ? { 'data-active': '' } : {})],
  ['<button data-a={true} data-b={false} data-c />', () => ({ 'data-a': '', 'data-c': '' })],
  ['<button hidden={on()} disabled={false} />', (on) => (on ? { hidden: '' } : {})],
];

describe.each(cases)('%s', (jsx, expected) => {
  const setUp = () => {
    const [on, setOn] = signal(true);
    const scope = { ...runtime, on, yes: true, no: false };
    return {
      set: (value: boolean) => { setOn(value); flushSync(); },
      dom: compileApp(jsx, scope),
      ssr: compileApp(jsx, scope, '', 'ssr'),
    };
  };

  it.each([['client', mountClient], ['hydrated', mountHydrated]] as const)('%s', async (_name, mount) => {
    const { dom, set } = setUp();
    const page = await mount(dom);
    mounted.push(page);
    for (const on of [true, false, true]) {
      set(on);
      expect(attributesOf(page.container)).toEqual(expected(on));
    }
  });

  it('both server modes', async () => {
    const { dom, ssr, set } = setUp();
    for (const on of [true, false]) {
      set(on);
      for (const App of [dom, ssr]) {
        const container = document.createElement('div');
        container.innerHTML = (await renderToString(App)).html;
        expect(attributesOf(container)).toEqual(expected(on));
      }
    }
  });
});

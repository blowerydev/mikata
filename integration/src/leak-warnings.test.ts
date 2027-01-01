/** Listeners that components add to their own elements are no leak, when those are in a slot or a branch. */
import { afterEach, beforeEach, expect, it, vi, type MockInstance } from 'vitest';
import * as runtime from '@mikata/runtime';
import { Select, TextInput } from '@mikata/ui';
import { compileApp, mountClient, type Mounted } from './compile-app';

const mounted: Mounted[] = [];
let warn: MockInstance;
beforeEach(() => { warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => {
  for (const { container, dispose } of mounted.splice(0)) { dispose(); container.remove(); }
  warn.mockRestore();
});

/** In the page from the start, like the one an app is hydrated in. */
const mounts = [['client', mountClient], ['hydrated', async (app: () => Node) => {
  const { renderToString } = await import('@mikata/server');
  const container = document.body.appendChild(document.createElement('div'));
  container.innerHTML = (await renderToString(app)).html;
  return { container, dispose: runtime.hydrate(app, container) };
}]] as const;

const helpers = `
  function Own() { const button = <button>x</button>; button.addEventListener('click', f); return button; }
  function Global() { document.addEventListener('keydown', f); return <b>x</b>; }
`;

for (const [name, mount] of mounts) {
  const render = async (jsx: string) => {
    const scope = { ...runtime, Select, TextInput, yes: () => true, f: () => {} };
    mounted.push(await mount(compileApp(`<main>${jsx}</main>`, scope, helpers)));
  };

  it.each([
    '{yes() && <Own />}',
    '{yes() && <button onClick={f} onScroll={f}>x</button>}',
    '{show(() => yes(), () => <TextInput label="a" onInput={f} onBlur={f} />)}',
    '{yes() && <Select data={[]} onChange={f} />}',
    '{yes() && <select value={yes()}>{[1].map((x) => <option>{x}</option>)}</select>}',
  ])(`${name}: %s`, async (jsx) => {
    await render(jsx);
    expect(warn).not.toHaveBeenCalled();
  });

  it(`${name}: still warns about a listener on the document`, async () => {
    await render('{yes() && <Global />}');
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]![0]).toContain('1× addEventListener');
  });
}

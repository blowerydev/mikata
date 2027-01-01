/** JSX that is made before it is placed, and dynamic values with nothing around them. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as runtime from '@mikata/runtime';
import { hydrate } from '@mikata/runtime';
import { flushSync, signal } from '@mikata/reactivity';
import { compileApp, mountClient, mountHydrated, type Mounted } from './compile-app';

let mounted: Mounted[] = [];
afterEach(() => {
  for (const { dispose } of mounted) dispose();
  mounted = [];
  document.body.textContent = '';
});

const helpers = `
  function Box(props) { return <section>{props.title}<div>{props.children}</div></section>; }
  function Kept() {
    const title = <h2 onClick={clicked}>title {n()}</h2>;
    const body = <p>body {n()}</p>;
    return <main><Box title={title}>{body}</Box><i>after</i></main>;
  }
`;

describe.each(Object.entries({ client: mountClient, hydrated: mountHydrated }))('%s', (_, mount) => {
  it('JSX in a variable works as a prop and as a child', async () => {
    const clicked = vi.fn();
    const [n, setN] = signal(1);
    const page = await mount(compileApp('<Kept />', { ...runtime, n, clicked }, helpers));
    mounted.push(page);
    document.body.append(page.container);
    expect(page.container.textContent).toBe('title 1body 1after');
    setN(2);
    flushSync();
    expect(page.container.textContent).toBe('title 2body 2after');
    expect(page.container.querySelectorAll('h2, p, i')).toHaveLength(3);
    page.container.querySelector('h2')!.click();
    expect(clicked).toHaveBeenCalledOnce();
  });

  it.each([['null', null], ['an empty string', ''], ['false', false], ['an empty array', []]])(
    'a live value between two that are %s', async (_name, e) => {
      const [n, setN] = signal<unknown>(1);
      const page = await mount(compileApp('<main><p>{e}{n()}{e}</p><b>b</b></main>', { ...runtime, n, e }));
      mounted.push(page);
      const p = page.container.querySelector('p')!;
      for (const value of [1, 2, '', 3, null, 'x']) {
        setN(value);
        flushSync();
        expect(p.textContent).toBe(`${value ?? ''}`);
        expect(page.container.textContent).toBe(`${value ?? ''}b`);
      }
    },
  );
});

describe('slot comments in server HTML', () => {
  it('become the elements they stand for, with their attributes', () => {
    const container = document.createElement('div');
    container.innerHTML = '<table><tbody data-mkt-slots="">'
      + '<!--mkt-slot div style="display:contents" data-x="a&gt;b &amp;gt; &quot;c&quot;"--><tr><td>1</td></tr>'
      + '<!--mkt-slot style="display:contents"--><tr><td>2</td></tr><tr><td>3</td></tr><!--/mkt-slot--><!--/mkt-slot-->'
      + '<tr><td>4</td></tr></tbody></table>';
    let seen = '';
    mounted.push({
      container,
      dispose: hydrate(() => {
        seen = container.innerHTML;
        return container.firstChild!;
      }, container),
    });
    expect(seen).not.toContain('<!--');
    const body = container.querySelector('tbody')!;
    const wrapper = body.firstElementChild!;
    expect(wrapper.localName).toBe('div');
    expect(wrapper.getAttribute('data-x')).toBe('a>b &gt; "c"');
    expect(container.textContent).toBe('1234');
    expect(body.querySelectorAll('tr')).toHaveLength(4);
  });
});

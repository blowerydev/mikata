import { bench, describe } from 'vitest';
import { signal } from '@mikata/reactivity';
import { _createFragment, _insert, _setProp, _template, each } from '@mikata/runtime';
import {
  _ssr,
  _ssrAttr,
  _ssrEscape,
  _ssrStyle,
  renderToStaticString,
  renderToStream,
  renderToString,
} from '@mikata/server';
import { createQuery } from '@mikata/store';

let sink = 0;

const rows = Array.from({ length: 100 }, (_, index) => ({
  id: index,
  label: `Row ${index}`,
}));

describe('@mikata/server', () => {
  bench('render static card to string', async () => {
    const { html } = await renderToString(
      () => _template('<article><h1>Hello</h1><p>Static body</p></article>').cloneNode(true),
      { skipQueryCollection: true },
    );
    sink += html.length;
  });

  bench('render keyed list of 100 rows to string', async () => {
    const { html } = await renderToString(() => {
      const [items] = signal(rows);
      const root = _template('<ul></ul>').cloneNode(true) as HTMLElement;
      _insert(
        root,
        () => each(items, (item) => {
          const li = _template('<li> </li>').cloneNode(true) as HTMLElement;
          li.firstChild!.textContent = item.label;
          return li;
        }, undefined, { key: (item) => item.id }),
      );
      return root;
    }, { skipQueryCollection: true });
    sink += html.length;
  });

  bench('render fragment with 100 static children to string', async () => {
    const { html } = await renderToString(() => {
      const children = rows.map((row) => {
        const node = _template('<span> </span>').cloneNode(true) as HTMLElement;
        node.firstChild!.textContent = row.label;
        return node;
      });
      return _createFragment(children);
    }, { skipQueryCollection: true });
    sink += html.length;
  });

  bench('render attribute- and style-heavy 100-row table to string', async () => {
    const { html } = await renderToString(() => {
      const table = _template('<table class="grid"><tbody></tbody></table>').cloneNode(true) as HTMLElement;
      const tbody = table.firstChild as HTMLElement;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]!;
        const tr = _template('<tr class="row"><td class="c1"> </td><td class="c2"> </td><td class="c3"> </td></tr>').cloneNode(true) as HTMLElement;
        _setProp(tr, 'data-id', String(row.id));
        _setProp(tr, 'aria-selected', i % 2 === 0 ? 'true' : 'false');
        _setProp(tr, 'style', { backgroundColor: i % 2 === 0 ? '#fff' : '#f8f8f8', opacity: 1 });
        tr.firstChild!.firstChild!.textContent = row.label;
        tr.firstChild!.nextSibling!.firstChild!.textContent = String(row.id);
        tr.lastChild!.firstChild!.textContent = 'Active';
        tbody.appendChild(tr);
      }
      return table;
    }, { skipQueryCollection: true });
    sink += html.length;
  });

  bench('render attribute- and style-heavy 100-row table via SSR string emitter', () => {
    const { html } = renderToStaticString(() => {
      let body = '';
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i]!;
        body +=
          `<tr class="row"${_ssrAttr('data-id', String(row.id))}${_ssrAttr('aria-selected', i % 2 === 0 ? 'true' : 'false')}${_ssrStyle({ backgroundColor: i % 2 === 0 ? '#fff' : '#f8f8f8', opacity: 1 })}>` +
          `<td class="c1">${_ssrEscape(row.label)}</td>` +
          `<td class="c2">${_ssrEscape(String(row.id))}</td>` +
          `<td class="c3">Active</td></tr>`;
      }
      return _ssr(`<table class="grid"><tbody>${body}</tbody></table>`);
    });
    sink += html.length;
  });

  bench('renderToStream 100-row list with async query', async () => {
    const stream = renderToStream(() => {
      const q = createQuery({
        key: () => 'stream-rows',
        fn: async () => rows,
        retry: false,
      });
      const ul = _template('<ul></ul>').cloneNode(true) as HTMLElement;
      _insert(
        ul,
        () => each(
          () => q.data() ?? [],
          (item) => {
            const li = _template('<li> </li>').cloneNode(true) as HTMLElement;
            li.firstChild!.textContent = item.label;
            return li;
          },
          undefined,
          { key: (item) => item.id },
        ),
      );
      return ul;
    });
    const reader = stream.getReader();
    let bytes = 0;
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
    }
    sink += bytes;
  });
});

void sink;

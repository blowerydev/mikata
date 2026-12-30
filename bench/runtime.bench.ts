import { createRequire } from 'node:module';
import { afterAll, bench, describe } from 'vitest';
import { JSDOM } from 'jsdom';
import * as reactivity from '@mikata/reactivity';
import { createScope, flushSync, signal } from '@mikata/reactivity';
import * as runtime from '@mikata/runtime';
import {
  _createComponent,
  _delegate,
  _insert,
  _setProp,
  _spread,
  _template,
  each,
  hydrate,
  show,
} from '@mikata/runtime';
import { renderToString } from '@mikata/server';
import { mikataJSXPlugin } from '../packages/compiler/src/transform';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.window = dom.window as unknown as Window & typeof globalThis;
globalThis.document = dom.window.document;
globalThis.Node = dom.window.Node;
globalThis.HTMLElement = dom.window.HTMLElement;
globalThis.DocumentFragment = dom.window.DocumentFragment;

let sink = 0;

const cardTemplate = _template(
  '<article class="card"><h2>Title</h2><p>Body</p><button>Open</button></article>',
);

const textRoot = document.createElement('p');
const [textValue, setTextValue] = signal(0);
const textScope = createScope(() => {
  _insert(textRoot, () => textValue());
});
flushSync();

const listRoot = document.createElement('ul');
const listMarker = document.createComment('list');
listRoot.appendChild(listMarker);
const baseItems = Array.from({ length: 300 }, (_, id) => ({ id, label: `Item ${id}` }));
const reversedItems = [...baseItems].reverse();
const [listItems, setListItems] = signal(baseItems);
const listScope = createScope(() => {
  _insert(
    listRoot,
    () => each(
      listItems,
      (item) => {
        const li = document.createElement('li');
        li.textContent = item.label;
        return li;
      },
      undefined,
      { key: (item) => item.id },
    ),
    listMarker,
  );
});
flushSync();
let listReversed = false;

const showRoot = document.createElement('div');
const showMarker = document.createComment('show');
showRoot.appendChild(showMarker);
const [visible, setVisible] = signal(true);
const showScope = createScope(() => {
  _insert(
    showRoot,
    () => show(
      visible,
      () => _template('<strong>Visible</strong>').cloneNode(true),
      () => _template('<em>Hidden</em>').cloneNode(true),
    ),
    showMarker,
  );
});
flushSync();

const propTarget = document.createElement('div');

// 0-reused replacement benchmark for each()
const replaceRoot = document.createElement('ul');
const replaceMarker = document.createComment('replace');
replaceRoot.appendChild(replaceMarker);
const replaceSetA = Array.from({ length: 300 }, (_, id) => ({ id, label: `Row A-${id}` }));
const replaceSetB = Array.from({ length: 300 }, (_, id) => ({ id: id + 300, label: `Row B-${id}` }));
const [replaceItems, setReplaceItems] = signal(replaceSetA);
const replaceScope = createScope(() => {
  _insert(
    replaceRoot,
    () => each(
      replaceItems,
      (item) => {
        const li = _template('<li> </li>').cloneNode(true) as HTMLLIElement;
        li.firstChild!.textContent = item.label;
        return li;
      },
      undefined,
      { key: (item) => item.id },
    ),
    replaceMarker,
  );
});
flushSync();
let replaceToggle = false;

// Static component mount/unmount setup
function StaticBadge(props: { label: string }): Node {
  const span = _template('<span class="badge"> </span>').cloneNode(true) as HTMLSpanElement;
  span.firstChild!.textContent = props.label;
  return span;
}

// Delegated event hit & miss setup
const delegateHost = document.createElement('div');
const delegateInner = document.createElement('div');
const delegateBtn = document.createElement('button');
const delegateMissLeaf = document.createElement('span');
delegateInner.appendChild(delegateBtn);
delegateInner.appendChild(delegateMissLeaf);
delegateHost.appendChild(delegateInner);
document.body.appendChild(delegateHost);
let delegatedHits = 0;
_delegate(delegateBtn, 'click', () => {
  delegatedHits++;
});
// Register mousemove delegation on a separate element so mousemove on
// delegateMissLeaf bubbles all the way to document with zero handler hits.
const delegateOther = document.createElement('div');
_delegate(delegateOther, 'mousemove', () => {
  delegatedHits++;
});

// _spread setup
const spreadTarget = document.createElement('button');
const [spreadTick, setSpreadTick] = signal(0);
const spreadHandler = () => {};
const spreadScope = createScope(() => {
  _spread(spreadTarget, () => ({
    class: spreadTick() % 2 === 0 ? 'btn active' : 'btn',
    title: `Item ${spreadTick()}`,
    'data-index': String(spreadTick()),
    disabled: spreadTick() % 5 === 0,
    onClick: spreadHandler,
  }));
});
flushSync();

// Hydration microbenchmark setup
const hydrateItems = Array.from({ length: 100 }, (_, id) => ({ id, label: `Hydrate ${id}` }));
const [hydrateSignal] = signal(hydrateItems);
function buildHydrateTree(): Node {
  const ul = _template('<ul class="list"></ul>').cloneNode(true) as HTMLUListElement;
  _insert(
    ul,
    () => each(
      hydrateSignal,
      (item) => {
        const li = _template('<li><span> </span></li>').cloneNode(true) as HTMLLIElement;
        _insert(li.firstChild as HTMLElement, () => item.label);
        return li;
      },
      undefined,
      { key: (item) => item.id },
    ),
  );
  return ul;
}
const { html: hydrateListHtml } = await renderToString(buildHydrateTree, {
  skipQueryCollection: true,
});

// Compiled JSX execution benchmark setup
const requireFromCompiler = createRequire(new URL('../packages/compiler/package.json', import.meta.url));
const { transformSync } = requireFromCompiler('@babel/core');
const syntaxTypescript = requireFromCompiler.resolve('@babel/plugin-syntax-typescript');
const compiledSource = `
function ChildBadge(props) {
  return <span class="badge">{props.label}</span>;
}
function CompiledCard(props) {
  return (
    <article class={props.active() ? 'card active' : 'card'} data-count={props.count()}>
      <h2>Counter</h2>
      <p>{props.count()}</p>
      <ChildBadge label="Static" />
    </article>
  );
}
`;
const compiledResult = transformSync(compiledSource, {
  filename: 'bench-fixture.jsx',
  plugins: [
    [syntaxTypescript, { isTSX: true }],
    [mikataJSXPlugin, { labels: false }],
  ],
  sourceMaps: false,
});
const compiledBody = (compiledResult?.code ?? '')
  .replace(/^import\s+[^;]+;\s*$/gm, '') + '\nreturn CompiledCard;';
const runtimeKeys = Object.keys(runtime);
const reactivityKeys = Object.keys(reactivity).filter((k) => !runtimeKeys.includes(k));
const CompiledCard = new Function(
  ...runtimeKeys,
  ...reactivityKeys,
  compiledBody,
)(
  ...runtimeKeys.map((k) => (runtime as Record<string, unknown>)[k]),
  ...reactivityKeys.map((k) => (reactivity as Record<string, unknown>)[k]),
) as (props: { count: () => number; active: () => boolean }) => Node;

const [compiledCount, setCompiledCount] = signal(0);
const [compiledActive, setCompiledActive] = signal(false);
const compiledHost = document.createElement('div');
const compiledScope = createScope(() => {
  compiledHost.appendChild(
    _createComponent(CompiledCard, { count: compiledCount, active: compiledActive }),
  );
});
flushSync();

describe('@mikata/runtime', () => {
  bench('clone static template 1k times', () => {
    let total = 0;
    for (let i = 0; i < 1_000; i++) {
      const node = cardTemplate.cloneNode(true);
      total += node.childNodes.length;
    }
    sink = total;
  });

  bench('update dynamic text 1k times', () => {
    for (let i = 0; i < 1_000; i++) {
      setTextValue((value) => value + 1);
      flushSync();
    }
    sink = textRoot.textContent?.length ?? 0;
  });

  bench('reconcile keyed each reversal of 300 rows', () => {
    listReversed = !listReversed;
    setListItems(listReversed ? reversedItems : baseItems);
    flushSync();
    sink = listRoot.childNodes.length;
  });

  bench('replace all 300 rows in each (0 reused)', () => {
    replaceToggle = !replaceToggle;
    setReplaceItems(replaceToggle ? replaceSetB : replaceSetA);
    flushSync();
    sink = replaceRoot.childNodes.length;
  });

  bench('toggle show branch 1k times', () => {
    for (let i = 0; i < 1_000; i++) {
      setVisible((value) => !value);
      flushSync();
    }
    sink = showRoot.textContent?.length ?? 0;
  });

  bench('set class/style/boolean props 10k times', () => {
    for (let i = 0; i < 10_000; i++) {
      _setProp(propTarget, 'class', { active: i % 2 === 0, muted: i % 3 === 0 });
      _setProp(propTarget, 'style', { transform: `translateX(${i}px)`, opacity: i % 2 ? 0.5 : 1 });
      _setProp(propTarget, 'hidden', i % 5 === 0);
    }
    sink = propTarget.className.length;
  });

  bench('mount and unmount 200 static components', () => {
    const container = document.createElement('div');
    const scope = createScope(() => {
      for (let i = 0; i < 200; i++) {
        _insert(container, () => _createComponent(StaticBadge, { label: `Tag ${i}` }));
      }
    });
    sink = container.childNodes.length;
    scope.dispose();
  });

  bench('dispatch 5k delegated events (hit and miss)', () => {
    for (let i = 0; i < 2_500; i++) {
      delegateBtn.dispatchEvent(new window.MouseEvent('click', { bubbles: true }));
      delegateMissLeaf.dispatchEvent(new window.MouseEvent('mousemove', { bubbles: true }));
    }
    sink = delegatedHits;
  });

  bench('update _spread props 2k times', () => {
    for (let i = 0; i < 2_000; i++) {
      setSpreadTick(i);
      flushSync();
    }
    sink = spreadTarget.className.length;
  });

  bench('hydrate 100-row keyed list', () => {
    const container = document.createElement('div');
    container.innerHTML = hydrateListHtml;
    const dispose = hydrate(buildHydrateTree, container);
    sink = container.firstChild?.childNodes.length ?? 0;
    dispose();
  });

  bench('update compiled JSX component 500 times', () => {
    for (let i = 0; i < 500; i++) {
      setCompiledCount(i);
      setCompiledActive(i % 2 === 0);
      flushSync();
    }
    sink = compiledHost.textContent?.length ?? 0;
  });
});

afterAll(() => {
  textScope.dispose();
  listScope.dispose();
  replaceScope.dispose();
  showScope.dispose();
  spreadScope.dispose();
  compiledScope.dispose();
  delegateHost.remove();
});

void sink;

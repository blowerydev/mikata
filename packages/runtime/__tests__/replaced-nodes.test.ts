import { describe, expect, it } from 'vitest';
import { createScope, flushSync, getCurrentScope, signal, type Scope } from '@mikata/reactivity';
import { _insert, each, portal, render, show, transition, transitionGroup } from '../src/index';
import { _holdNode, _swapNode, followNode, type NodeHolder } from '../src/replaced-nodes';

const element = (tag = 'div') => document.createElement(tag);

/** The holders reached from `holder`, itself included. */
function chain(holder: NodeHolder): number {
  let length = 0;
  for (let h: NodeHolder | null = holder; h; h = h.outer) length++;
  return length;
}

describe('node holders', () => {
  it('updates the holders around the one that swaps, not those inside it', () => {
    const [a, b, c] = [element(), element(), element()];
    const inner = _holdNode(a, null);
    const middle = _holdNode(a, null);
    const outer = followNode({ node: a as Node, scope: null, outer: null });
    _swapNode(inner, b);
    expect([inner.node, middle.node, outer.node]).toEqual([b, b, b]);
    _swapNode(middle, c);
    expect([inner.node, middle.node, outer.node]).toEqual([b, c, c]);
    _swapNode(inner, a);
    expect([inner.node, middle.node, outer.node]).toEqual([a, c, c]);
  });

  it('follows a node again once it is back', () => {
    const [a, b, c] = [element(), element(), element()];
    const inner = _holdNode(a, null);
    const outer = _holdNode(a, null);
    _swapNode(outer, b);
    _swapNode(outer, a);
    _swapNode(inner, c);
    expect(outer.node).toBe(c);
  });

  it('puts the new node in the page, or only notes it when the old one is not there', () => {
    const [a, b, c] = [element(), element(), element()];
    const parent = element('main');
    const holder = _holdNode(a, null);
    _swapNode(holder, b);
    parent.appendChild(holder.node);
    _swapNode(holder, c);
    expect([...parent.childNodes]).toEqual([c]);
  });

  it('forgets disposed holders of a node that is used again', () => {
    const cached = element();
    const content = _holdNode(cached, null);
    const outer = _holdNode(element(), null);
    for (let i = 0; i < 50; i++) {
      let scope!: Scope;
      createScope(() => {
        scope = getCurrentScope()!;
        const branch = _holdNode(element(), scope);
        _swapNode(branch, cached);
        _swapNode(outer, branch.node);
      });
      expect(chain(content)).toBeLessThanOrEqual(4);
      scope.dispose();
      _swapNode(outer, element());
    }
  });

  it('does not link holders in a circle when a node is in two places', () => {
    const [a, b, shared] = [element(), element(), element()];
    const [one, two] = [_holdNode(a, null), _holdNode(b, null)];
    for (let i = 0; i < 5; i++) {
      _swapNode(one, shared);
      _swapNode(two, shared);
      expect(chain(one)).toBeLessThanOrEqual(2);
      expect(chain(two)).toBeLessThanOrEqual(2);
      _swapNode(one, element());
      _swapNode(two, shared);
      _swapNode(one, shared);
      expect(chain(one)).toBeLessThanOrEqual(2);
      _swapNode(two, element());
    }
  });

  describe('a cached node that is shown again and again', () => {
    /** The number of holders on `node`. */
    const holders = (node: Node): number => {
      const first = (node as Node & { __mikata_holder?: NodeHolder }).__mikata_holder;
      return first ? chain(first) : 0;
    };
    const places: Record<string, (on: () => boolean, cached: Node) => Node> = {
      show: (on, cached) => show(on, () => cached),
      row: (on, cached) => each(() => (on() ? [1] : []), () => cached),
      'nested row': (on, cached) => show(on, () => each(() => [1], () => cached)),
      fallback: (on, cached) => each(() => (on() ? [] : [1]), () => element(), () => cached),
      portal: (on, cached) => show(on, () => portal(() => cached, document.body)),
      'multi-root in select': (on, cached) => show(on, () => {
        const fragment = document.createDocumentFragment();
        fragment.append(element('option'), cached);
        return fragment;
      }),
      slot: (on, cached) => {
        const root = element();
        _insert(root, () => (on() ? cached : null));
        return root;
      },
      'slot in a branch': (on, cached) => show(on, () => {
        const root = element();
        _insert(root, () => cached);
        return root;
      }),
      transition: (on, cached) => transition(on, () => cached, { duration: 0, name: 'x' }),
      'transition out-in': (on, cached) => transition(on, () => cached, { duration: 0, name: 'x', mode: 'out-in' }),
      transitionGroup: (on, cached) => transitionGroup(() => (on() ? [1] : []), () => cached),
    };
    it.each(Object.entries(places))('%s', async (_, place) => {
      const [on, setOn] = signal(false);
      const [inner, setInner] = signal(0);
      const container = element('select');
      const option = element('option');
      const dispose = render(() => {
        const cached = show(inner, () => element('b'), () => option);
        const root = element('optgroup');
        _insert(root, () => place(on, cached));
        return root;
      }, container);
      const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
      for (let i = 0; i < 20; i++) {
        setOn(true);
        flushSync();
        if (i > 15) await settle();
        setOn(false);
        flushSync();
        if (i > 15) await settle();
      }
      setOn(true);
      flushSync();
      await settle();
      expect(holders(option)).toBeLessThanOrEqual(5);
      setInner(1);
      flushSync();
      expect(option.isConnected).toBe(false);
      dispose();
    });
  });
});

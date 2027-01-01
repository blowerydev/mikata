/** The cursor that hydration claims the server's nodes with, without components around it. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  adoptNext, atEmptyBranch, beginHydration, buildDetached, claimText, currentFrameParent, endHydration, enterBoundary,
  enterChildren, enterFallback, enteredSlot, findFallback, getAdoptedNodes, insertAtCursor, isDetachedRoot, isForeign,
  isRepaired, lastStaticChild, mayDiffer, moveNode, noteForeign, noteSlot, peekNext, placeBranch, placeDetached,
  placeEmptyBranch, placeListMarker, placeUnclaimed, popFrame, pushFrame, pushRange, removeServerNode, replaceBoundary,
  replaceFallback, replaceServerNode, setAdoptedNodes, setStaticChildren, takeBranchMark, withinBranch, withinList,
} from '../src/adopt';
import { isHydrating, withoutHydration } from '../src/hydration';
import { followNodes, placeNode } from '../src/replaced-nodes';

// @ts-expect-error - define __DEV__ for tests
globalThis.__DEV__ = true;

afterEach(() => { endHydration(); document.body.textContent = ''; });

/** Start hydrating `html`, with the cursor in front of its first node. */
function start(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  beginHydration(root);
  return root;
}
const element = (html: string): Element => {
  const parent = document.createElement('div');
  parent.innerHTML = html;
  return parent.firstElementChild!;
};
const svg = () => document.createElementNS('http://www.w3.org/2000/svg', 'svg');
const comment = (data: string) => document.createComment(data);
/** The HTML of a node, or the text or comment as it would be in HTML. */
const show = (node: Node | null): string | null => node && (node.nodeType === 1 ? (node as Element).outerHTML : node.nodeType === 8 ? `<!--${(node as Comment).data}-->` : (node as Text).data);

describe('adoptNext()', () => {
  it('claims elements, text and comments one after the other', () => {
    start('<b></b> text<!--c--><i></i>');
    expect([adoptNext(), adoptNext(), adoptNext(), adoptNext(), adoptNext()].map(show))
      .toEqual(['<b></b>', ' text', '<!--c-->', '<i></i>', null]);
  });

  it('claims nothing when nothing is hydrated', () => {
    expect([adoptNext(), peekNext(), currentFrameParent(), findFallback(), enterBoundary()]).toEqual([null, null, null, null, null]);
    start('<b></b>');
    endHydration();
    expect(isHydrating()).toBe(false);
    expect([adoptNext(), peekNext(), currentFrameParent()]).toEqual([null, null, null]);
  });

  it('claims nothing in code that runs without hydration', () => {
    start('<p data-mkt-fallback></p>');
    expect(withoutHydration(() => [adoptNext(), peekNext(), currentFrameParent(), findFallback(), enterBoundary()]))
      .toEqual([null, null, null, null, null]);
    expect(show(adoptNext())).toBe('<p data-mkt-fallback=""></p>');
  });

  it('starts anew if the last hydration did not end', () => {
    const root = start('<b></b>');
    pushFrame(root);
    start('<i></i>');
    expect(show(adoptNext())).toBe('<i></i>');
    popFrame();
    expect(currentFrameParent()).toBeNull();
  });

  it('steps over nodes that components never render', () => {
    const root = document.createElement('div');
    root.append(document.createProcessingInstruction('x', 'y'), document.createElement('b'));
    beginHydration(root);
    expect(peekNext()).toBe(root.lastChild);
    expect(adoptNext()).toBe(root.lastChild);
  });

  it('with a tag, steps over text and comments', () => {
    start('text<!--c--><b></b><i></i>');
    expect(show(adoptNext('b'))).toBe('<b></b>');
    expect(show(peekNext())).toBe('<i></i>');
  });

  it('with a tag, steps over an icon, unless that is what it looks for', () => {
    start('<svg></svg><b></b><svg></svg>');
    expect(show(adoptNext('b'))).toBe('<b></b>');
    expect(show(adoptNext('svg'))).toBe('<svg></svg>');
  });

  it('steps over elements that the caller does not accept', () => {
    start('<b></b><i></i>');
    expect(adoptNext('u', (node) => (node as Element).localName === 'u')).toBeNull();
    // The cursor did not move, so what they belong to can still claim them.
    expect(show(peekNext())).toBe('<b></b>');
    expect(show(adoptNext('i', (node) => (node as Element).localName === 'i'))).toBe('<i></i>');
  });

  it('steps over nodes that the server did not render', () => {
    const root = start('<b></b><i></i>');
    noteForeign(root.firstChild!);
    expect(isForeign(root.firstChild!)).toBe(true);
    expect(show(peekNext())).toBe('<i></i>');
    expect(show(adoptNext())).toBe('<i></i>');
  });

  it('in a list, does not look for an element behind the end of the list', () => {
    start('<!--each--><b></b>');
    expect(withinList('each', () => adoptNext('b'))).toBeNull();
    expect(show(adoptNext('b'))).toBe('<b></b>');
  });

  it('in a list, claims the comment after it without a tag', () => {
    start('<!--each-->');
    expect(show(withinList('each', () => adoptNext()))).toBe('<!--each-->');
  });

  it('peekNext() returns the same node without claiming it', () => {
    const root = start('<b></b>');
    expect(peekNext()).toBe(root.firstChild);
    expect(adoptNext()).toBe(root.firstChild);
    expect(peekNext()).toBeNull();
  });
});

describe('frames', () => {
  it('goes to the children of a node and back', () => {
    const root = start('<p><b></b></p><i></i>');
    const p = adoptNext()!;
    pushFrame(p);
    expect(currentFrameParent()).toBe(p);
    expect(show(adoptNext())).toBe('<b></b>');
    expect(adoptNext()).toBeNull();
    popFrame();
    expect(currentFrameParent()).toBe(root);
    expect(show(adoptNext())).toBe('<i></i>');
  });

  it('starts at a child, or at the position of one', () => {
    const root = start('<b></b><i></i><u></u>');
    const first = (at: number | Node | null) => { pushFrame(root, at); const node = show(peekNext()); popFrame(); return node; };
    expect(first(0)).toBe('<b></b>');
    expect(first(2)).toBe('<u></u>');
    expect(first(3)).toBeNull();
    expect(first(root.childNodes[1]!)).toBe('<i></i>');
    expect(first(null)).toBe('<b></b>');
    expect(first(document.createElement('b'))).toBe('<b></b>');
  });

  it('a range ends in front of the node of someone else', () => {
    const root = start('<b></b><i></i><u></u>');
    pushRange(root, root.childNodes[1]!, root.lastChild);
    expect(show(adoptNext())).toBe('<i></i>');
    expect([adoptNext(), adoptNext('u'), peekNext()]).toEqual([null, null, null]);
  });

  it('knows where the client may render something else', () => {
    const root = start('<b></b>');
    expect(mayDiffer()).toBe(false);
    pushFrame(root);
    expect(mayDiffer()).toBe(false);
    pushFrame(root, 0, true);
    expect(mayDiffer()).toBe(true);
    popFrame();
    pushRange(root, null, null);
    expect(mayDiffer()).toBe(true);
    endHydration();
    expect(mayDiffer()).toBe(false);
  });

  it('enterChildren() leaves the last elements to what follows the children', () => {
    const root = start('<b></b><i></i>text<u></u>');
    adoptNext();
    expect(enterChildren(root, 1)).toEqual({ before: root.firstChild, end: root.lastChild });
    expect([adoptNext(), adoptNext(), adoptNext()].map(show)).toEqual(['<i></i>', 'text', null]);
    popFrame();
    expect(show(adoptNext())).toBe('<u></u>');
  });

  it('enterChildren() does not count what the server did not render', () => {
    const root = start('<b></b><u></u><s></s>');
    noteForeign(root.lastChild!);
    expect(enterChildren(root, 1).end).toBe(root.childNodes[1]);
  });

  it('enterChildren() counts no elements in front of the cursor', () => {
    const root = start('<b></b><i></i>');
    adoptNext();
    expect(enterChildren(root, 2).end).toBe(root.lastChild);
  });

  it('enterChildren() is behind the last node if nothing is left', () => {
    const root = start('<b></b><i></i>');
    adoptNext();
    adoptNext();
    expect(enterChildren(root, 0)).toEqual({ before: root.lastChild, end: null });
  });

  it('enterChildren() goes to an element that has no frame yet', () => {
    const root = start('<p><b></b><i></i></p>');
    const p = adoptNext()!;
    expect(enterChildren(p, 0)).toEqual({ before: null, end: null });
    expect(show(adoptNext())).toBe('<b></b>');
    popFrame();
    expect(currentFrameParent()).toBe(root);
  });
});

describe('the slots of the server', () => {
  const marked = (content: string, tag = 'p') => `<${tag} data-mkt-slots>${content}</${tag}>`;

  it('takes the comments off a single node', () => {
    const root = start(marked('a<!--mkt-slot-->b<!--/mkt-slot-->c<!--mkt-slot--><b></b><!--/mkt-slot-->'));
    const p = root.firstElementChild!;
    expect([...p.childNodes].map(show)).toEqual(['a', 'b', 'c', '<b></b>']);
    expect(p.hasAttribute('data-mkt-slots')).toBe(false);
    expect(start(marked('<!--mkt-slot--><!--each--><!--/mkt-slot-->')).innerHTML).toBe('<p><!--each--></p>');
  });

  it('puts several nodes, or none, in an element', () => {
    const root = start(marked('<!--mkt-slot--><i></i>t<!--/mkt-slot--><!--mkt-slot--><!--/mkt-slot--><b></b>'));
    expect(root.innerHTML).toBe('<p><mkt-slot><i></i>t</mkt-slot><mkt-slot></mkt-slot><b></b></p>');
  });

  it('does not take another comment for the end of one', () => {
    const root = start(marked('<!--mkt-slot-->a<!--c--><!--/mkt-slot--><b></b>'));
    expect(root.innerHTML).toBe('<p><mkt-slot>a<!--c--></mkt-slot><b></b></p>');
  });

  it('does not take the end of an empty slot in it for its own', () => {
    const root = start(marked('<!--mkt-slot--><!--mkt-slot title="in"--><!--/mkt-slot--><!--/mkt-slot--><b></b>'));
    expect(root.innerHTML).toBe('<p><mkt-slot><mkt-slot title="in"></mkt-slot></mkt-slot><b></b></p>');
  });

  it('keeps the nodes themselves', () => {
    const root = document.createElement('div');
    root.innerHTML = marked('<!--mkt-slot--><i></i><b></b><!--/mkt-slot-->');
    const nodes = [...root.querySelectorAll('i, b')];
    beginHydration(root);
    expect([...root.querySelectorAll('i, b')].every((node, i) => node === nodes[i])).toBe(true);
  });

  it('reads slots in slots, with their attributes', () => {
    const root = start(marked('<!--mkt-slot data-mkt-branch="2"--><!--mkt-slot title="&quot;&lt;&amp;gt;&gt;" hidden--><i></i><b></b><!--/mkt-slot--><u></u><!--/mkt-slot-->'));
    const outer = root.querySelector('mkt-slot')!;
    const inner = outer.firstElementChild!;
    expect(outer.getAttribute('data-mkt-branch')).toBe('2');
    expect([inner.localName, inner.getAttribute('title'), inner.getAttribute('hidden')]).toEqual(['mkt-slot', '"<&gt;>', '']);
    expect([inner.children.length, outer.children.length]).toEqual([2, 2]);
  });

  it('reads a <div> of the runtime', () => {
    const root = start(marked('<!--mkt-slot div style="display:none"--><i></i><!--/mkt-slot-->'));
    expect(root.innerHTML).toBe('<p><div style="display:none"><i></i></div></p>');
  });

  it('leaves other comments and elements without the attribute alone', () => {
    const html = '<p><!--mkt-slot--><i></i><b></b><!--/mkt-slot--></p>';
    expect(start(html).innerHTML).toBe(html);
    expect(start(marked('<!--mkt-slots-->a<!--/mkt-slot--><!--c-->')).innerHTML).toBe('<p><!--mkt-slots-->a<!--/mkt-slot--><!--c--></p>');
  });

  it('unwraps them at the end where they would hide their content', () => {
    const content = '<!--mkt-slot--><option>a</option><option>b</option><!--/mkt-slot-->';
    const root = start(marked(content, 'select') + marked('<!--mkt-slot--><i></i><b></b><!--/mkt-slot-->'));
    expect(root.querySelector('select')!.options).toHaveLength(0);
    endHydration();
    expect(root.querySelector('select')!.options).toHaveLength(2);
    expect(root.querySelector('select')!.innerHTML).toBe('<option>a</option><option>b</option><!--branch-->');
    expect(root.querySelector('p')!.innerHTML).toBe('<mkt-slot><i></i><b></b></mkt-slot>');
  });

  it('tells what keeps one that it is unwrapped', () => {
    const root = start(marked('<!--mkt-slot--><option>a</option><option>b</option><!--/mkt-slot-->', 'select'));
    const row = followNodes([root.querySelector('mkt-slot')!]);
    endHydration();
    expect(row).toEqual([root.querySelector('select')!.lastChild]);
  });

  it('unwraps one that is moved to where it would hide its content', () => {
    const root = start(marked('<!--mkt-slot--><option>a</option><option>b</option><!--/mkt-slot-->'));
    endHydration();
    const select = document.createElement('select');
    placeNode(select, root.querySelector('mkt-slot')!, null);
    expect(select.options).toHaveLength(2);
  });

  it('unwraps those that take the place of nodes of the server', () => {
    const slot = () => {
      const node = document.createElement('mkt-slot');
      node.innerHTML = '<option>new</option>';
      return node;
    };
    const ways: [name: string, html: string, place: () => void][] = [
      ['insertAtCursor', '', () => insertAtCursor(slot())],
      ['placeBranch', '<option>old</option>', () => placeBranch(slot())],
      ['replaceBoundary', '<option>old</option>', () => replaceBoundary(slot(), enterBoundary()!)],
      ['replaceFallback', '<option data-mkt-fallback>old</option>', () => replaceFallback(slot(), findFallback()!)],
      ['placeDetached', '<mkt-slot></mkt-slot>', () => placeDetached(slot())],
    ];
    for (const [name, html, place] of ways) {
      const select = document.createElement('select');
      // jsdom's parser drops unknown elements in a select.
      select.append(...element(`<p>${html.replaceAll('option', 'o-')}</p>`).childNodes);
      beginHydration(select);
      place();
      expect([name, select.querySelectorAll('mkt-slot').length]).toEqual([name, 1]);
      endHydration();
      expect([name, select.innerHTML]).toEqual([name, '<option>new</option><!--branch-->']);
    }
  });

  it('unwraps only slots, and only those it was told about', () => {
    const root = start('<select></select>');
    const select = root.firstElementChild!;
    const [known, unknown] = [document.createElement('mkt-slot'), document.createElement('mkt-slot')];
    select.append(known, unknown);
    noteSlot(known);
    noteSlot(select);
    endHydration();
    expect([known.isConnected || known.parentNode === select, unknown.parentNode === select]).toEqual([false, true]);
    // It is told about them once for each hydration.
    select.append(known);
    endHydration();
    expect(known.parentNode).toBe(select);
  });

  it('knows whether the cursor is in one', () => {
    const root = start('<mkt-slot data-mkt-branch="2"></mkt-slot>');
    expect(enteredSlot()).toBeNull();
    const slot = adoptNext() as Element;
    pushFrame(slot);
    expect(enteredSlot()).toBe(slot);
    expect([takeBranchMark(slot), slot.getAttribute('data-mkt-branch')]).toEqual([true, '1']);
    expect([takeBranchMark(slot), slot.getAttribute('data-mkt-branch')]).toEqual([true, null]);
    expect(takeBranchMark(slot)).toBe(false);
    expect(root.contains(slot)).toBe(true);
  });
});

describe('nodes that differ from those of the server', () => {
  it('puts a new node at the cursor', () => {
    const root = start('<b></b><i></i>');
    adoptNext();
    expect(isRepaired()).toBe(false);
    insertAtCursor(document.createElement('u'));
    expect(root.innerHTML).toBe('<b></b><u></u><i></i>');
    expect(isRepaired()).toBe(true);
    expect(show(peekNext())).toBe('<i></i>');
  });

  it('a comment is no repair, and each hydration starts without one', () => {
    const root = start('');
    insertAtCursor(comment('c'));
    expect([root.innerHTML, isRepaired()]).toEqual(['<!--c-->', false]);
    insertAtCursor(document.createElement('u'));
    expect(isRepaired()).toBe(true);
    start('');
    expect(isRepaired()).toBe(false);
  });

  it('puts it in front of the end of a range', () => {
    const root = start('<b></b><i></i>');
    pushRange(root, root.lastChild, root.lastChild);
    insertAtCursor(document.createElement('u'));
    expect(root.innerHTML).toBe('<b></b><u></u><i></i>');
  });

  it('moves the cursor and the end of a range off a node that it removes', () => {
    const root = start('<b></b><i></i><u></u>');
    const [b, i] = root.children;
    pushRange(root, b!, i!);
    removeServerNode(i!);
    expect(isRepaired()).toBe(true);
    removeServerNode(b!);
    expect(root.innerHTML).toBe('<u></u>');
    // It is still someone else's.
    expect(peekNext()).toBeNull();
    popFrame();
    expect(show(peekNext())).toBe('<u></u>');
  });

  it('leaves the cursor where it is if it removes a later node', () => {
    const root = start('<b></b><i></i><u></u>');
    removeServerNode(root.childNodes[1]!);
    expect(show(peekNext())).toBe('<b></b>');
  });

  it('moves the cursor behind a node that it replaces', () => {
    const root = start('<svg></svg><b></b>');
    const icon = svg();
    replaceServerNode(icon, root.firstChild!);
    expect(root.firstChild).toBe(icon);
    expect(show(adoptNext())).toBe('<b></b>');
  });

  it('remembers how many children a template has, until the end', () => {
    const root = start('<b></b><i></i>');
    expect(lastStaticChild(root)).toBeNull();
    setStaticChildren(root, 1);
    expect(lastStaticChild(root)).toBe(root.firstChild);
    setStaticChildren(root, 5);
    expect(lastStaticChild(root)).toBeNull();
    setStaticChildren(root, 1);
    endHydration();
    expect(lastStaticChild(root)).toBeNull();
  });

  it('remembers which nodes a value stands for, until the end', () => {
    const root = start('<b></b><i></i>');
    const fragment = document.createDocumentFragment();
    expect(getAdoptedNodes(fragment)).toEqual([fragment]);
    setAdoptedNodes(fragment, [...root.childNodes]);
    noteForeign(root.firstChild!);
    expect(getAdoptedNodes(fragment)).toEqual([...root.childNodes]);
    endHydration();
    expect(getAdoptedNodes(fragment)).toEqual([fragment]);
    expect(isForeign(root.firstChild!)).toBe(false);
  });
});

describe('moveNode()', () => {
  it('keeps the state of a node in the page where the browser can', () => {
    const parent = document.createElement('p') as HTMLElement & { moveBefore?: unknown };
    const node = document.createElement('b');
    const moveBefore = parent.moveBefore = vi.fn();
    moveNode(parent, node, null);
    expect(moveBefore).not.toHaveBeenCalled();
    expect(node.parentNode).toBe(parent);
    document.body.append(parent, node);
    moveNode(parent, node, null);
    expect(moveBefore).toHaveBeenCalledWith(node, null);
    // Neither of the two may be out of the page.
    moveBefore.mockClear();
    moveNode(parent, document.createElement('i'), null);
    parent.remove();
    document.body.append(node);
    moveNode(parent, node, null);
    expect(moveBefore).not.toHaveBeenCalled();
    expect(parent.innerHTML).toBe('<i></i><b></b>');
  });

  it('goes in front of a node in other browsers', () => {
    const parent = element('<p><i></i></p>');
    moveNode(parent, document.createElement('b'), parent.firstChild);
    expect(parent.innerHTML).toBe('<b></b><i></i>');
  });
});

describe('branches', () => {
  it('claims only one node in a branch', () => {
    start('text<b></b><b id="next"></b>');
    withinBranch(() => {
      expect(show(adoptNext('b'))).toBe('<b></b>');
      expect(adoptNext('b')).toBeNull();
    });
    expect(show(adoptNext('b'))).toBe('<b id="next"></b>');
  });

  it('lets go of the limit when a branch throws', () => {
    start('<b></b><i></i>');
    expect(() => withinBranch(() => { throw new Error('x'); })).toThrow('x');
    adoptNext();
    expect(show(adoptNext())).toBe('<i></i>');
  });

  it('a branch that was empty on the server cannot claim what follows', () => {
    start('<!--show:empty--><b></b>');
    expect(withinBranch(() => adoptNext('b'))).toBeNull();
  });

  it('a branch does not reach behind the end of a range', () => {
    const root = start('text<b></b><b></b>');
    pushRange(root, root.firstChild, root.childNodes[1]!);
    expect(withinBranch(() => adoptNext('b'))).toBeNull();
    pushRange(root, null, root.childNodes[1]!);
    expect(withinBranch(() => adoptNext())).toBeNull();
  });

  it('a row does not reach behind the end of its list', () => {
    const root = start('<!--each--><b></b>');
    withinList('each', () => withinBranch(() => { expect(adoptNext('b')).toBeNull(); }));
    expect(root.innerHTML).toBe('<!--each--><b></b>');
  });

  it.each(['show', 'show:empty', 'switch', 'switch:empty', 'dynamic', 'transition:empty', 'empty'])('knows <!--%s--> as an empty branch', (data) => {
    start(`<!--${data}-->`);
    expect(atEmptyBranch()).toBe(true);
  });

  it.each(['<!--each-->', '<!--slot-->', '<!--showing-->', '<b></b>', 'show', ''])('knows that %s is none', (html) => {
    start(html);
    expect(atEmptyBranch()).toBe(false);
  });

  it('replaces what the server has for the branch', () => {
    const root = start('<b></b><i></i>');
    placeBranch(document.createElement('u'));
    expect(root.innerHTML).toBe('<u></u><i></i>');
    expect(show(peekNext())).toBe('<i></i>');
  });

  it('replaces an empty branch, but no other comment', () => {
    const root = start('<!--show:empty--><!--each-->');
    placeBranch(document.createElement('u'));
    placeBranch(document.createElement('s'));
    expect(root.innerHTML).toBe('<u></u><s></s><!--each-->');
  });

  it('empty text takes no place, as the server writes nothing for it', () => {
    const root = start('<b></b>');
    placeBranch(document.createTextNode(''));
    expect([root.childNodes.length, show(peekNext())]).toEqual([2, '<b></b>']);
  });

  it('puts the marker of an empty branch in place of that of the server', () => {
    const root = start('left over<!--show:empty--><b></b>');
    const marker = comment('show:empty');
    placeEmptyBranch(marker);
    expect(root.childNodes[1]).toBe(marker);
    expect(root.innerHTML).toBe('left over<!--show:empty--><b></b>');
    expect(show(peekNext())).toBe('<b></b>');
  });

  it('puts it in place of the branch that the server rendered', () => {
    const root = start('<b></b><!--show:empty-->');
    placeEmptyBranch(comment('empty'));
    expect(root.innerHTML).toBe('<!--empty--><!--show:empty-->');
  });
});

describe('placeListMarker()', () => {
  it('takes the place of that of the server, and removes rows that are left', () => {
    const root = start('<b></b><i></i><u></u><!--each--><s></s>');
    noteForeign(root.childNodes[2]!);
    adoptNext();
    const marker = comment('each');
    placeListMarker(marker);
    expect(root.innerHTML).toBe('<b></b><u></u><!--each--><s></s>');
    expect(marker.parentNode).toBe(root);
    expect(show(peekNext())).toBe('<s></s>');
    expect(isRepaired()).toBe(true);
  });

  it('goes to the cursor if the server has no such list', () => {
    const root = start('<b></b><!--each-->');
    placeListMarker(comment('other'));
    pushRange(root, root.childNodes[1]!, root.lastChild);
    placeListMarker(comment('each'));
    expect(root.innerHTML).toBe('<!--other--><!--each--><b></b><!--each-->');
  });
});

describe('error boundaries', () => {
  it('enters the first element, and moves the cursor there', () => {
    const root = start('text<svg></svg><b></b><i></i>');
    expect(enterBoundary()).toEqual({ parent: root, before: root.childNodes[1], after: root.lastChild });
    expect(show(peekNext())).toBe('<b></b>');
  });

  it('enters a marked node first, and takes one boundary off the mark', () => {
    const root = start('text<!--mkt-boundary:2 empty--><b></b>');
    const mark = root.childNodes[1] as Comment;
    enterBoundary();
    expect([peekNext(), mark.data]).toEqual([mark, 'mkt-boundary:1 empty']);
    enterBoundary();
    expect(mark.data).toBe('empty');
  });

  it('is all of a marked slot that the caller entered', () => {
    start('<mkt-slot data-mkt-boundary="1"><b></b></mkt-slot>');
    const slot = adoptNext() as Element;
    pushFrame(slot);
    expect(enterBoundary()).toEqual({ parent: slot, before: null, after: null });
    expect(slot.hasAttribute('data-mkt-boundary')).toBe(false);
  });

  it('is at the end if the server has nothing more', () => {
    const root = start('<b></b><i></i>');
    pushRange(root, null, root.lastChild);
    expect(enterBoundary()).toEqual({ parent: root, before: root.firstChild, after: root.lastChild });
    popFrame();
    pushRange(root, null, null);
    expect(enterBoundary()).toEqual({ parent: root, before: root.lastChild, after: null });
  });

  it('puts a fallback in place of the children', () => {
    const root = start('<b></b><i></i><u></u>');
    const content = enterBoundary()!;
    insertAtCursor(document.createElement('s'));
    replaceBoundary(element('<p>failed</p>'), content);
    expect(root.innerHTML).toBe('<p>failed</p><i></i><u></u>');
    expect(show(peekNext())).toBe('<i></i>');
  });

  it('leaves what comes before the children', () => {
    const root = start('<svg></svg>text<b></b><i></i>');
    replaceBoundary(element('<p></p>'), enterBoundary()!);
    expect(root.innerHTML).toBe('<svg></svg>text<p></p><i></i>');
  });

  it('puts it in place of all in a slot, with the marks of branches that did not run', () => {
    const root = start('<mkt-slot data-mkt-boundary="1" data-mkt-branch="1"><b></b><i></i></mkt-slot>');
    pushFrame(adoptNext()!);
    replaceBoundary(element('<p></p>'), enterBoundary()!);
    expect(root.innerHTML).toBe('<mkt-slot><p></p></mkt-slot>');
    expect(peekNext()).toBeNull();
  });

  it('goes by the cursor if the children replaced the next sibling', () => {
    const root = start('<b></b><i></i><u></u>');
    const content = enterBoundary()!;
    adoptNext();
    placeBranch(document.createElement('s'));
    replaceBoundary(element('<p></p>'), content);
    expect(root.innerHTML).toBe('<p></p><u></u>');
  });
});

describe('fallbacks of the server', () => {
  const fallback = '<p data-mkt-fallback>failed</p>';

  it('finds one at the cursor, behind text and icons', () => {
    const root = start(`text<svg></svg>${fallback}`);
    expect(findFallback()).toBe(root.lastChild);
  });

  it('does not take that of a later boundary', () => {
    start(`<b></b>${fallback}`);
    expect(findFallback()).toBeNull();
    start(`<!--mkt-boundary:1 empty-->${fallback}`);
    expect(findFallback()).toBeNull();
  });

  it('in a slot, tells its own from that of an inner boundary', () => {
    start('<mkt-slot data-mkt-fallback></mkt-slot>');
    const own = adoptNext()!;
    pushFrame(own);
    expect(findFallback()).toBe(own);
    start(`<mkt-slot data-mkt-boundary="1">${fallback}</mkt-slot>`);
    pushFrame(adoptNext()!);
    expect(findFallback()).toBeNull();
  });

  it('goes there to adopt it', () => {
    const root = start(`text${fallback}`);
    enterFallback(findFallback()!);
    expect(show(peekNext())).toBe('<p>failed</p>');
    expect(root.innerHTML).toBe('text<p>failed</p>');
  });

  it('stays in one that the caller entered', () => {
    start('<mkt-slot data-mkt-fallback><b></b></mkt-slot>');
    const slot = adoptNext() as Element;
    pushFrame(slot);
    enterFallback(slot);
    expect(show(peekNext())).toBe('<b></b>');
  });

  it('puts the children in its place', () => {
    const root = start(`<svg></svg>${fallback}<i></i>`);
    replaceFallback(element('<b></b>'), findFallback()!);
    expect(root.innerHTML).toBe('<svg></svg><b></b><i></i>');
    expect(show(peekNext())).toBe('<i></i>');
  });

  it('puts them in place of their own copy, if that comes before', () => {
    const root = start(`text<svg></svg>${fallback}`);
    const icon = svg();
    replaceFallback(icon, findFallback()!);
    expect([root.childNodes[1] === icon, root.children.length]).toEqual([true, 2]);
    expect(show(peekNext())).toBe(element(fallback).outerHTML);
  });

  it('puts them in a slot that the caller entered', () => {
    const root = start('<mkt-slot data-mkt-fallback data-mkt-boundary="1" data-mkt-branch="1"><p></p>failed</mkt-slot>');
    const slot = adoptNext() as Element;
    pushFrame(slot);
    replaceFallback(element('<b></b>'), slot);
    expect(root.innerHTML).toBe('<mkt-slot><b></b></mkt-slot>');
    expect(peekNext()).toBeNull();
  });
});

describe('nodes that are built away from the cursor', () => {
  it('are built fresh, and known until they have a place', () => {
    start('<b></b>');
    const node = buildDetached(() => { expect(isHydrating()).toBe(false); return element('<b></b>').cloneNode() as Element; });
    expect(isHydrating()).toBe(true);
    expect([isDetachedRoot(node), isDetachedRoot(document.createElement('b')), isDetachedRoot(null), isDetachedRoot('b')])
      .toEqual([true, false, false, false]);
    document.body.append(node);
    expect(isDetachedRoot(node)).toBe(false);
  });

  it('may be in an array, next to other values', () => {
    start('');
    const [node, text, nothing] = buildDetached(() => [document.createElement('b'), 'text', null]);
    expect([isDetachedRoot(node), isDetachedRoot(text), isDetachedRoot(nothing)]).toEqual([true, false, false]);
  });

  it('are nothing special when nothing is hydrated', () => {
    const node = buildDetached(() => document.createElement('b'));
    start('');
    expect(isDetachedRoot(node)).toBe(false);
  });

  it('take the place of the copy of the server', () => {
    const root = start('<b>server</b><i></i>');
    const node = buildDetached(() => document.createElement('b'));
    expect(placeDetached(node)).toEqual([node]);
    expect(root.innerHTML).toBe('<b></b><i></i>');
    expect(show(peekNext())).toBe('<i></i>');
    node.remove();
    expect(isDetachedRoot(node)).toBe(false);
  });

  it('are put in front of other nodes', () => {
    const root = start('<!--a--><i></i>');
    placeDetached(comment('b'));
    expect(root.innerHTML).toBe('<!--b--><!--a--><i></i>');
    placeDetached(comment('a'));
    expect(root.innerHTML).toBe('<!--b--><!--a--><i></i>');
  });

  it('a fragment stands for its children', () => {
    const root = start('<b></b><i></i>');
    const fragment = document.createDocumentFragment();
    const children = [document.createElement('b'), document.createElement('u')];
    fragment.append(...children);
    expect(placeDetached(fragment)).toEqual(children);
    expect(getAdoptedNodes(fragment)).toEqual(children);
    expect(root.innerHTML).toBe('<b></b><u></u><i></i>');
  });
});

describe('text and nodes that claimed nothing', () => {
  it('splits text that the browser read as one', () => {
    const root = start('one two<b></b>');
    const text = root.firstChild;
    expect(claimText('one')).toBe(text);
    expect(show(claimText(' two'))).toBe(' two');
    expect([...root.childNodes].map(show)).toEqual(['one', ' two', '<b></b>']);
    expect(show(peekNext())).toBe('<b></b>');
  });

  it('does not claim other text, or none', () => {
    const root = start('one');
    expect([claimText('two'), claimText('one two'), claimText('')]).toEqual([null, null, null]);
    expect([root.childNodes.length, show(peekNext())]).toEqual([1, 'one']);
    start('<b>one</b>');
    expect(claimText('one')).toBeNull();
  });

  it('puts text, comments and icons in place of their copies', () => {
    const root = start('one two<!--empty--><svg></svg><b></b>');
    const nodes = [document.createTextNode('one'), document.createTextNode(' two'), comment('empty'), svg()];
    nodes.forEach(placeUnclaimed);
    expect([...root.childNodes].slice(0, 4).every((node, i) => node === nodes[i])).toBe(true);
    expect([root.childNodes.length, show(peekNext())]).toEqual([5, '<b></b>']);
  });

  it('leaves a node alone that has no copy, a place already, or is another element', () => {
    const root = start('<!--a--><b></b>');
    const [other, placed, b] = [comment('b'), comment('a'), document.createElement('b')];
    document.body.append(placed);
    for (const node of [other, placed, b]) placeUnclaimed(node);
    expect([other.parentNode, placed.parentNode, b.parentNode]).toEqual([null, document.body, null]);
    expect(peekNext()).toBe(root.firstChild);
  });
});

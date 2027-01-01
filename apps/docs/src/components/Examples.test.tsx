import { expect, it } from 'vitest';
import { flushSync } from '@mikata/reactivity';
import { _setSSR, hydrate, render } from '@mikata/runtime';
import { DateExample, FormExample, MenuExample } from './Examples';

// Render like the server, and reparse the HTML before hydration to drop listeners
// and empty Text nodes, just as a browser does when loading a prerendered page.
// `renderToString()` has a document of its own, which templates can't change to.
function roundTrip(view: () => Node, check: (root: HTMLElement) => void) {
  const root = document.createElement('div');
  document.body.append(root);
  try {
    _setSSR(true);
    const dispose = render(view, root);
    flushSync();
    _setSSR(false);
    // Match serializeNode's treatment of empty compiler anchors.
    const html = root.innerHTML.replaceAll('<!---->', '');
    dispose();
    root.innerHTML = html;
    const before = root.querySelector('.playground-preview');
    const detach = hydrate(view, root);
    try {
      flushSync();
      expect(root.querySelector('.playground-preview')).toBe(before);
      check(before as HTMLElement);
    } finally {
      detach();
    }
  } finally {
    _setSSR(false);
    root.remove();
  }
}

it('validates after hydrating an initially empty output', () => {
  roundTrip(FormExample, root => {
    const submit = root.querySelector('button')!;
    submit.click();
    flushSync();
    expect(root.textContent).toContain('Use at least three characters.');
    const input = root.querySelector('input')!;
    input.value = 'Mikata';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();
    submit.click();
    flushSync();
    expect(root.querySelector('output')?.textContent).toBe('Name accepted');
  });
});

it('adopts the visible menu trigger and skips disabled actions', () => {
  roundTrip(MenuExample, root => {
    const button = root.querySelector('button')!;
    button.focus();
    for (const key of ['ArrowDown', 'ArrowUp']) {
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    }
    expect(document.activeElement?.textContent).toBe('Duplicate');
    (document.activeElement as HTMLElement).click();
    flushSync();
    expect(root.querySelector('output')?.textContent).toBe('Duplicate selected');
    expect(document.activeElement).toBe(button);
  });
});

it('selects a day in the hydrated calendar', () => {
  roundTrip(DateExample, root => {
    root.querySelector('input')!.focus();
    flushSync();
    root.querySelector<HTMLButtonElement>('[role=gridcell]:not([data-outside])')!.click();
    flushSync();
    expect(root.querySelector('output')?.textContent).toContain(' 1, ');
  });
});

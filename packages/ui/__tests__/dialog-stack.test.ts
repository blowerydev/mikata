import { createScope } from '@mikata/reactivity';
import { expect, it, vi } from 'vitest';
import { Drawer } from '../src/components/Drawer';
import { Modal } from '../src/components/Modal';

function press(key: string, shiftKey = false) {
  document.dispatchEvent(new KeyboardEvent('keydown', { key, shiftKey, cancelable: true }));
}

it('keeps nested input, background and focus restoration with the active panel', async () => {
  const trigger = document.createElement('button');
  const hidden = document.createElement('div');
  hidden.setAttribute('inert', '');
  const extra = document.createElement('div');
  document.body.append(trigger, hidden);
  trigger.focus();
  document.body.style.overflow = 'auto';
  const launch = document.createElement('button');
  const outerClose = vi.fn();
  const outer = createScope(() => {
    Drawer({ title: 'Tools', children: launch, onClose: outerClose });
  });
  launch.focus();
  const last = document.createElement('button');
  const close = vi.fn();
  const inner = createScope(() => {
    Modal({ title: 'Save', children: last, onClose: close });
  });
  try {
    document.body.append(extra);
    await Promise.resolve();
    expect(extra.hasAttribute('inert')).toBe(true);
    expect(trigger.hasAttribute('inert')).toBe(true);
    expect(launch.closest('[inert]')).toBeTruthy();
    const first = document.querySelector('.mkt-modal__close');
    expect(document.activeElement).toBe(first);
    press('Tab', true);
    expect(document.activeElement).toBe(last);
    press('Tab');
    expect(document.activeElement).toBe(first);
    document.querySelector<HTMLElement>('.mkt-drawer__overlay')!.click();
    press('Escape');
    expect(close).toHaveBeenCalledTimes(1);
    expect(outerClose).not.toHaveBeenCalled();
    inner.dispose();
    expect(document.activeElement).toBe(launch);
    expect(document.body.style.overflow).toBe('hidden');
    press('Escape');
    expect(outerClose).toHaveBeenCalledTimes(1);
    outer.dispose();
    expect(document.activeElement).toBe(trigger);
    expect(document.body.style.overflow).toBe('auto');
    expect(hidden.hasAttribute('inert')).toBe(true);
    expect(extra.hasAttribute('inert')).toBe(false);
  } finally {
    inner.dispose();
    outer.dispose();
    document.body.style.overflow = '';
    trigger.remove();
    extra.remove();
    hidden.remove();
  }
});

it('handles a locked, empty panel and out-of-order disposal', () => {
  const trigger = document.createElement('button');
  document.body.append(trigger);
  trigger.focus();
  const onClose = vi.fn();
  const outer = createScope(() => { Modal({ children: document.createElement('div'), onClose }); });
  const inner = createScope(() => {
    Drawer({ children: document.createElement('div'), onClose, withCloseButton: false, closeOnEscape: false });
  });
  try {
    press('Escape');
    expect(onClose).not.toHaveBeenCalled();
    outer.dispose();
    press('Tab');
    expect(document.activeElement).toBe(document.querySelector('.mkt-drawer__content'));
    inner.dispose();
    expect(document.activeElement).toBe(trigger);
  } finally {
    inner.dispose();
    outer.dispose();
    trigger.remove();
  }
});

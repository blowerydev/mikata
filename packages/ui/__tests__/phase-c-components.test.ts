import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, signal } from '@mikata/reactivity';
import { render } from '@mikata/runtime';
import {
  AppShell,
  Card,
  CardSection,
  CheckboxGroup,
  ConfirmModal,
  confirmDialog,
  Dropzone,
  EmptyState,
  Modal,
  RadioGroup,
  Spotlight,
  createSpotlight,
  Table,
  toast,
} from '../src';

let container: HTMLElement;
let dispose: (() => void) | undefined;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  toast.closeAll();
  container.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function mount(build: () => Node) {
  dispose = render(build, container);
}

describe('EmptyState', () => {
  it('renders icon, title, description, and action with size and variant', () => {
    const icon = document.createElement('span');
    icon.textContent = '★';
    const btn = document.createElement('button');
    btn.textContent = 'Create';
    mount(() => EmptyState({
      icon,
      title: 'No projects yet',
      description: 'Create your first workspace to get started.',
      action: btn,
      size: 'lg',
      variant: 'bordered',
    }));

    const root = container.querySelector('.mkt-empty-state') as HTMLElement;
    expect(root.dataset.size).toBe('lg');
    expect(root.dataset.variant).toBe('bordered');
    expect(root.querySelector('.mkt-empty-state__title')?.textContent).toBe('No projects yet');
    expect(root.querySelector('.mkt-empty-state__description')?.textContent).toContain('first workspace');
    expect(root.querySelector('.mkt-empty-state__action button')?.textContent).toBe('Create');
  });
});

describe('ConfirmModal & confirmDialog', () => {
  it('renders role=alertdialog, aria-describedby, safe Cancel initial focus, and danger confirm button', () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    mount(() => ConfirmModal({
      title: 'Delete project?',
      description: 'This cannot be undone.',
      intent: 'danger',
      confirmLabel: 'Delete',
      cancelLabel: 'Keep',
      onConfirm,
      onCancel,
    }));

    const dialog = document.body.querySelector('[role="alertdialog"]') as HTMLElement;
    expect(dialog).toBeTruthy();
    expect(dialog.getAttribute('aria-describedby')).toBeTruthy();

    const buttons = dialog.querySelectorAll<HTMLButtonElement>('.mkt-confirm-modal__actions button');
    expect(buttons[0]!.textContent).toContain('Keep');
    expect(document.activeElement).toBe(buttons[0]);
    expect(buttons[1]!.dataset.color).toBe('red');

    buttons[1]!.click();
    expect(onConfirm).toHaveBeenCalledTimes(1);
    buttons[0]!.click();
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('confirmDialog resolves true on confirm and false on cancel', async () => {
    const p1 = confirmDialog({ title: 'Proceed?', confirmLabel: 'Yes', cancelLabel: 'No' });
    const btns1 = document.body.querySelectorAll<HTMLButtonElement>('.mkt-confirm-modal__actions button');
    btns1[1]!.click();
    expect(await p1).toBe(true);
    expect(document.body.querySelector('[role="alertdialog"]')).toBeNull();

    const p2 = confirmDialog({ title: 'Cancel me?', confirmLabel: 'Yes', cancelLabel: 'No' });
    const btns2 = document.body.querySelectorAll<HTMLButtonElement>('.mkt-confirm-modal__actions button');
    btns2[0]!.click();
    expect(await p2).toBe(false);
  });

  it('Modal renders footer slot and ignores text-selection drags ending on backdrop', () => {
    const onClose = vi.fn();
    const footer = document.createElement('button');
    footer.textContent = 'Save';
    mount(() => Modal({
      title: 'Edit',
      footer,
      onClose,
      children: document.createElement('div'),
    }));

    const overlay = document.body.querySelector('.mkt-modal__overlay') as HTMLElement;
    const content = document.body.querySelector('.mkt-modal__content') as HTMLElement;
    expect(content.querySelector('.mkt-modal__footer button')?.textContent).toBe('Save');

    // Drag from content onto overlay should NOT close
    content.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    overlay.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onClose).not.toHaveBeenCalled();

    // Direct backdrop click closes
    overlay.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    overlay.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('Spotlight', () => {
  it('opens via controller, filters actions, highlights matches, and triggers via Enter', () => {
    const ctrl = createSpotlight();
    const onDeploy = vi.fn();
    const onDocs = vi.fn();

    mount(() => Spotlight({
      controller: ctrl,
      shortcut: false,
      actions: [
        { id: 'docs', label: 'Open Docs', group: 'Nav', onTrigger: onDocs },
        { id: 'deploy', label: 'Deploy Workspace', group: 'Actions', keywords: ['publish'], onTrigger: onDeploy },
      ],
    }));

    expect(document.body.querySelector('.mkt-spotlight')).toBeNull();
    ctrl.open();
    flushSync();

    const input = document.body.querySelector('.mkt-spotlight__search') as HTMLInputElement;
    expect(input).toBeTruthy();
    expect(document.body.querySelectorAll('[role="option"]')).toHaveLength(2);

    input.value = 'deploy';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    flushSync();

    const options = document.body.querySelectorAll('[role="option"]');
    expect(options).toHaveLength(1);
    expect(options[0]!.querySelector('mark.mkt-spotlight__mark')?.textContent?.toLowerCase()).toBe('deploy');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    flushSync();
    expect(onDeploy).toHaveBeenCalledTimes(1);
    expect(ctrl.opened()).toBe(false);
  });
});

describe('CheckboxGroup & RadioGroup', () => {
  it('CheckboxGroup manages array selection and reactive getter errors', () => {
    const [err, setErr] = signal<string | undefined>(undefined);
    const onChange = vi.fn();
    mount(() => CheckboxGroup({
      label: 'Features',
      defaultValue: ['ui'],
      error: () => err(),
      options: [
        { value: 'ui', label: 'UI' },
        { value: 'router', label: 'Router' },
      ],
      onChange,
    }));

    const inputs = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(inputs[0]!.checked).toBe(true);
    expect(inputs[1]!.checked).toBe(false);

    inputs[1]!.click();
    expect(onChange).toHaveBeenCalledWith(['ui', 'router']);

    setErr('Pick at least one');
    flushSync();
    expect(container.querySelector('.mkt-checkbox-group__error')?.textContent).toBe('Pick at least one');
  });

  it('RadioGroup sets role=radiogroup, shared name, and updates value on change', () => {
    const onChange = vi.fn();
    mount(() => RadioGroup({
      label: 'Plan',
      defaultValue: 'free',
      options: [
        { value: 'free', label: 'Free' },
        { value: 'pro', label: 'Pro' },
      ],
      onChange,
    }));

    const fs = container.querySelector('fieldset') as HTMLFieldSetElement;
    expect(fs.getAttribute('role')).toBe('radiogroup');
    const radios = container.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    expect(radios[0]!.name).toBe(radios[1]!.name);
    expect(radios[0]!.checked).toBe(true);

    radios[1]!.click();
    expect(onChange).toHaveBeenCalledWith('pro');
  });
});

describe('Dropzone', () => {
  it('accepts matching files and rejects oversized or invalid MIME files', () => {
    const onDrop = vi.fn();
    const onReject = vi.fn();
    mount(() => Dropzone({
      accept: ['image/*'],
      maxSize: 100,
      onDrop,
      onReject,
    }));

    const zone = container.querySelector('.mkt-dropzone') as HTMLElement;
    const good = new File(['abc'], 'logo.png', { type: 'image/png' });
    const badType = new File(['abc'], 'doc.pdf', { type: 'application/pdf' });
    const tooBig = new File([new Uint8Array(200)], 'huge.png', { type: 'image/png' });

    const dropEvent = new Event('drop', { bubbles: true }) as DragEvent;
    Object.defineProperty(dropEvent, 'dataTransfer', {
      value: { files: [good, badType, tooBig] },
    });
    zone.dispatchEvent(dropEvent);

    expect(onDrop).toHaveBeenCalledWith([good]);
    expect(onReject).toHaveBeenCalledTimes(1);
    const rejections = onReject.mock.calls[0]![0];
    expect(rejections).toHaveLength(2);
    expect(rejections[0].errors).toContain('file-invalid-type');
    expect(rejections[1].errors).toContain('file-too-large');
  });
});

describe('Reactive Table (DataTable upgrade)', () => {
  it('reactively updates rows, supports sorting, selection with indeterminate header, emptyState, and loading', () => {
    const [rows, setRows] = signal([
      { id: 1, name: 'Zeta', score: 10 },
      { id: 2, name: 'Alpha', score: 30 },
    ]);
    const [loading, setLoading] = signal(false);
    const onSelectionChange = vi.fn();

    mount(() => Table({
      columns: [
        { key: 'name', title: 'Name', sortable: true },
        { key: 'score', title: 'Score', sortable: true },
      ],
      get data() { return rows(); },
      get loading() { return loading(); },
      selectable: true,
      onSelectionChange,
      emptyState: 'Nothing here',
    }));

    // Click Name sort -> Alpha first
    const sortBtn = container.querySelector('.mkt-table__sort-btn') as HTMLButtonElement;
    sortBtn.click();
    flushSync();
    const firstCell = () => container.querySelectorAll('tbody tr td')[1]?.textContent;
    expect(firstCell()).toBe('Alpha');

    // Click again -> descending -> Zeta first
    (container.querySelector('.mkt-table__sort-btn') as HTMLButtonElement).click();
    flushSync();
    expect(firstCell()).toBe('Zeta');

    // Select one row -> select-all checkbox becomes indeterminate
    const rowCbs = container.querySelectorAll<HTMLInputElement>('tbody .mkt-table__checkbox');
    rowCbs[0]!.click();
    flushSync();
    expect(onSelectionChange).toHaveBeenCalledWith([1]);
    const selectAll = container.querySelector<HTMLInputElement>('thead .mkt-table__checkbox')!;
    expect(selectAll.indeterminate).toBe(true);

    // Empty state
    setRows([]);
    flushSync();
    expect(container.querySelector('.mkt-table__empty')?.textContent).toBe('Nothing here');

    // Loading state
    setLoading(true);
    flushSync();
    expect(container.querySelectorAll('.mkt-table__skeleton-bar').length).toBeGreaterThan(0);
  });
});

describe('Toast v2', () => {
  it('supports action buttons, update(), promise(), and error role=alert', async () => {
    const onUndo = vi.fn();
    const inst = toast.show({
      title: 'Archived',
      message: 'Item archived',
      action: { label: 'Undo', onClick: onUndo },
      duration: 0,
    });
    const actionBtn = document.body.querySelector('.mkt-toast__action') as HTMLButtonElement;
    expect(actionBtn?.textContent).toBe('Undo');
    actionBtn.click();
    expect(onUndo).toHaveBeenCalledTimes(1);
    inst.close();

    const errToast = toast.error('Something failed', { duration: 0 });
    const errEl = document.getElementById(errToast.id);
    expect(errEl?.getAttribute('role')).toBe('alert');
    errToast.close();

    const result = await toast.promise(
      Promise.resolve('v0.2.0'),
      { loading: 'Publishing...', success: (v) => `Published ${v}`, error: 'Failed' },
      { duration: 0 },
    );
    expect(result).toBe('v0.2.0');
    await new Promise((r) => setTimeout(r, 0));
    expect(document.body.textContent).toContain('Published v0.2.0');
  });
});

describe('Responsive AppShell & CardSection', () => {
  it('AppShell resolves MikataSize padding tokens and reactive collapsed rail width', () => {
    const [collapsed, setCollapsed] = signal(false);
    mount(() => AppShell({
      padding: 'lg',
      navbar: {
        children: document.createElement('div'),
        size: 240,
        collapsed,
        collapsedSize: 56,
      },
      children: document.createElement('div'),
    }));

    const root = container.querySelector('.mkt-app-shell') as HTMLElement;
    expect(root.style.getPropertyValue('--_shell-padding')).toBe('var(--mkt-space-5)');
    expect(root.style.getPropertyValue('--_shell-navbar')).toBe('240px');

    setCollapsed(true);
    flushSync();
    expect(root.style.getPropertyValue('--_shell-navbar')).toBe('56px');
  });

  it('Card renders CardSection and supports interactive click/keyboard activation', () => {
    const onClick = vi.fn();
    mount(() => Card({
      withBorder: true,
      padding: 'md',
      shadow: 'none',
      onClick,
      children: [
        CardSection({ withBorder: true, inheritPadding: true, children: 'Banner' }),
        document.createTextNode('Body'),
      ],
    }));

    const card = container.querySelector('.mkt-card') as HTMLElement;
    expect(card.classList.contains('mkt-card--interactive')).toBe(true);
    expect(card.dataset.shadow).toBe('none');
    expect(card.querySelector('.mkt-card__section--bordered')?.textContent).toBe('Banner');

    card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

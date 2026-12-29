import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from '@mikata/runtime';
import { flushSync } from '@mikata/reactivity';
import { fireEvent } from '@mikata/testing';
import { commandsFromPnpm, PackageManagerTabs, setPackageManager } from './PackageManagerTabs';

afterEach(() => {
  setPackageManager('pnpm');
  window.localStorage.clear();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('PackageManagerTabs', () => {
  it('converts pnpm create, add, dev, and install commands accurately', () => {
    expect(commandsFromPnpm('pnpm create mikata my-app --template minimal')).toEqual({
      pnpm: 'pnpm create mikata my-app --template minimal',
      npm: 'npm create mikata@latest my-app -- --template minimal',
      yarn: 'yarn create mikata my-app --template minimal',
      bun: 'bun create mikata my-app --template minimal',
    });

    expect(commandsFromPnpm('pnpm add mikata\npnpm add -D @mikata/compiler')).toEqual({
      pnpm: 'pnpm add mikata\npnpm add -D @mikata/compiler',
      npm: 'npm install mikata\nnpm install -D @mikata/compiler',
      yarn: 'yarn add mikata\nyarn add -D @mikata/compiler',
      bun: 'bun add mikata\nbun add -d @mikata/compiler',
    });
  });

  it('syncs selection across multiple instances and copies the active command', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    const host = document.createElement('div');
    document.body.appendChild(host);
    const dispose = render(
      () => (
        <div>
          <PackageManagerTabs pnpm="pnpm create mikata my-app" />
          <PackageManagerTabs pnpm="pnpm add @mikata/ui" />
        </div>
      ),
      host,
    );

    try {
      const blocks = host.querySelectorAll('.pm-tabs');
      expect(blocks[0]!.querySelector('code')?.textContent).toBe('pnpm create mikata my-app');
      expect(blocks[1]!.querySelector('code')?.textContent).toBe('pnpm add @mikata/ui');

      const npmTab = blocks[0]!.querySelectorAll<HTMLButtonElement>('[role="tab"]')[1]!;
      fireEvent.click(npmTab);
      flushSync();

      expect(blocks[0]!.querySelector('code')?.textContent).toBe('npm create mikata@latest my-app');
      expect(blocks[1]!.querySelector('code')?.textContent).toBe('npm install @mikata/ui');
      expect(window.localStorage.getItem('mikata-docs-pm')).toBe('npm');

      fireEvent.click(blocks[1]!.querySelector('.codeblock-copy')!);
      await Promise.resolve();
      expect(writeText).toHaveBeenCalledWith('npm install @mikata/ui');
    } finally {
      dispose();
    }
  });
});

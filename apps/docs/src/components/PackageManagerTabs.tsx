import { signal } from '@mikata/reactivity';
import { onCleanup, onMount } from '@mikata/runtime';
import { createIcon, Check, Copy } from '@mikata/icons';

export type PackageManager = 'pnpm' | 'npm' | 'yarn' | 'bun';

export const PACKAGE_MANAGERS: readonly PackageManager[] = ['pnpm', 'npm', 'yarn', 'bun'];

const STORAGE_KEY = 'mikata-docs-pm';
const [selectedPm, setSelectedPmInternal] = signal<PackageManager>('pnpm');
let hydratedFromStorage = false;

function readStoredPm(): PackageManager {
  if (typeof window === 'undefined') return 'pnpm';
  try {
    const raw = window.localStorage?.getItem(STORAGE_KEY);
    if (raw === 'pnpm' || raw === 'npm' || raw === 'yarn' || raw === 'bun') return raw;
  } catch {
    // Ignore storage failures in restricted contexts.
  }
  return 'pnpm';
}

export function setPackageManager(next: PackageManager): void {
  setSelectedPmInternal(next);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage?.setItem(STORAGE_KEY, next);
  } catch {
    // Ignore storage failures.
  }
}

export function getPackageManager(): PackageManager {
  return selectedPm();
}

function convertLine(line: string, pm: PackageManager): string {
  if (pm === 'pnpm') return line;
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) return line;

  if (trimmed.startsWith('pnpm create ')) {
    const rest = trimmed.slice('pnpm create '.length);
    const [pkg, ...args] = rest.split(/\s+/);
    if (pm === 'npm') {
      const flagIdx = args.findIndex((a) => a.startsWith('-'));
      if (flagIdx >= 0) {
        const before = args.slice(0, flagIdx).join(' ');
        const after = args.slice(flagIdx).join(' ');
        return `npm create ${pkg}@latest${before ? ' ' + before : ''} -- ${after}`;
      }
      return `npm create ${pkg}@latest${args.length ? ' ' + args.join(' ') : ''}`;
    }
    if (pm === 'yarn') return `yarn create ${rest}`;
    return `bun create ${rest}`;
  }

  if (trimmed.startsWith('pnpm add -D ')) {
    const pkgs = trimmed.slice('pnpm add -D '.length);
    if (pm === 'npm') return `npm install -D ${pkgs}`;
    if (pm === 'yarn') return `yarn add -D ${pkgs}`;
    return `bun add -d ${pkgs}`;
  }

  if (trimmed.startsWith('pnpm add ')) {
    const pkgs = trimmed.slice('pnpm add '.length);
    if (pm === 'npm') return `npm install ${pkgs}`;
    if (pm === 'yarn') return `yarn add ${pkgs}`;
    return `bun add ${pkgs}`;
  }

  if (trimmed === 'pnpm install') {
    if (pm === 'npm') return 'npm install';
    if (pm === 'yarn') return 'yarn';
    return 'bun install';
  }

  if (trimmed === 'pnpm dev') {
    if (pm === 'npm') return 'npm run dev';
    if (pm === 'yarn') return 'yarn dev';
    return 'bun run dev';
  }

  if (trimmed.startsWith('pnpm ')) {
    const rest = trimmed.slice('pnpm '.length);
    if (pm === 'npm') return `npm run ${rest}`;
    if (pm === 'yarn') return `yarn ${rest}`;
    return `bun run ${rest}`;
  }

  return line;
}

/** Converts a pnpm command (single or multi-line) into pnpm, npm, yarn, and bun variants. */
export function commandsFromPnpm(pnpmCommand: string): Record<PackageManager, string> {
  const lines = pnpmCommand.trim().split('\n');
  const build = (pm: PackageManager) => lines.map((line) => convertLine(line, pm)).join('\n');
  return {
    pnpm: build('pnpm'),
    npm: build('npm'),
    yarn: build('yarn'),
    bun: build('bun'),
  };
}

export interface PackageManagerTabsProps {
  /** Explicit per-manager commands. Takes precedence over `pnpm`. */
  commands?: Partial<Record<PackageManager, string>> & { pnpm: string };
  /** Shorthand: pass the pnpm command and derive npm, yarn, and bun automatically. */
  pnpm?: string;
  /** Compact single-line presentation (e.g. hero bar). */
  compact?: boolean;
}

export function PackageManagerTabs(props: PackageManagerTabsProps) {
  const [copied, setCopied] = signal(false);
  let resetTimer: ReturnType<typeof setTimeout> | undefined;

  const resolved = () => {
    const base = commandsFromPnpm(props.commands?.pnpm ?? props.pnpm ?? '');
    return {
      pnpm: props.commands?.pnpm ?? base.pnpm,
      npm: props.commands?.npm ?? base.npm,
      yarn: props.commands?.yarn ?? base.yarn,
      bun: props.commands?.bun ?? base.bun,
    };
  };

  const currentCommand = () => resolved()[selectedPm()];

  onMount(() => {
    if (!hydratedFromStorage) {
      hydratedFromStorage = true;
      const stored = readStoredPm();
      if (stored !== selectedPm()) setSelectedPmInternal(stored);
    }
  });

  onCleanup(() => clearTimeout(resetTimer));

  const onCopy = async () => {
    const text = currentCommand();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (resetTimer) clearTimeout(resetTimer);
      resetTimer = setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard permission errors.
    }
  };

  return (
    <div class={props.compact ? 'codeblock-wrapper pm-tabs pm-tabs-compact' : 'codeblock-wrapper pm-tabs'}>
      <div class="codeblock-header">
        <div class="pm-tabs-list" role="tablist" aria-label="Package manager">
          {PACKAGE_MANAGERS.map((pm) => (
            <button
              type="button"
              role="tab"
              class="pm-tab"
              aria-selected={selectedPm() === pm}
              data-active={selectedPm() === pm ? 'true' : 'false'}
              onClick={() => setPackageManager(pm)}
            >
              {pm}
            </button>
          ))}
        </div>
        <button
          type="button"
          class="codeblock-copy"
          aria-label={copied() ? 'Command copied' : 'Copy command'}
          data-copied={copied() ? 'true' : 'false'}
          onClick={onCopy}
        >
          {createIcon(Copy, { size: 14, class: 'codeblock-copy-icon codeblock-copy-icon-copy' })}
          {createIcon(Check, { size: 14, class: 'codeblock-copy-icon codeblock-copy-icon-check' })}
          <span class="codeblock-copy-label">{() => (copied() ? 'Copied' : 'Copy')}</span>
        </button>
      </div>
      <pre class="pm-tabs-pre" tabIndex={0}>
        <code>{() => currentCommand()}</code>
      </pre>
    </div>
  );
}

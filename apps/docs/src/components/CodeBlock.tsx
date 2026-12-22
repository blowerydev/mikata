import { signal } from '@mikata/reactivity';
import { onCleanup, RawHTML } from '@mikata/runtime';
import { createIcon, Copy, Check } from '@mikata/icons';

export interface CodeBlockProps {
  /** Pre-highlighted HTML produced by `highlight(...)`. */
  html: string;
}

/**
 * The docs Vite plugin replaces literal `await highlight(...)` calls with
 * HTML at build time. Hydration adopts that markup without loading Shiki.
 *
 * The copy button reads `textContent` off the rendered code on click,
 * so the original source text isn't threaded through every call site.
 * `textContent` strips Shiki's wrapping spans and returns the literal
 * code the user typed into `highlight(...)`.
 */
export function CodeBlock(props: CodeBlockProps) {
  const [copied, setCopied] = signal(false);
  let resetTimer: ReturnType<typeof setTimeout> | undefined;

  onCleanup(() => clearTimeout(resetTimer));
  const onCopy = async (event: MouseEvent) => {
    const wrapper = (event.currentTarget as HTMLElement).parentElement;
    const inner = wrapper?.querySelector('.codeblock');
    const text = (inner as HTMLElement | null)?.textContent ?? '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      if (resetTimer) clearTimeout(resetTimer);
      resetTimer = setTimeout(() => setCopied(false), 1600);
    } catch {
      // Browsers without clipboard access (older, or insecure context)
      // - silently no-op so a stale tooltip isn't worse than nothing.
    }
  };

  return (
    <div class="codeblock-wrapper">
      <button
        type="button"
        class="codeblock-copy"
        aria-label={copied() ? 'Code copied' : 'Copy code'}
        data-copied={copied() ? 'true' : 'false'}
        onClick={onCopy}
      >
        {createIcon(Copy, { size: 14, class: 'codeblock-copy-icon codeblock-copy-icon-copy' })}
        {createIcon(Check, { size: 14, class: 'codeblock-copy-icon codeblock-copy-icon-check' })}
      </button>
      <RawHTML class="codeblock" html={props.html} />
    </div>
  );
}

/** Build marker replaced by docsPlugin before JSX compilation. */
export function highlight(_code: string, _lang = 'tsx'): Promise<string> {
  throw new Error('Docs highlighting requires the Mikata docs Vite plugin');
}

import { signal } from '@mikata/reactivity';
import { onCleanup, RawHTML, show } from '@mikata/runtime';
import { createIcon, Copy, Check } from '@mikata/icons';

export interface CodeBlockProps {
  /** Pre-highlighted HTML produced by `highlight(...)`. */
  html: string;
  /** Optional filename or label displayed in the code block header. */
  title?: string;
  /** Optional language override (inferred automatically from `highlight()`). */
  lang?: string;
}

const LANG_LABELS: Record<string, string> = {
  tsx: 'TSX',
  ts: 'TypeScript',
  jsx: 'JSX',
  js: 'JavaScript',
  bash: 'Terminal',
  shell: 'Terminal',
  sh: 'Terminal',
  json: 'JSON',
  html: 'HTML',
  css: 'CSS',
  text: 'Text',
};

function detectLang(html: string): string {
  const match = html.match(/<pre\b[^>]*\bdata-lang="([^"]+)"/);
  return match?.[1] ?? '';
}

function formatLang(lang: string): string {
  const key = lang.toLowerCase();
  return LANG_LABELS[key] ?? lang.toUpperCase();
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

  const lang = () => props.lang ?? detectLang(props.html);
  const langLabel = () => {
    const value = lang();
    return value ? formatLang(value) : '';
  };

  onCleanup(() => clearTimeout(resetTimer));
  const onCopy = async (event: MouseEvent) => {
    const wrapper = (event.currentTarget as HTMLElement).closest('.codeblock-wrapper');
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
      <div class="codeblock-header">
        <div class="codeblock-meta">
          {show(() => !!props.title, () => <span class="codeblock-title">{props.title}</span>)}
          {show(() => !!langLabel(), () => <span class="codeblock-lang">{langLabel()}</span>)}
        </div>
        <button
          type="button"
          class="codeblock-copy"
          aria-label={copied() ? 'Code copied' : 'Copy code'}
          data-copied={copied() ? 'true' : 'false'}
          onClick={onCopy}
        >
          {createIcon(Copy, { size: 14, class: 'codeblock-copy-icon codeblock-copy-icon-copy' })}
          {createIcon(Check, { size: 14, class: 'codeblock-copy-icon codeblock-copy-icon-check' })}
          <span class="codeblock-copy-label">{() => (copied() ? 'Copied' : 'Copy')}</span>
        </button>
      </div>
      <RawHTML class="codeblock" html={props.html} />
    </div>
  );
}

/** Build marker replaced by docsPlugin before JSX compilation. */
export function highlight(_code: string, _lang = 'tsx'): Promise<string> {
  throw new Error('Docs highlighting requires the Mikata docs Vite plugin');
}

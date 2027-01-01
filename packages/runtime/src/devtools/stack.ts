export interface ParsedFrame {
  /** Original frame line, unchanged. */
  raw: string;
  /** URL or file path of the source, or null if the line is not parsable. */
  file: string | null;
  line: number;
  column: number;
}

const FRAME_URL_RE = /((?:https?:\/\/|file:\/\/|\/)[^\s()]+?):(\d+):(\d+)/;

/** @internal - exported for tests. */
export function parseStackFrames(stack: string): ParsedFrame[] {
  if (!stack) return [];
  return stack.split('\n').map((raw) => {
    const line = raw.trim();
    const m = FRAME_URL_RE.exec(line);
    if (!m) return { raw: line, file: null, line: 0, column: 0 };
    return { raw: line, file: m[1], line: Number(m[2]), column: Number(m[3]) };
  });
}

export function shortenFrame(frame: ParsedFrame): string {
  if (!frame.file) return frame.raw;
  let path = frame.file;
  try {
    const u = new URL(frame.file);
    path = u.pathname;
  } catch {
    // Not an absolute URL - keep as-is.
  }
  path = path.replace(/\?.*$/, '');
  const parts = path.split('/').filter(Boolean);
  const tail = parts.slice(-3).join('/');
  return `${tail}:${frame.line}:${frame.column}`;
}

/**
 * Open the source of a frame in the editor. The frame has the URL and position
 * of the compiled module, which the plugin of `@mikata/compiler` maps back.
 */
export async function openSource(frame: ParsedFrame): Promise<void> {
  if (!frame.file) return;
  const q = new URLSearchParams({
    url: frame.file,
    line: String(frame.line),
    column: String(frame.column),
  }).toString();
  try {
    const res = await fetch(`/__mikata-open-source?${q}`);
    // Other servers may answer any path with the app's HTML and a 200.
    if (res.status === 204) return;
  } catch {
    // Endpoint unavailable - fall through.
  }
  // eslint-disable-next-line no-console
  console.log(`[mikata:devtools] source at ${frame.file}:${frame.line}:${frame.column}`);
  try {
    window.open(frame.file, '_blank', 'noopener');
  } catch {
    /* noop */
  }
}

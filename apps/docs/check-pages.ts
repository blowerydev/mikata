/**
 * Loads every page of the built site in Chromium and fails when one:
 *   - throws, logs an error, or requests a local file that is missing
 *   - is not interactive (Ctrl+K has to open the search)
 *   - gains, loses or moves elements while hydrating, compared to its HTML
 *
 * Run after `pnpm build`:
 *   pnpm --filter @mikata/docs test:pages                  every page
 *   pnpm --filter @mikata/docs test:pages /ui/components   paths starting so
 */
import { createServer } from 'node:http';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type BrowserContext } from 'playwright';

const BASE = '/mikata';
const CONCURRENCY = 6;
const TIMEOUT = 15_000;
/** Rendered only once the browser has measured the layout, so never in the HTML. */
const CLIENT_ONLY = '.mkt-spoiler__control, .mkt-virtual-list__item';

const dist = fileURLToPath(new URL('./dist/', import.meta.url));
const root = resolve(dist, 'static');
const MIME: Record<string, string> = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

/** Serves the site the way GitHub Pages does, 404 page included. */
const server = createServer(async (req, res) => {
  const { pathname } = new URL(req.url!, 'http://localhost');
  const file = resolve(root, '.' + decodeURIComponent(pathname.slice(BASE.length)));
  const inside = pathname.startsWith(BASE) && (file === root || file.startsWith(root + sep));
  const target = extname(file) ? file : join(file, 'index.html');
  const found = inside && existsSync(target);
  res.writeHead(found ? 200 : 404, { 'content-type': MIME[found ? extname(target) : '.html'] ?? 'text/plain' });
  res.end(await readFile(found ? target : join(root, '404.html')));
});

/** Site paths, without pages an earlier build left in `dist`: they load other scripts. */
function findPages(): { paths: string[]; skipped: number } {
  const entry = /assets\/index-[\w-]+\.js/.exec(readFileSync(join(dist, 'client/index.html'), 'utf8'))?.[0];
  if (!entry) throw new Error('No entry script in dist/client/index.html. Build the docs first.');
  const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((file) => file === 'index.html' || file.endsWith(sep + 'index.html'));
  const current = files.filter((file) => readFileSync(join(root, file), 'utf8').includes(entry));
  return {
    paths: current.map((file) => '/' + file.split(sep).slice(0, -1).map((part) => part + '/').join('')).sort(),
    skipped: files.length - current.length,
  };
}

/** Runs in the page. Lists the places where its elements differ from its HTML. */
async function compareWithHtml(clientOnly: string): Promise<string[]> {
  const html = await (await fetch(location.href)).text();
  const server = new DOMParser().parseFromString(html, 'text/html').getElementById('root')!;
  const client = document.getElementById('root')!.cloneNode(true) as Element;
  for (const tree of [server, client]) tree.querySelectorAll(clientOnly).forEach((el) => el.remove());

  const name = (el: Element) => el.localName + (el.classList[0] ? '.' + el.classList[0] : '');
  const list = (els: Element[]) => (els.length ? els.map(name).join(', ') : 'nothing');
  const differences: string[] = [];
  (function compare(a: Element, b: Element) {
    const from = [...a.children];
    const to = [...b.children];
    if (from.length !== to.length || from.some((el, i) => el.localName !== to[i]!.localName)) {
      differences.push(`<${name(a)}> held ${list(from)}; after hydration ${list(to)}`);
      return;
    }
    from.forEach((el, i) => compare(el, to[i]!));
  })(server, client);
  return differences;
}

async function checkPage(context: BrowserContext, origin: string, path: string): Promise<string[]> {
  const problems: string[] = [];
  const url = origin + BASE + path;
  const page = await context.newPage();
  page.setDefaultTimeout(TIMEOUT);
  page.on('pageerror', (error) => problems.push(`threw: ${error.message}`));
  page.on('console', (message) => {
    // Missing files are reported below, with their URL.
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) {
      problems.push(`logged: ${message.text()}`);
    }
  });
  page.on('response', (response) => {
    if (response.status() >= 400 && response.url() !== url) problems.push(`missing: ${response.url()}`);
  });
  try {
    await page.goto(url, { waitUntil: 'networkidle' });
    // The 404 page has no toolbar, and so no search shortcut.
    if (path !== NOT_FOUND) {
      const dialog = page.locator('[aria-modal="true"]');
      await page.keyboard.press('Control+k');
      try {
        await dialog.waitFor();
        await page.keyboard.press('Escape');
        await dialog.waitFor({ state: 'detached' });
      } catch {
        problems.push('not interactive: Ctrl+K did not open and close the search');
      }
    }
    problems.push(...await page.evaluate(compareWithHtml, CLIENT_ONLY));
  } catch (error) {
    problems.push(`could not be checked: ${(error as Error).message.split('\n')[0]}`);
  } finally {
    await page.close();
  }
  return problems;
}

const NOT_FOUND = '/no-such-page';
const { paths, skipped } = findPages();
const prefix = process.argv.slice(2).find((arg) => arg.startsWith('/'));
const selected = [...paths, NOT_FOUND].filter((path) => !prefix || path.startsWith(prefix));
if (!selected.length) throw new Error(`No built page${prefix ? ` starts with ${prefix}` : ''}.`);

await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const browser = await chromium.launch();
const failures = new Map<string, string[]>();
try {
  const context = await browser.newContext({ viewport: { width: 1300, height: 900 } });
  // tsx wraps named functions in this helper, which `compareWithHtml` needs in the page.
  await context.addInitScript('globalThis.__name = (fn) => fn');
  // Only the site itself is under test.
  await context.route((url) => url.origin !== origin, (route) => route.abort());
  const queue = [...selected];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    for (let path = queue.shift(); path; path = queue.shift()) {
      const problems = await checkPage(context, origin, path);
      if (problems.length) failures.set(path, problems);
    }
  }));
} finally {
  await browser.close();
  server.close();
}

for (const [path, problems] of [...failures].sort()) {
  console.error(`\n${path}`);
  for (const problem of problems) console.error(`  - ${problem}`);
}
if (skipped) console.log(`Skipped ${skipped} pages left from an earlier build.`);
console.log(`${selected.length - failures.size} of ${selected.length} pages passed.`);
// CI builds into an empty folder, so a skipped page there is one nobody checked.
if (failures.size || (skipped && process.env.CI)) process.exitCode = 1;

/**
 * Loads every page of the built site in a browser and fails when one:
 *   - throws, logs an error, or requests a local file that is missing
 *   - is not interactive (Ctrl+K has to open the search)
 *   - has other elements, text or attributes after hydrating than in its HTML
 *   - shows a component of `USES` that does not react
 *
 * Run after `pnpm build`:
 *   pnpm --filter @mikata/docs test:pages                  every page
 *   pnpm --filter @mikata/docs test:pages /ui/components   paths starting so
 *   pnpm --filter @mikata/docs test:pages --browser=webkit  or firefox, instead of chromium
 */
import { createServer } from 'node:http';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, firefox, webkit, type BrowserContext, type ElementHandle, type Page } from 'playwright';

const BASE = '/mikata';
const CONCURRENCY = 6;
const TIMEOUT = 15_000;
const USE_TIMEOUT = 3_000;
/** Rendered only once the browser has measured the layout, so never in the HTML. */
const CLIENT_ONLY = '.mkt-spoiler__control, .mkt-virtual-list__item';
/** Attributes that depend on the layout, the scroll position or the focus, by the elements that get them. */
const CLIENT_ATTRIBUTES: [selector: string, attributes: string[]][] = [
  ['.mkt-month-picker__month, .mkt-year-picker__year, .mkt-tree__node', ['tabindex']],
  ['.mkt-menu__target button', ['aria-haspopup', 'aria-expanded', 'aria-controls']],
  ['.mkt-popover__dropdown', ['style', 'data-position']],
  ['a[aria-current="location"]', ['aria-current']],
];

/** The gallery before these only has pictures of components in links. */
const COMPONENT_PAGE = /^\/ui\/components\/./;
const ENABLED = ':not(:disabled, [aria-disabled="true"])';
const PLAYGROUND_CONTROL = '.playground-controls :is(select, .mkt-checkbox__label, .playground-swatch[aria-pressed="false"], input[type="text"])';
/**
 * What to click in a component, to fill in, or to pick from in a `<select>`, one after the
 * other, and a selector for what that changes: other elements match it, or they
 * have another text. This shows that the handlers and effects of the component
 * work on the server's nodes. Used on the component pages.
 */
const USES: Record<string, [target: string, changes: string][]> = {
  '.mkt-accordion': [['.mkt-accordion__control[aria-expanded="false"]', '[aria-expanded="true"]']],
  // Those of a month or a year have no days.
  '.mkt-calendar:has(.mkt-calendar__day)': [[`.mkt-calendar__day:not([data-selected], [data-outside])${ENABLED}`, '[data-selected]']],
  '.mkt-menu': [['.mkt-menu__target button', '[role="menu"]:not([hidden])']],
  '.mkt-month-picker': [[`.mkt-month-picker__month:not([data-selected])${ENABLED}`, '[data-selected]']],
  '.mkt-pagination': [['.mkt-pagination__item[data-page]:not([data-active])', '[data-active]']],
  '.mkt-password-input': [['.mkt-password-input__toggle', 'input[type="text"]']],
  '.mkt-picker-input': [
    ['.mkt-picker-input__trigger', '.mkt-picker-input__dropdown:not([hidden])'],
    [`.mkt-picker-input__dropdown [role="grid"] button:not([data-outside])${ENABLED}`, '.mkt-picker-input__trigger'],
  ],
  '.mkt-rating:not([data-readonly])': [['.mkt-rating__symbol-group:nth-child(2) .mkt-rating__label', 'input:checked, [data-filled]']],
  '.mkt-segmented-control': [['.mkt-segmented-control__label:not([data-active], [data-disabled])', '[data-active]']],
  '.mkt-table': [['.mkt-table__sort-btn', 'th[aria-sort]:not([aria-sort="none"])']],
  '.mkt-tabs': [[`.mkt-tabs__tab[aria-selected="false"]${ENABLED}`, '[aria-selected="true"]']],
  '.mkt-tree': [['.mkt-tree__node[aria-expanded] > .mkt-tree__node-label', '[aria-expanded="true"]']],
  '.mkt-year-picker': [[`.mkt-year-picker__year:not([data-selected])${ENABLED}`, '[data-selected]']],
  // Some have nothing to set.
  [`.playground:has(${PLAYGROUND_CONTROL})`]: [[PLAYGROUND_CONTROL, '.playground-code code']],
};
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

/** Runs in the page. Lists the places where it differs from its HTML. */
async function compareWithHtml(
  { clientOnly, clientAttributes }: { clientOnly: string; clientAttributes: typeof CLIENT_ATTRIBUTES },
): Promise<string[]> {
  const html = await (await fetch(location.href)).text();
  const server = new DOMParser().parseFromString(html, 'text/html').getElementById('root')!;
  const client = document.getElementById('root')!.cloneNode(true) as Element;
  for (const tree of [server, client]) tree.querySelectorAll(clientOnly).forEach((el) => el.remove());

  const name = (el: Element) => el.localName + (el.classList[0] ? '.' + el.classList[0] : '');
  const list = (els: Element[]) => (els.length ? els.map(name).join(', ') : 'nothing');
  // Text that an element has itself, however it is split into nodes.
  const text = (el: Element) => [...el.childNodes]
    .map((node) => (node.nodeType === 3 ? (node as Text).data : node.nodeType === 1 ? '|' : '')).join('');
  const attributes = (el: Element) => new Map([...el.attributes].map(({ name, value }): [string, string] => {
    if (name === 'class') return [name, [...el.classList].sort().join(' ')];
    if (name === 'style') {
      const { style } = el as HTMLElement;
      return [name, [...style].map((key) => `${key}: ${style.getPropertyValue(key)}`).sort().join('; ')];
    }
    // Generated ids count up over all pages of a build.
    return [name, isReference(name) || /^(id|name)$/.test(name) ? value.replace(/-\d+/g, '-N') : value];
  }).concat(el.matches('input, select, textarea') ? [
    // What the user sees, which the attributes only start.
    ['the value', (el as HTMLInputElement).value],
    ['the checked state', String((el as HTMLInputElement).checked ?? false)],
  ] : []));
  const isReference = (name: string) => /^(for|aria-(controls|labelledby|describedby|owns|activedescendant|errormessage|details))$/.test(name);
  /** The ids that `el` refers to and that its page does not have. */
  const dangling = (el: Element) => [...el.attributes].filter(({ name }) => isReference(name))
    .flatMap(({ name, value }) => value.split(/\s+/).filter((id) => id && !(el.getRootNode() as Document).querySelector(`[id="${CSS.escape(id)}"]`)).map(() => name));
  /** Attributes that may differ. Only the server writes `data-mkt-*`, for hydration. */
  const mayDiffer = (el: Element, name: string) => name.startsWith('data-mkt-') ||
    clientAttributes.some(([selector, names]) => names.includes(name) && el.matches(selector));
  const differences: string[] = [];
  (function compare(a: Element, b: Element) {
    const from = [...a.children];
    const to = [...b.children];
    if (from.length !== to.length || from.some((el, i) => el.localName !== to[i]!.localName)) {
      differences.push(`<${name(a)}> held ${list(from)}; after hydration ${list(to)}`);
      return;
    }
    if (text(a) !== text(b)) differences.push(`<${name(a)}> said ${JSON.stringify(text(a))}; after hydration ${JSON.stringify(text(b))}`);
    const old = attributes(a);
    const now = attributes(b);
    for (const key of new Set([...old.keys(), ...now.keys()])) {
      // No class and an empty one are the same.
      if ((old.get(key) ?? (key === 'class' ? '' : null)) !== (now.get(key) ?? (key === 'class' ? '' : null)) && !mayDiffer(b, key)) {
        differences.push(`<${name(a)}> had ${key}=${JSON.stringify(old.get(key))}; after hydration ${JSON.stringify(now.get(key))}`);
      }
    }
    for (const attribute of dangling(b)) {
      if (!dangling(a).includes(attribute) && !mayDiffer(b, attribute)) {
        differences.push(`${attribute} of <${name(b)}> refers to no element after hydration`);
      }
    }
    from.forEach((el, i) => compare(el, to[i]!));
  })(server, client);
  return differences;
}

/** The targets in `USES` that some page had. */
const used = new Set<string>();

/** Which elements in `component` match `selector`, and what they say. Runs in the page. */
function stateOf(component: Element, selector: string): string {
  const all = [...component.querySelectorAll('*')];
  const found = [...component.querySelectorAll(selector)];
  return JSON.stringify(selector === '*'
    ? component.outerHTML
    : found.map((el) => [all.indexOf(el), el.textContent]));
}

async function expectChange(component: ElementHandle<Element>, selector: string, before: string): Promise<void> {
  for (const end = Date.now() + USE_TIMEOUT; Date.now() < end; await new Promise((done) => setTimeout(done, 50))) {
    if (await component.evaluate(stateOf, selector) !== before) return;
  }
  throw new Error('nothing happened');
}

/** Use the first of every kind of component in `USES` that the page shows. */
async function useComponents(page: Page): Promise<string[]> {
  const problems: string[] = [];
  for (const [kind, targets] of Object.entries(USES)) {
    const component = page.locator(`main ${kind}`).filter({ visible: true }).first();
    if (!await component.count()) continue;
    for (const [selector, changes] of targets) {
      const target = component.locator(selector).first();
      used.add(selector);
      if (!await target.count()) {
        problems.push(`${kind} has no ${selector}`);
        break;
      }
      const element = (await component.elementHandle())!;
      const before = await element.evaluate(stateOf, changes);
      try {
        const option = target.locator('option:not(:checked)').first();
        if (await option.count()) await target.selectOption((await option.getAttribute('value'))!);
        else if (await target.evaluate((el) => el.matches('input[type="text"]'))) await target.fill('Filled in');
        else await target.click({ timeout: USE_TIMEOUT });
        await expectChange(element, changes, before);
      } catch (error) {
        problems.push(`${kind} did not change ${changes} after using ${selector}: ${(error as Error).message.split('\n')[0]}`);
        break;
      }
    }
  }
  return problems;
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
    // Firefox can be idle before the scripts have run.
    await page.locator('html[data-hydrated]').waitFor({ state: 'attached' });
    problems.push(...await page.evaluate(compareWithHtml, { clientOnly: CLIENT_ONLY, clientAttributes: CLIENT_ATTRIBUTES }));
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
    if (COMPONENT_PAGE.test(path)) problems.push(...await useComponents(page));
  } catch (error) {
    problems.push(`could not be checked: ${(error as Error).message.split('\n')[0]}`);
  } finally {
    await page.close();
  }
  return problems;
}

const NOT_FOUND = '/no-such-page';
const browserName = process.argv.find((arg) => arg.startsWith('--browser='))?.slice('--browser='.length) ?? 'chromium';
const browserType = [chromium, firefox, webkit].find((type) => type.name() === browserName);
if (!browserType) throw new Error(`Unknown browser ${browserName}. Use chromium, firefox or webkit.`);
const { paths, skipped } = findPages();
const prefix = process.argv.slice(2).find((arg) => arg.startsWith('/'));
const selected = [...paths, NOT_FOUND].filter((path) => !prefix || path.startsWith(prefix));
if (!selected.length) throw new Error(`No built page${prefix ? ` starts with ${prefix}` : ''}.`);

await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
const browser = await browserType.launch();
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
const unused = prefix ? [] : Object.values(USES).flat().map(([selector]) => selector).filter((selector) => !used.has(selector));
for (const selector of unused) console.error(`No page has ${selector}, so what it tests was not checked.`);
// CI builds into an empty folder, so a skipped page there is one nobody checked.
if (failures.size || unused.length || (skipped && process.env.CI)) process.exitCode = 1;

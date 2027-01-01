/**
 * Opens the DevTools panel on the docs' dev server in Chromium and checks what
 * jsdom can't: its size and place, styles of the app, clicks that take a while,
 * and source links.
 *
 * Run after the packages are built:
 *   pnpm --filter @mikata/docs test:devtools
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright';
import { createServer } from 'vite';

const PANEL = '#__mikata-devtools__ .__mdt-panel';
const ROW = '#__mdt-body .__mdt-node[data-id]';
/** Longer than the 500ms after which the panel redraws. */
const REDRAWN = 700;

interface DevToolsWindow {
  __MIKATA_DEVTOOLS__: {
    graph(): { signals: { id: number; label?: string; createdAt: string }[] };
  };
}

/** The `file` of the last request to open the editor, which is not opened. */
let opened: string | null = null;

const server = await createServer({
  root: fileURLToPath(new URL('.', import.meta.url)),
  logLevel: 'error',
  server: { port: 0, host: '127.0.0.1' },
  plugins: [{
    name: 'capture-editor',
    configureServer(s) {
      s.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith(`${s.config.base}__open-in-editor?`)) return next();
        opened = new URL(req.url, 'http://localhost').searchParams.get('file');
        res.end();
      });
    },
  }],
});

async function openPanel(page: Page): Promise<void> {
  await page.waitForFunction(() => '__MIKATA_DEVTOOLS__' in window);
  await page.keyboard.press('Control+Shift+M');
  await page.waitForSelector(PANEL, { state: 'attached' });
}

/** Distance to the right and bottom edge of the page, and the size. */
function layout(page: Page): Promise<number[]> {
  return page.locator(PANEL).evaluate((el) => {
    const { right, bottom, width, height } = el.getBoundingClientRect();
    const { clientWidth, clientHeight } = document.documentElement;
    return [clientWidth - right, clientHeight - bottom, width, height].map(Math.round);
  });
}

/** Styles an app may have for every element, which must not reach the panel. */
const APP_STYLES = `
  *, *::before { box-sizing: content-box !important; letter-spacing: 3px; }
  body > * { opacity: 0.5 !important; transform: scale(0.5) !important; font: 30px serif !important; }
  div, span, button, input, a, code {
    margin: 9px !important; padding: 20px !important; color: lime !important;
    background: red !important; text-transform: uppercase !important;
  }
  mikata-devtools { display: none !important; direction: rtl !important; line-height: 4 !important; }
`;

/** Place, size and look of everything in the panel. */
function look(page: Page): Promise<string[]> {
  return page.locator(PANEL).evaluate((panel) => [panel, ...panel.querySelectorAll('*')].map((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    const { color, backgroundColor, font, letterSpacing, textTransform, direction, opacity } = getComputedStyle(el);
    return [el.className, x, y, width, height, color, backgroundColor, font, letterSpacing, textTransform, direction, opacity].join(' ');
  }));
}

// Scrollbars take space, as on Windows. They are hidden when headless.
const browser = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] });
try {
  await server.listen();
  const { port } = server.httpServer!.address() as AddressInfo;
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(`http://127.0.0.1:${port}${server.config.base}`, { waitUntil: 'networkidle' });

  await openPanel(page);
  assert.deepEqual(await layout(page), [16, 16, 520, 520], 'place and size when first opened');

  for (const tab of ['overview', 'signals', 'components']) {
    await page.click(`[data-tab="${tab}"]`);
    // The same content for both, and no row under the pointer.
    if (tab === 'overview') await page.click('#__mdt-pause');
    await page.mouse.move(5, 5);
    const before = await look(page);
    const styles = await page.addStyleTag({ content: APP_STYLES });
    assert.deepEqual(await look(page), before, `the look of ${tab} with styles of an app`);
    await styles.evaluate((el) => (el as Element).remove());
  }
  await page.click('#__mdt-pause');
  await page.addStyleTag({ content: '*, *::before { box-sizing: content-box; }' });
  for (let i = 0; i < 3; i++) await page.evaluate(() => window.dispatchEvent(new Event('resize')));
  assert.deepEqual(await layout(page), [16, 16, 520, 520], 'place and size after resize events');

  await page.click('[data-tab="signals"]');
  const details = page.locator('.__mdt-node-detail');
  // In one step: `boundingBox()` finds the row and then measures it, and is null
  // when the panel redraws in between.
  const row = await page.locator(PANEL).evaluate((panel) => {
    const { x, y } = panel.querySelector('.__mdt-node[data-id]')!.getBoundingClientRect();
    return { x, y };
  });
  await page.mouse.move(row.x + 60, row.y + 8);
  for (const expanded of [1, 0]) {
    await page.mouse.down();
    await page.waitForTimeout(REDRAWN);
    await page.mouse.up();
    assert.equal(await details.count(), expanded, 'a slow click on a row');
  }

  await page.click('#__mdt-pause');
  await page.click('[data-tab="components"]');
  assert.ok(await page.locator('.__mdt-tree-node').count(), 'the component tree while paused');
  await page.click('#__mdt-pause');

  // `const [label, setLabel] = signal(...)` in a component: the plugin adds the
  // label, and the second frame of the stack is that line.
  const made = await page.evaluate(() => {
    const { signals } = (window as unknown as DevToolsWindow).__MIKATA_DEVTOOLS__.graph();
    const node = signals.find((n) => n.label && /^.*\n.*\/src\/[^\n]*\.tsx/.test(n.createdAt));
    return node && { id: node.id, label: node.label! };
  });
  assert.ok(made, 'a labelled signal made by the docs');
  await page.click('[data-tab="signals"]');
  await page.click('#__mdt-pause');
  await page.locator(`${ROW}[data-id="${made.id}"]`).click({ position: { x: 60, y: 8 } });
  await page.locator('.__mdt-frame[data-frame]', { hasText: /src\/.*\.tsx/ }).first().click();
  await page.waitForTimeout(REDRAWN);
  const [, file, line] = /^(.*?):(\d+):\d+$/.exec(opened ?? '') ?? [];
  assert.ok(file, `a file and line to open, got ${opened}`);
  const source = readFileSync(file, 'utf8').split('\n')[Number(line) - 1];
  assert.ok(source.includes(`[${made.label}`) && source.includes('signal'), `${opened} makes ${made.label}: ${source}`);

  await page.evaluate(() => localStorage.setItem(
    '__mikata_devtools_layout', JSON.stringify({ right: 100, bottom: 50, width: 600, height: 400 })));
  await page.reload({ waitUntil: 'networkidle' });
  await openPanel(page);
  assert.deepEqual(await layout(page), [100, 50, 600, 400], 'the stored place and size');

  // Stored by versions that collapsed the panel.
  await page.evaluate(() => localStorage.setItem(
    '__mikata_devtools_layout', JSON.stringify({ right: 1278, bottom: 798, width: 2, height: 2 })));
  await page.reload({ waitUntil: 'networkidle' });
  await openPanel(page);
  assert.deepEqual(await layout(page), [16, 16, 520, 520], 'not the stored size of a collapsed panel');

  console.log(`DevTools panel works. Opened ${opened}: ${source.trim()}`);
} finally {
  await browser.close();
  await server.close();
}

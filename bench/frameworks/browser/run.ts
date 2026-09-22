/**
 * Real-browser framework benchmark (js-framework-benchmark "keyed" style).
 *
 * Each framework's app is built with its own compiler (see build.ts) and
 * driven in Chrome through Playwright. A sample is the time from a real
 * button click until the framework's update has run and the browser has
 * recalculated style and layout: the click, a macrotask hop (after which
 * every framework here has flushed, whether synchronously, in a microtask,
 * or in React's sync lane), then a forced layout. Paint is not included.
 * Pages are served cross-origin isolated so `performance.now()` has 5µs
 * resolution instead of 100µs.
 *
 *   pnpm bench:browser
 *   pnpm bench:browser -- --framework mikata,solid --op create,update --runs 20
 *   pnpm bench:browser -- --cpu-throttle 4 --json results/browser.json
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { dirname, extname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright-core';
import { buildApps, FRAMEWORKS, type BuiltApp, type Framework } from './build.ts';

const browserDir = dirname(fileURLToPath(import.meta.url));

interface OpSpec {
  name: string;
  label: string;
  /** Clicked (each followed by a settle) before the timed click. */
  setup: string[];
  action: string;
  warmups: number;
  runs: number;
  /** Checked after every timed click; a mismatch fails the run. */
  expect: { rows?: number; check?: string };
}

const ROW_LABEL = (n: number) => `tbody tr:nth-child(${n}) td:nth-child(2) a`;
const ROW_REMOVE = (n: number) => `tbody tr:nth-child(${n}) td:nth-child(3) a`;

const OPS: OpSpec[] = [
  { name: 'create', label: 'create 1,000 rows', setup: [], action: '#run', warmups: 5, runs: 15, expect: { rows: 1000 } },
  { name: 'replace', label: 'replace all 1,000 rows', setup: ['#run'], action: '#run', warmups: 5, runs: 15, expect: { rows: 1000 } },
  { name: 'update', label: 'update every 10th row (1k)', setup: ['#run'], action: '#update', warmups: 5, runs: 15, expect: { rows: 1000, check: 'updated' } },
  { name: 'select', label: 'select row (1k)', setup: ['#run'], action: ROW_LABEL(2), warmups: 5, runs: 15, expect: { rows: 1000, check: 'selected' } },
  { name: 'swap', label: 'swap rows 2 and 999 (1k)', setup: ['#run'], action: '#swaprows', warmups: 5, runs: 15, expect: { rows: 1000, check: 'swapped' } },
  { name: 'remove', label: 'remove row (1k)', setup: ['#run'], action: ROW_REMOVE(4), warmups: 5, runs: 15, expect: { rows: 999 } },
  { name: 'createMany', label: 'create 10,000 rows', setup: [], action: '#runlots', warmups: 2, runs: 8, expect: { rows: 10000 } },
  { name: 'append', label: 'append 1,000 rows to 1,000', setup: ['#run'], action: '#add', warmups: 5, runs: 15, expect: { rows: 2000 } },
  { name: 'clear', label: 'clear 1,000 rows', setup: ['#run'], action: '#clear', warmups: 5, runs: 15, expect: { rows: 0 } },
];

interface Options {
  frameworks: Framework[];
  ops: OpSpec[];
  runsOverride?: number;
  cpuThrottle: number;
  jsonPath?: string;
  headful: boolean;
}

function parseOptions(args: string[]): Options {
  const options: Options = { frameworks: [...FRAMEWORKS], ops: OPS, cpuThrottle: 1, headful: false };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]!;
    const value = () => {
      const next = args[++i];
      if (next === undefined) throw new Error(`${arg} expects a value`);
      return next;
    };
    if (arg === '--') continue;
    else if (arg === '--framework') options.frameworks = value().split(',') as Framework[];
    else if (arg === '--op') {
      const names = new Set(value().split(','));
      options.ops = OPS.filter((op) => names.has(op.name));
    } else if (arg === '--runs') options.runsOverride = Number(value());
    else if (arg === '--cpu-throttle') options.cpuThrottle = Number(value());
    else if (arg === '--json') options.jsonPath = value();
    else if (arg === '--headful') options.headful = true;
    else throw new Error(`Unknown option: ${arg}`);
  }
  for (const framework of options.frameworks) {
    if (!FRAMEWORKS.includes(framework)) throw new Error(`Unknown framework: ${framework}`);
  }
  return options;
}

const CONTENT_TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript' };

/** Serve the built apps with the headers that make pages cross-origin isolated. */
async function serve(root: string): Promise<{ server: Server; origin: string }> {
  const server = createServer(async (req, res) => {
    const path = resolve(root, '.' + decodeURIComponent(new URL(req.url!, 'http://x').pathname));
    if (relative(root, path).startsWith('..')) {
      res.writeHead(403).end();
      return;
    }
    try {
      const body = await readFile(path);
      res.writeHead(200, {
        'Content-Type': CONTENT_TYPES[extname(path)] ?? 'application/octet-stream',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
      }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const address = server.address() as { port: number };
  return { server, origin: `http://127.0.0.1:${address.port}` };
}

let appOrigin = '';
let appRoot = '';

async function openApp(browser: Browser, app: BuiltApp, cpuThrottle: number): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.addInitScript({ path: resolve(browserDir, 'driver.js') });
  await page.goto(`${appOrigin}/${relative(appRoot, app.htmlPath).split(sep).join('/')}`);
  if (!(await page.evaluate('crossOriginIsolated'))) throw new Error('page is not cross-origin isolated');
  await page.waitForSelector('#run', { timeout: 10_000 }).catch(() => {
    throw new Error(`${app.framework} did not render: ${errors.join('; ') || 'no #run button'}`);
  });
  if (cpuThrottle > 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpuThrottle });
  }
  return page;
}

/** JS heap after load and after creating 1,000 rows, each measured after a full GC. */
async function measureMemory(browser: Browser, app: BuiltApp): Promise<{ readyMB: number; rows1kMB: number }> {
  const page = await openApp(browser, app, 1);
  const cdp = await page.context().newCDPSession(page);
  const heap = async () => {
    await cdp.send('HeapProfiler.collectGarbage');
    const { usedSize } = await cdp.send('Runtime.getHeapUsage');
    return usedSize / 1024 / 1024;
  };
  const readyMB = await heap();
  await page.click('#run');
  await page.waitForFunction(() => document.querySelectorAll('tbody tr').length === 1000);
  const rows1kMB = await heap();
  await page.close();
  return { readyMB, rows1kMB };
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

function pad(text: string, width: number, right = false): string {
  return right ? text.padStart(width) : text.padEnd(width);
}

async function main(): Promise<void> {
  const options = parseOptions(process.argv.slice(2));
  const outRoot = resolve(browserDir, '../.generated/browser');
  const apps = await buildApps(outRoot, options.frameworks);
  const { server, origin } = await serve(outRoot);
  appOrigin = origin;
  appRoot = outRoot;

  const browser = await chromium.launch({
    channel: 'chrome',
    headless: !options.headful,
    args: ['--js-flags=--expose-gc', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
  });
  const version = browser.version();

  const timings: Record<string, Record<string, { median: number; samples: number[] }>> = {};
  const memory: Record<string, { readyMB: number; rows1kMB: number }> = {};
  try {
    for (const app of apps) {
      process.stdout.write(`${app.framework}:`);
      for (const op of options.ops) {
        const page = await openApp(browser, app, options.cpuThrottle);
        try {
          const runs = options.runsOverride ?? op.runs;
          const spec = { setup: op.setup, action: op.action, warmups: op.warmups, runs, expect: op.expect };
          const samples = await page.evaluate(`window.__measure(${JSON.stringify(spec)})`) as number[];
          (timings[op.name] ??= {})[app.framework] = { median: median(samples), samples };
          process.stdout.write(` ${op.name}`);
        } catch (error) {
          throw new Error(`${app.framework} / ${op.name}: ${(error as Error).message}`);
        } finally {
          await page.close();
        }
      }
      memory[app.framework] = await measureMemory(browser, app);
      process.stdout.write('\n');
    }
  } finally {
    await browser.close();
    server.close();
  }

  const frameworks = apps.map((app) => app.framework);
  const colWidth = 14;
  console.log(`\nChrome ${version}, CPU throttle ${options.cpuThrottle}x. Median ms (ratio to fastest). Lower is better.\n`);
  console.log(pad('operation', 30) + frameworks.map((f) => pad(f, colWidth, true)).join(''));
  const ratios: Record<string, number[]> = {};
  for (const op of options.ops) {
    const row = timings[op.name]!;
    const best = Math.min(...frameworks.map((f) => row[f]!.median));
    console.log(pad(op.label, 30) + frameworks.map((f) => {
      const ratio = row[f]!.median / best;
      (ratios[f] ??= []).push(ratio);
      return pad(`${row[f]!.median.toFixed(2)} (${ratio.toFixed(2)})`, colWidth, true);
    }).join(''));
  }
  const geomean = (values: number[]) => Math.exp(values.reduce((sum, v) => sum + Math.log(v), 0) / values.length);
  console.log(pad('geometric mean of ratios', 30) + frameworks.map((f) => pad(geomean(ratios[f]!).toFixed(2), colWidth, true)).join(''));
  console.log('\n' + pad('bundle (min / gzip KB)', 30) + apps.map((a) => pad(`${(a.bytes / 1024).toFixed(1)} / ${(a.gzipBytes / 1024).toFixed(1)}`, colWidth, true)).join(''));
  console.log(pad('JS heap ready (MB)', 30) + frameworks.map((f) => pad(memory[f]!.readyMB.toFixed(2), colWidth, true)).join(''));
  console.log(pad('JS heap 1k rows (MB)', 30) + frameworks.map((f) => pad(memory[f]!.rows1kMB.toFixed(2), colWidth, true)).join(''));

  if (options.jsonPath) {
    const path = resolve(process.cwd(), options.jsonPath);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify({
      generatedAt: new Date().toISOString(),
      browser: `Chrome ${version}`,
      cpuThrottle: options.cpuThrottle,
      timings,
      memory,
      bundles: Object.fromEntries(apps.map((a) => [a.framework, { bytes: a.bytes, gzipBytes: a.gzipBytes }])),
    }, null, 2));
    console.log(`\nWrote ${path}`);
  }
}

await main();

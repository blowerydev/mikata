import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { PACKAGE_DOCS } from './package-docs';
import { readComponentDocs } from './ui-props';
import { sections, type SectionName } from './src/sections';
import {
  DOCS_BASE_PATH,
  DOCS_SITE_URL,
  htmlToMarkdown,
  renderApiIndexMarkdown,
  renderPackageDocMarkdown,
  renderUiPropsMarkdown,
} from './llms-markdown';

const GENERATED_README_MARKER =
  '<!-- Generated from apps/docs/package-docs.ts via `pnpm docs:llms`';

export interface RouteNavInfo {
  path: string;
  title: string;
  section: SectionName;
  order: number;
  description?: string;
}

export interface TopicBundleSpec {
  id: string;
  title: string;
  summary: string;
  whenToRead: string;
}

export const TOPIC_BUNDLES: readonly TopicBundleSpec[] = [
  {
    id: 'start',
    title: 'Start & FAQ',
    summary: 'Installation, project structure, package selection, first app, and common questions.',
    whenToRead: 'Setting up a new Mikata project, choosing packages, or answering general questions.',
  },
  {
    id: 'core',
    title: 'Core Concepts & Client Router',
    summary: 'Signals, reactivity, components, JSX compiler, control flow, context, model binding, boundaries, lifecycle, and @mikata/router.',
    whenToRead: 'Writing components, signals/effects, control flow, hydration, or client-side routing.',
  },
  {
    id: 'kit',
    title: 'App Framework (@mikata/kit)',
    summary: 'File-based routing, layouts, universal & server loaders, form actions, API routes, head metadata, sessions/CSRF, SSR/SSG, and deployment.',
    whenToRead: 'Building full-stack or SSR/SSG apps with @mikata/kit.',
  },
  {
    id: 'state',
    title: 'State, Queries, Persistence, i18n & Forms',
    summary: '@mikata/store, createQuery/createMutation, @mikata/persist, @mikata/i18n, and @mikata/form with schema resolvers.',
    whenToRead: 'Managing app state, async data fetching, storage persistence, translations, or forms.',
  },
  {
    id: 'ui',
    title: 'UI Guides, Theming & Utilities',
    summary: '@mikata/ui setup, tokens/theming, component categories, and reactive/DOM utilities (create*, on*, use*).',
    whenToRead: 'Styling, theming, choosing @mikata/ui components, or using UI utility helpers.',
  },
  {
    id: 'ui-props',
    title: '@mikata/ui Component Props Reference',
    summary: 'Complete prop tables for all @mikata/ui components extracted from TypeScript declarations.',
    whenToRead: 'Looking up exact prop names, types, or defaults for any @mikata/ui component.',
  },
  {
    id: 'tooling',
    title: 'Tooling, Testing & DevTools',
    summary: 'create-mikata CLI, Vite compiler plugin, ESLint rules, @mikata/testing, TypeScript setup, and DevTools.',
    whenToRead: 'Configuring Vite/TypeScript/ESLint, scaffolding apps, writing component tests, or debugging.',
  },
  {
    id: 'packages',
    title: 'Package API References',
    summary: 'Install commands, exports, core API tables, and examples for all 16 Mikata packages.',
    whenToRead: 'Checking exact package exports, install commands, or API signatures across packages.',
  },
];

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) results.push(...walkFiles(full));
    else results.push(full);
  }
  return results;
}

function readStringProp(obj: ts.ObjectLiteralExpression, name: string): string | undefined {
  for (const prop of obj.properties) {
    if (!ts.isPropertyAssignment(prop)) continue;
    const key = ts.isIdentifier(prop.name)
      ? prop.name.text
      : ts.isStringLiteral(prop.name)
        ? prop.name.text
        : undefined;
    if (key !== name) continue;
    if (ts.isStringLiteralLike(prop.initializer)) return prop.initializer.text;
  }
  return undefined;
}

function readNumberProp(obj: ts.ObjectLiteralExpression, name: string): number {
  for (const prop of obj.properties) {
    if (!ts.isPropertyAssignment(prop)) continue;
    const key = ts.isIdentifier(prop.name)
      ? prop.name.text
      : ts.isStringLiteral(prop.name)
        ? prop.name.text
        : undefined;
    if (key !== name) continue;
    if (ts.isNumericLiteral(prop.initializer)) return Number(prop.initializer.text);
  }
  return 0;
}

/** Extracts single-route `export const nav = { ... }` and `useMeta({ description })` from route TSX files. */
export function collectRouteNav(routesDir: string): RouteNavInfo[] {
  const sectionSet = new Set<string>(sections);
  const found: RouteNavInfo[] = [];

  for (const file of walkFiles(routesDir)) {
    if (!file.endsWith('.tsx')) continue;
    const rel = relative(routesDir, file).split(sep).join('/');
    if (rel.includes('[') || rel === '_layout.tsx' || rel === '404.tsx' || rel === 'index.tsx') {
      continue;
    }

    const source = readFileSync(file, 'utf8');
    const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);

    let title: string | undefined;
    let section: string | undefined;
    let order = 0;
    let description: string | undefined;

    function visit(node: ts.Node) {
      if (ts.isVariableStatement(node)) {
        const exported = node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
        if (exported) {
          for (const decl of node.declarationList.declarations) {
            if (
              ts.isIdentifier(decl.name) &&
              decl.name.text === 'nav' &&
              decl.initializer &&
              ts.isObjectLiteralExpression(decl.initializer)
            ) {
              title = readStringProp(decl.initializer, 'title');
              section = readStringProp(decl.initializer, 'section');
              order = readNumberProp(decl.initializer, 'order');
            }
          }
        }
      }
      if (
        ts.isCallExpression(node) &&
        ts.isIdentifier(node.expression) &&
        node.expression.text === 'useMeta' &&
        node.arguments[0] &&
        ts.isObjectLiteralExpression(node.arguments[0])
      ) {
        description = readStringProp(node.arguments[0], 'description') ?? description;
      }
      ts.forEachChild(node, visit);
    }

    visit(ast);

    if (!title || !section || !sectionSet.has(section)) continue;
    const routePath = '/' + rel.replace(/\.tsx$/, '').replace(/\/index$/, '');
    found.push({
      path: routePath,
      title,
      section: section as SectionName,
      order,
      description,
    });
  }

  const sectionOrder = new Map<string, number>(sections.map((s, i) => [s, i]));
  return found.sort((a, b) => {
    const secDiff = (sectionOrder.get(a.section) ?? 99) - (sectionOrder.get(b.section) ?? 99);
    if (secDiff !== 0) return secDiff;
    if (a.order !== b.order) return a.order - b.order;
    return a.title.localeCompare(b.title);
  });
}

/** Demotes markdown headings by one level (`#` → `##`) while preserving fenced code blocks. */
export function demoteHeadings(markdown: string): string {
  let inFence = false;
  let fenceChar = '';
  return markdown
    .split('\n')
    .map((line) => {
      const fenceMatch = line.match(/^(`{3,}|~{3,})/);
      if (fenceMatch) {
        const marker = fenceMatch[1]![0]!;
        if (!inFence) {
          inFence = true;
          fenceChar = marker;
        } else if (marker === fenceChar) {
          inFence = false;
          fenceChar = '';
        }
        return line;
      }
      if (inFence) return line;
      return line.replace(/^(#{1,5})(\s+)/, '#$1$2');
    })
    .join('\n');
}

function writeOut(filePath: string, content: string): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, content, 'utf8');
}

function formatBundle(title: string, summary: string, pages: string[]): string {
  const sectionsText = pages.map((md) => demoteHeadings(md.trim())).join('\n\n---\n\n');
  return `# Mikata — ${title}\n\n> ${summary}\n\n${sectionsText}\n`;
}

function buildLlmsIndex(
  coreGuide: string,
  routes: readonly RouteNavInfo[],
  bundleSizes: Record<string, number>,
  baseUrl: string,
): string {
  const lines: string[] = [
    '# Mikata',
    '',
    '> Mikata is a reactive UI framework for building web applications. It uses fine-grained reactivity (signals + reactive proxies), compiles JSX to direct DOM operations (no virtual DOM), and runs component functions exactly once (setup pattern). It is NOT React, Vue, or SolidJS.',
    '',
    coreGuide.trim(),
    '',
    '## Topic Bundles (Recommended for Agents)',
    '',
    'Load only the topic bundle you need instead of the full reference. Append `.md` to any docs page URL for a single page, or use `llms-full.txt` for a single-file dump.',
    '',
  ];

  for (const bundle of TOPIC_BUNDLES) {
    const kb = Math.max(1, Math.round((bundleSizes[bundle.id] ?? 0) / 1024));
    lines.push(
      `- [${bundle.title}](${baseUrl}/llms/${bundle.id}.md) (~${kb} KB): ${bundle.summary}`,
    );
  }
  lines.push(
    `- [Complete Reference (llms-full.txt)](${baseUrl}/llms-full.txt): Single-file concatenation of the core guide and all topic bundles.`,
    '',
    '## Documentation Pages',
    '',
  );

  for (const section of sections) {
    if (section === 'Packages') continue;
    const sectionRoutes = routes.filter((r) => r.section === section);
    if (sectionRoutes.length === 0) continue;
    lines.push(`### ${section}`, '');
    for (const route of sectionRoutes) {
      const desc = route.description ? `: ${route.description}` : '';
      lines.push(`- [${route.title}](${baseUrl}${route.path}.md)${desc}`);
    }
    lines.push('');
  }

  lines.push('### Packages', '');
  lines.push(`- [API Index](${baseUrl}/api.md): Every documented public API across all Mikata packages.`);
  for (const pkg of PACKAGE_DOCS) {
    lines.push(`- [${pkg.title}](${baseUrl}/packages/${pkg.slug}.md): ${pkg.description}`);
  }
  lines.push('');

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

function buildSkillMarkdown(coreGuide: string, baseUrl: string): string {
  const lines: string[] = [
    '---',
    'name: mikata',
    'description: Build and debug web applications with the Mikata UI framework (signals, compiled JSX without virtual DOM, setup-once components, @mikata/router, @mikata/kit SSR/SSG, @mikata/store, @mikata/form, @mikata/i18n, and @mikata/ui). Use whenever writing, reviewing, or migrating Mikata code.',
    '---',
    '',
    '# Mikata Framework Guide',
    '',
    'Mikata uses fine-grained signals, reactive proxies, JSX compiled to direct DOM operations (no virtual DOM), and setup-once component functions. It is **not** React, Vue, or SolidJS.',
    '',
    coreGuide.trim(),
    '',
    '## Reference Files (Progressive Disclosure)',
    '',
    'Read only the reference file(s) relevant to the current task:',
    '',
    '| Reference | Read when |',
    '| --- | --- |',
  ];

  for (const bundle of TOPIC_BUNDLES) {
    lines.push(`| [\`references/${bundle.id}.md\`](references/${bundle.id}.md) | ${bundle.whenToRead} |`);
  }

  lines.push(
    '',
    `Online docs index: ${baseUrl}/llms.txt`,
    '',
  );

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

export interface GenerateLlmDocsOptions {
  docsDir?: string;
  repoDir?: string;
  staticDir?: string;
  syncRepo?: boolean;
  baseUrl?: string;
}

export interface GenerateLlmDocsResult {
  pageCount: number;
  bundleSizes: Record<string, number>;
  llmsTxtBytes: number;
  llmsFullBytes: number;
  syncedReadmes: string[];
}

export function generateLlmDocs(options: GenerateLlmDocsOptions = {}): GenerateLlmDocsResult {
  const docsDir = options.docsDir ?? dirname(fileURLToPath(import.meta.url));
  const repoDir = options.repoDir ?? resolve(docsDir, '../..');
  const staticDir = options.staticDir ?? join(docsDir, 'dist/static');
  const routesDir = join(docsDir, 'src/routes');
  const uiSrcDir = join(repoDir, 'packages/ui/src');
  const baseUrl = options.baseUrl ?? DOCS_SITE_URL;

  const coreGuide = readFileSync(join(docsDir, 'llms-core.md'), 'utf8');
  const routes = collectRouteNav(routesDir);
  const uiGroups = readComponentDocs(uiSrcDir);

  const pageMarkdown = new Map<string, string>();

  // 1. Concrete guide routes from prerendered HTML (or structured generators for /api & /ui/components)
  for (const route of routes) {
    let md: string;
    if (route.path === '/ui/components') {
      md = renderUiPropsMarkdown(uiGroups);
    } else if (route.path === '/api') {
      md = renderApiIndexMarkdown(PACKAGE_DOCS, baseUrl);
    } else {
      const htmlPath = join(staticDir, route.path.slice(1), 'index.html');
      if (!existsSync(htmlPath)) {
        throw new Error(
          `Missing prerendered HTML for route ${route.path} at ${htmlPath}. Run the docs build first.`,
        );
      }
      md = htmlToMarkdown(readFileSync(htmlPath, 'utf8'), {
        baseUrl,
        basePath: DOCS_BASE_PATH,
      });
    }
    pageMarkdown.set(route.path, md);
    writeOut(join(staticDir, `${route.path.slice(1)}.md`), md);
  }

  // 2. Package reference pages from PACKAGE_DOCS
  const packagePages: string[] = [];
  for (const pkg of PACKAGE_DOCS) {
    const md = renderPackageDocMarkdown(pkg, { baseUrl });
    const routePath = `/packages/${pkg.slug}`;
    pageMarkdown.set(routePath, md);
    packagePages.push(md);
    writeOut(join(staticDir, `packages/${pkg.slug}.md`), md);
  }

  // 3. Topic bundles in dist/static/llms/*.md
  const pagesForSections = (
    targetSections: readonly SectionName[],
    exclude: readonly string[] = [],
  ): string[] => {
    const excluded = new Set(exclude);
    return routes
      .filter((r) => targetSections.includes(r.section) && !excluded.has(r.path))
      .map((r) => pageMarkdown.get(r.path)!);
  };

  const bundleMap: Record<string, string> = {
    start: formatBundle(
      TOPIC_BUNDLES[0]!.title,
      TOPIC_BUNDLES[0]!.summary,
      pagesForSections(['Start']),
    ),
    core: formatBundle(
      TOPIC_BUNDLES[1]!.title,
      TOPIC_BUNDLES[1]!.summary,
      pagesForSections(['Core Concepts']),
    ),
    kit: formatBundle(
      TOPIC_BUNDLES[2]!.title,
      TOPIC_BUNDLES[2]!.summary,
      pagesForSections(['App Framework']),
    ),
    state: formatBundle(
      TOPIC_BUNDLES[3]!.title,
      TOPIC_BUNDLES[3]!.summary,
      pagesForSections(['State & Data']),
    ),
    ui: formatBundle(
      TOPIC_BUNDLES[4]!.title,
      TOPIC_BUNDLES[4]!.summary,
      pagesForSections(['UI'], ['/ui/components']),
    ),
    'ui-props': pageMarkdown.get('/ui/components')!,
    tooling: formatBundle(
      TOPIC_BUNDLES[6]!.title,
      TOPIC_BUNDLES[6]!.summary,
      pagesForSections(['Tooling']),
    ),
    packages: formatBundle(
      TOPIC_BUNDLES[7]!.title,
      TOPIC_BUNDLES[7]!.summary,
      packagePages,
    ),
  };

  const bundleSizes: Record<string, number> = {};
  for (const bundle of TOPIC_BUNDLES) {
    const content = bundleMap[bundle.id]!;
    bundleSizes[bundle.id] = Buffer.byteLength(content, 'utf8');
    writeOut(join(staticDir, 'llms', `${bundle.id}.md`), content);
  }

  // 4. llms.txt (compact index) + llms-full.txt (complete concatenation)
  const llmsTxt = buildLlmsIndex(coreGuide, routes, bundleSizes, baseUrl);
  writeOut(join(staticDir, 'llms.txt'), llmsTxt);

  const llmsFull = [
    '# Mikata — Complete Documentation',
    '',
    '> Single-file concatenation of the Mikata core guide and all topic documentation bundles. For smaller context windows, start with llms.txt and fetch only the topic bundle you need.',
    '',
    coreGuide.trim(),
    ...TOPIC_BUNDLES.map((b) => `\n---\n\n${bundleMap[b.id]!.trim()}`),
    '',
  ].join('\n');
  writeOut(join(staticDir, 'llms-full.txt'), llmsFull);

  // 5. Optional sync to committed repo artifacts: root llms.txt, Agent Skill, and generated package READMEs
  const syncedReadmes: string[] = [];
  if (options.syncRepo) {
    writeOut(join(repoDir, 'llms.txt'), llmsTxt);

    const skillDir = join(repoDir, 'skills/mikata');
    writeOut(join(skillDir, 'SKILL.md'), buildSkillMarkdown(coreGuide, baseUrl));
    for (const bundle of TOPIC_BUNDLES) {
      writeOut(join(skillDir, 'references', `${bundle.id}.md`), bundleMap[bundle.id]!);
    }

    for (const pkg of PACKAGE_DOCS) {
      const pkgDir = join(repoDir, pkg.source);
      if (!existsSync(pkgDir)) continue;
      const readmePath = join(pkgDir, 'README.md');
      if (existsSync(readmePath)) {
        const existing = readFileSync(readmePath, 'utf8');
        if (!existing.startsWith(GENERATED_README_MARKER)) {
          // Preserve hand-authored package READMEs (e.g. packages/kit/README.md).
          continue;
        }
      }
      writeOut(readmePath, renderPackageDocMarkdown(pkg, { baseUrl, forNpmReadme: true }));
      syncedReadmes.push(relative(repoDir, readmePath).split(sep).join('/'));
    }
  }

  return {
    pageCount: pageMarkdown.size,
    bundleSizes,
    llmsTxtBytes: Buffer.byteLength(llmsTxt, 'utf8'),
    llmsFullBytes: Buffer.byteLength(llmsFull, 'utf8'),
    syncedReadmes,
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const syncRepo = process.argv.includes('--sync');
  const result = generateLlmDocs({ syncRepo });
  const totalKb = (result.llmsFullBytes / 1024).toFixed(1);
  const indexKb = (result.llmsTxtBytes / 1024).toFixed(1);
  console.log(
    `Generated ${result.pageCount} markdown pages, ${Object.keys(result.bundleSizes).length} topic bundles, llms.txt (${indexKb} KB), llms-full.txt (${totalKb} KB).`,
  );
  if (syncRepo) {
    console.log(
      `Synced root llms.txt, skills/mikata/, and ${result.syncedReadmes.length} package READMEs.`,
    );
  }
}

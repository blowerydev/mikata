import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { codeToHtml } from 'shiki';
import type { Plugin } from 'vite';
import { PACKAGE_DOCS } from './package-docs';
import { componentDocFiles, readComponentDocs } from './ui-props';
import { componentPath } from './src/ui-catalog';

export function apiSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

export function parsePage(source: string, file: string) {
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const headings: { title: string; id: string; offset: number; closeOffset: number }[] = [];
  const examples: { code: string; lang: string; start: number; end: number }[] = [];
  function visit(node: ts.Node) {
    if (ts.isJsxElement(node) && node.openingElement.tagName.getText() === 'h2') {
      const title = node.children.map(child => child.getText()).join('').replaceAll('&amp;', '&');
      const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      let id = slug;
      for (let i = 2; headings.some(item => item.id === id); i++) id = slug + '-' + i;
      headings.push({
        title,
        id,
        offset: node.openingElement.tagName.end,
        closeOffset: node.closingElement.getStart(),
      });
    }
    if (ts.isAwaitExpression(node) && ts.isCallExpression(node.expression)
      && node.expression.expression.getText() === 'highlight') {
      const [code, lang] = node.expression.arguments;
      if (!code || !ts.isStringLiteralLike(code) || (lang && !ts.isStringLiteralLike(lang))) {
        throw new Error(`Use literal code and language in ${file}`);
      }
      examples.push({ code: code.text, lang: lang?.text ?? 'tsx', start: node.getStart(), end: node.end });
    }
    ts.forEachChild(node, visit);
  }
  visit(ast);
  return { headings, examples };
}

async function highlight(code: string, lang = 'tsx') {
  const html = await codeToHtml(code.trim(), {
    lang, themes: { light: 'github-light', dark: 'github-dark' }, defaultColor: false,
  });
  return html.replace(/^<pre\b/, `<pre data-lang="${lang}"`);
}

export function docsPlugin(): Plugin {
  let root: string;
  const indexId = 'virtual:docs-index';
  const packagesId = 'virtual:package-guides';
  const componentsId = 'virtual:ui-components';
  return {
    name: 'mikata-docs',
    enforce: 'pre',
    configResolved(config) { root = join(config.root, 'src/routes'); },
    resolveId(id) {
      if (id === indexId || id === packagesId || id === componentsId) return '\0' + id;
    },
    async load(id) {
      if (id === '\0' + packagesId) {
        const guides = await Promise.all(PACKAGE_DOCS.map(async pkg => ({
          ...pkg,
          installRaw: pkg.install,
          example: await highlight(pkg.example, pkg.exampleLang),
          install: await highlight(pkg.install, 'shell'),
        })));
        return 'export const guides = ' + JSON.stringify(guides);
      }
      if (id === '\0' + componentsId) {
        const uiSrc = join(root, '../../../../packages/ui/src');
        for (const file of componentDocFiles(uiSrc)) this.addWatchFile(file);
        return 'export const componentGroups = ' + JSON.stringify(readComponentDocs(uiSrc));
      }
      if (id !== '\0' + indexId) return;
      const outlines: Record<string, { title: string; id: string }[]> = {};
      for (const name of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
        if (!name.endsWith('.tsx')) continue;
        const file = join(root, name);
        this.addWatchFile(file);
        const { headings } = parsePage(readFileSync(file, 'utf8'), file);
        const path = ('/' + name.replaceAll('\\', '/').replace(/(?:index)?\.tsx$/, '')).replace(/\/+$/, '') || '/';
        outlines[path] = headings.map(({ title, id }) => ({ title, id }));
      }
      const apis = PACKAGE_DOCS.flatMap(pkg => pkg.apis.map(row => ({
        ...row, package: pkg.title, path: '/packages/' + pkg.slug + '#api-' + apiSlug(row.name),
      }))).sort((a, b) => a.name.localeCompare(b.name));
      const uiSrc = join(root, '../../../../packages/ui/src');
      for (const file of componentDocFiles(uiSrc)) this.addWatchFile(file);
      const uiComponents = readComponentDocs(uiSrc).flatMap((group) =>
        group.components.map((component) => ({
          name: component.name,
          group: group.title,
          path: componentPath(component.name),
        })),
      );
      const pkgFile = join(root, '../../../../packages/mikata/package.json');
      this.addWatchFile(pkgFile);
      const { version } = JSON.parse(readFileSync(pkgFile, 'utf8'));
      return `export const outlines = ${JSON.stringify(outlines)};
        export const apis = ${JSON.stringify(apis)};
        export const uiComponents = ${JSON.stringify(uiComponents)};
        export const version = ${JSON.stringify(version)};`;
    },
    async transform(source, id) {
      if (!id.endsWith('.tsx') || relative(root, id).startsWith('..')) return;
      const { headings, examples } = parsePage(source, id);
      const edits = await Promise.all(examples.map(async ({ start, end, code, lang }) => ({
        start, end, text: JSON.stringify(await highlight(code, lang)),
      })));
      for (const { id, offset, closeOffset } of headings) {
        edits.push({ start: offset, end: offset, text: ` id="${id}"` });
        edits.push({
          start: closeOffset,
          end: closeOffset,
          text: `<a class="heading-anchor" href="#${id}" aria-label="Link to section">#</a>`,
        });
      }
      for (const { start, end, text } of edits.sort((a, b) => b.start - a.start)) {
        source = source.slice(0, start) + text + source.slice(end);
      }
      return { code: source, map: null };
    },
  };
}

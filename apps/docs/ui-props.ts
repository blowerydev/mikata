/** Reads component props from `@mikata/ui`'s type declarations for the UI reference page. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

export interface PropDoc { name: string; type: string; required: boolean; description: string }
export interface ComponentDoc { name: string; props: PropDoc[]; parts: string[]; sourceDir: string }
export interface ComponentGroup { title: string; components: ComponentDoc[] }

const parse = (file: string) =>
  ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);

/** Exported component names, grouped by the section comments in the package entry. */
function exportedGroups(entry: string): { title: string; entries: { name: string; sourceDir: string }[] }[] {
  const groups: { title: string; entries: { name: string; sourceDir: string }[] }[] = [];
  for (const line of readFileSync(entry, 'utf8').replace(/\{\s*([^}]*?)\s*\}/g, (_, names) =>
    `{ ${names.replace(/\s+/g, ' ')} }`).split(/\r?\n/)) {
    const title = line.match(/^\/\/ ([A-Z][\w ]+)$/);
    if (title) groups.push({ title: title[1], entries: [] });
    const match = line.match(/^export \{ (.+?) \} from '\.\/components\/([^']+)'/);
    if (match) {
      const sourceDir = match[2];
      const names = match[1].split(',').map(name => name.trim()).filter(Boolean);
      groups.at(-1)!.entries.push(...names.map(name => ({ name, sourceDir })));
    }
  }
  return groups.filter(group => group.entries.length > 0);
}

export function readComponentDocs(uiSrc: string): ComponentGroup[] {
  const interfaces = new Map<string, ts.InterfaceDeclaration>();
  const literals = new Map<string, string>();
  const partsAliases = new Map<string, ts.TypeNode>();
  const components = join(uiSrc, 'components');
  for (const dir of readdirSync(components)) {
    for (const file of readdirSync(join(components, dir)).filter(name => name.endsWith('.types.ts'))) {
      for (const node of parse(join(components, dir, file)).statements) {
        if (ts.isInterfaceDeclaration(node)) interfaces.set(node.name.text, node);
        else if (ts.isTypeAliasDeclaration(node)) {
          if (node.name.text.endsWith('Parts')) {
            partsAliases.set(node.name.text, node.type);
          } else if (ts.isUnionTypeNode(node.type)
            && node.type.types.every(type => ts.isLiteralTypeNode(type))) {
            // Show `'a' | 'b'` instead of the alias that names it.
            literals.set(node.name.text, node.type.getText().replace(/^\|\s*/, ''));
          }
        }
      }
    }
  }

  const resolveParts = (typeNode: ts.TypeNode | undefined, seen = new Set<string>()): string[] => {
    if (!typeNode) return [];
    if (ts.isUnionTypeNode(typeNode)) {
      return typeNode.types.flatMap(t => resolveParts(t, seen));
    }
    if (ts.isLiteralTypeNode(typeNode) && ts.isStringLiteral(typeNode.literal)) {
      return [typeNode.literal.text];
    }
    if (ts.isTypeReferenceNode(typeNode) && ts.isIdentifier(typeNode.typeName)) {
      const ref = typeNode.typeName.text;
      if (seen.has(ref)) return [];
      seen.add(ref);
      return resolveParts(partsAliases.get(ref), seen);
    }
    return [];
  };

  const partsOf = (name: string, props: PropDoc[]): string[] => {
    const direct = partsAliases.get(name + 'Parts');
    if (direct) return [...new Set(resolveParts(direct))];
    const classNamesProp = props.find(p => p.name === 'classNames');
    const match = classNamesProp?.type.match(/ClassNamesInput<([A-Za-z0-9_]+)>/);
    if (match) return [...new Set(resolveParts(partsAliases.get(match[1])))];
    return [];
  };

  const propsOf = (node: ts.InterfaceDeclaration): PropDoc[] => {
    const own = node.members.filter(ts.isPropertySignature).map(member => ({
      name: member.name.getText().replace(/^['"]|['"]$/g, ''),
      type: (literals.get(member.type!.getText()) ?? member.type!.getText()).replace(/\s+/g, ' '),
      required: !member.questionToken,
      description: ts.getJSDocCommentsAndTags(member)
        .map(doc => ts.getTextOfJSDocComment(doc.comment) ?? '').join(' ').replace(/\s+/g, ' ').trim(),
    }));
    const inherited = (node.heritageClauses ?? []).flatMap(clause => clause.types)
      .flatMap(type => {
        const parent = interfaces.get(type.expression.getText());
        return parent ? propsOf(parent) : [];
      });
    const names = new Set(own.map(prop => prop.name));
    return [...own, ...inherited.filter(prop => !names.has(prop.name))];
  };

  return exportedGroups(join(uiSrc, 'index.ts')).map(({ title, entries }) => ({
    title,
    components: entries.flatMap(({ name, sourceDir }) => {
      const declaration = interfaces.get(name + 'Props');
      if (!declaration) return [];
      const props = propsOf(declaration);
      return [{ name, props, parts: partsOf(name, props), sourceDir }];
    }),
  })).filter(group => group.components.length > 0);
}

/** Every declaration file the reference is built from, for the dev server to watch. */
export function componentDocFiles(uiSrc: string): string[] {
  const components = join(uiSrc, 'components');
  if (!existsSync(components)) return [];
  return [join(uiSrc, 'index.ts'), ...readdirSync(components, { recursive: true, encoding: 'utf8' })
    .filter(name => name.endsWith('.types.ts')).map(name => join(components, name))];
}

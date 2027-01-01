import type { types as BabelTypes, NodePath } from '@babel/core';
import {
  PUBLIC_RUNTIME_MODULES,
  STATIC_CALLBACK_CALLEES,
  type Binding,
  type Scope,
} from './transform-types';

const CONTROL_FLOW = new Set(['each', 'show', 'switchMatch', 'portal', 'transition', 'transitionGroup']);

export function createTransformHelpers(t: typeof BabelTypes) {
  function isStaticCallbackParam(binding: Binding | undefined): boolean {
    if (!binding || binding.kind !== 'param') return false;
    let p = binding.path as NodePath | null;
    while (p && !t.isArrowFunctionExpression(p.node) && !t.isFunctionExpression(p.node)) {
      p = p.parentPath;
    }
    if (!p) return false;
    const fn = p;
    const call = fn.parentPath;
    if (!call || !t.isCallExpression(call.node)) return false;
    if (call.node.callee === fn.node) return false;
    const callee = call.node.callee;
    if (!t.isIdentifier(callee)) return false;
    return STATIC_CALLBACK_CALLEES.has(callee.name);
  }

  function isImportedRuntimeHelper(scope: Scope | undefined, name: string): boolean {
    const binding = scope?.getBinding(name);
    if (!binding) return false;
    const parent = binding.path.parentPath?.node;
    if (!t.isImportDeclaration(parent)) return false;
    return PUBLIC_RUNTIME_MODULES.has(parent.source.value);
  }

  function isStaticJSXBranch(node: BabelTypes.Node): boolean {
    if (t.isJSXFragment(node)) {
      return node.children.every((child) => {
        if (t.isJSXText(child)) return true;
        if (t.isJSXExpressionContainer(child)) return t.isJSXEmptyExpression(child.expression);
        if (t.isJSXElement(child) || t.isJSXFragment(child)) return isStaticJSXBranch(child);
        return false;
      });
    }

    if (!t.isJSXElement(node)) return false;
    if (isComponent(node.openingElement.name)) return false;

    for (const attr of node.openingElement.attributes) {
      if (t.isJSXSpreadAttribute(attr)) return false;
      const name = attr.name;
      if (!t.isJSXIdentifier(name)) return false;
      if (name.name === 'ref' || /^on[A-Z]/.test(name.name)) return false;
      const value = attr.value;
      if (!value || t.isStringLiteral(value)) continue;
      if (
        t.isJSXExpressionContainer(value) &&
        (t.isStringLiteral(value.expression) ||
          t.isNumericLiteral(value.expression) ||
          t.isBooleanLiteral(value.expression))
      ) {
        continue;
      }
      return false;
    }

    return node.children.every((child) => {
      if (t.isJSXText(child)) return true;
      if (t.isJSXExpressionContainer(child)) return t.isJSXEmptyExpression(child.expression);
      if (t.isJSXElement(child) || t.isJSXFragment(child)) return isStaticJSXBranch(child);
      return false;
    });
  }

  function branchReturnsStaticJSX(arg: BabelTypes.CallExpression['arguments'][number] | undefined): boolean {
    if (!arg || t.isSpreadElement(arg)) return false;
    if (!t.isArrowFunctionExpression(arg) && !t.isFunctionExpression(arg)) return false;
    if (t.isJSXElement(arg.body) || t.isJSXFragment(arg.body)) {
      return isStaticJSXBranch(arg.body);
    }
    if (!t.isBlockStatement(arg.body)) return false;
    const returns = arg.body.body.filter((stmt): stmt is BabelTypes.ReturnStatement => t.isReturnStatement(stmt));
    return returns.length === 1 && !!returns[0].argument && isStaticJSXBranch(returns[0].argument);
  }

  function canAutoStaticShow(node: BabelTypes.CallExpression, scope?: Scope): boolean {
    if (!t.isIdentifier(node.callee, { name: 'show' })) return false;
    if (!isImportedRuntimeHelper(scope, 'show')) return false;
    if (node.arguments.length < 2 || node.arguments.length > 3) return false;
    if (!branchReturnsStaticJSX(node.arguments[1])) return false;
    return node.arguments.length === 2 || branchReturnsStaticJSX(node.arguments[2]);
  }

  function isMember(
    node: BabelTypes.Node,
  ): node is BabelTypes.MemberExpression | BabelTypes.OptionalMemberExpression {
    return t.isMemberExpression(node) || t.isOptionalMemberExpression(node);
  }

  function isCall(
    node: BabelTypes.Node,
  ): node is BabelTypes.CallExpression | BabelTypes.OptionalCallExpression {
    return t.isCallExpression(node) || t.isOptionalCallExpression(node);
  }

  /** Whether `node` is a call like `each(...)`, whose result follows the signals it reads. */
  function updatesItself(node: BabelTypes.Expression, scope?: Scope): boolean {
    return (
      isCall(node) &&
      t.isIdentifier(node.callee) &&
      CONTROL_FLOW.has(node.callee.name) &&
      isImportedRuntimeHelper(scope, node.callee.name)
    );
  }

  /** `row.id` or `row.label()`, where `row` is the parameter of an `each()` style callback. */
  function readsListItem(node: BabelTypes.Expression, scope?: Scope): boolean {
    const path = isCall(node) ? node.callee : node;
    if (!isMember(path)) return false;
    const root = rootIdentifier(path);
    return !!root && isStaticCallbackParam(scope?.getBinding(root.name));
  }

  function rootIdentifier(node: BabelTypes.Expression): BabelTypes.Identifier | null {
    let current: BabelTypes.Expression = node;
    while (isMember(current)) {
      if (current.computed) return null;
      current = current.object as BabelTypes.Expression;
    }
    return t.isIdentifier(current) ? current : null;
  }

  /**
   * Whether evaluating the expression may read a signal, so it needs an
   * effect: any call, or any property read except on a list item. Those count
   * as well with `orItem`.
   */
  function isPotentiallyReactive(node: BabelTypes.Node, scope?: Scope, orItem = false): boolean {
    if (isCall(node) || t.isTaggedTemplateExpression(node)) return true;
    if (isMember(node)) return orItem || !readsListItem(node, scope);
    // Evaluated later, or creates its own effects.
    if (t.isFunction(node) || t.isClass(node) || t.isJSX(node)) return false;
    return (t.VISITOR_KEYS[node.type] ?? []).some((key) => {
      const child = (node as unknown as Record<string, unknown>)[key];
      return (Array.isArray(child) ? child : [child]).some(
        (item: BabelTypes.Node | null | undefined) =>
          !!item && !t.isTSType(item) && isPotentiallyReactive(item, scope, orItem),
      );
    });
  }

  /** Whether the only thing in the expression that may be reactive is a list item, like in `row.id + 1`. */
  function needsOnlyItem(node: BabelTypes.Node, scope?: Scope): boolean {
    return !isPotentiallyReactive(node, scope) && isPotentiallyReactive(node, scope, true);
  }

  function isComponent(
    name: BabelTypes.JSXIdentifier | BabelTypes.JSXMemberExpression | BabelTypes.JSXNamespacedName,
  ): boolean {
    if (t.isJSXIdentifier(name)) return /^[A-Z]/.test(name.name);
    if (t.isJSXMemberExpression(name)) return true;
    return false;
  }

  function jsxNameToExpression(
    name: BabelTypes.JSXIdentifier | BabelTypes.JSXMemberExpression | BabelTypes.JSXNamespacedName,
  ): BabelTypes.Expression {
    if (t.isJSXIdentifier(name)) return t.identifier(name.name);
    if (t.isJSXMemberExpression(name)) {
      return t.memberExpression(
        jsxNameToExpression(name.object) as BabelTypes.Expression,
        t.identifier(name.property.name),
      );
    }
    throw new Error('Namespaced JSX names are not supported');
  }

  function getAttrValue(
    value: BabelTypes.JSXAttribute['value'],
  ): BabelTypes.Expression {
    if (!value) return t.booleanLiteral(true);
    if (t.isStringLiteral(value)) return value;
    if (t.isJSXExpressionContainer(value)) {
      if (t.isJSXEmptyExpression(value.expression)) {
        return t.identifier('undefined');
      }
      return value.expression;
    }
    if (t.isJSXElement(value) || t.isJSXFragment(value)) {
      return value as unknown as BabelTypes.Expression;
    }
    return t.identifier('undefined');
  }

  function isEventProp(name: string): boolean {
    return /^on[A-Z]/.test(name);
  }

  function eventName(propName: string): string {
    return propName.slice(2).toLowerCase();
  }

  function escapeHtml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function escapeAttr(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  }

  function cleanJSXText(text: string): string {
    const lines = text.split(/\r\n|\n|\r/);
    let result = '';
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];
      const isFirst = i === 0;
      const isLast = i === lines.length - 1;
      if (!isFirst) line = line.replace(/^[ \t]+/, '');
      if (!isLast) line = line.replace(/[ \t]+$/, '');
      if (line) {
        if (result && !isFirst) result += ' ';
        result += line;
      }
    }
    return result;
  }

  return {
    canAutoStaticShow,
    cleanJSXText,
    escapeAttr,
    escapeHtml,
    eventName,
    getAttrValue,
    isCall,
    isComponent,
    isEventProp,
    isMember,
    isPotentiallyReactive,
    needsOnlyItem,
    jsxNameToExpression,
    readsListItem,
    updatesItself,
  };
}

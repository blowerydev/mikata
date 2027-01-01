/**
 * Babel plugin that transforms JSX into direct DOM operations.
 *
 * Strategy: each native-element JSX tree compiles to a module-scope
 * `_template()` that cloneNode(true)s per instantiation. Walk code reaches
 * the elements that need wiring (events, reactive attrs, dynamic inserts);
 * fully-static subtrees stay baked into the template HTML and cost nothing
 * beyond the clone. Components and fragments fall back to `_createComponent`
 * / `_createFragment` and are inserted via `_insert` against comment markers.
 */

import type { PluginObj, types as BabelTypes } from '@babel/core';
import { findSharedSvgElements, isSvgElement, svgAttributeName } from './svg';
import { createTransformHelpers } from './transform-helpers';
import {
  DELEGATED_EVENTS,
  REACTIVITY_MODULE,
  RUNTIME_MODULE,
  SERVER_MODULE,
  NO_SLOT_PARENTS,
  TEXT_ONLY_ELEMENTS,
  VOID_ELEMENTS,
  type DeferredOp,
  type ElementPlan,
  type Plan,
  type PluginState,
  type Scope,
} from './transform-types';

export function mikataJSXPlugin({ types: t }: { types: typeof BabelTypes }): PluginObj<PluginState> {
  const {
    canAutoStaticShow,
    cleanJSXText,
    escapeAttr,
    escapeHtml,
    eventName,
    getAttrValue,
    isComponent,
    isCall,
    isEventProp,
    isMember,
    isPotentiallyReactive,
    needsOnlyItem,
    jsxNameToExpression,
    readsListItem,
    updatesItself,
  } = createTransformHelpers(t);

  /** JSX names whose HTML attribute is spelled differently. */
  const HTML_NAMES: Record<string, string> = {
    className: 'class',
    htmlFor: 'for',
    defaultValue: 'value',
    defaultChecked: 'checked',
    acceptCharset: 'accept-charset',
    httpEquiv: 'http-equiv',
  };

  /** Attributes whose booleans are the words "true" and "false". */
  const WORD_ATTRIBUTES = /^(?:aria-.*|draggable|spellcheck|contenteditable)$/i;

  /**
   * The names that an attribute after a spread takes from it. `_spread` compares
   * them, so they are spelled like its `attributeName` does. What is baked for
   * `value` is only the default, which the spread must not set either.
   */
  function namesTakenBy(name: string, svg: boolean): string[] {
    if (name === 'defaultValue' || name === 'defaultChecked') return [name.toLowerCase()];
    const htmlName = Object.hasOwn(HTML_NAMES, name) ? HTML_NAMES[name]! : name;
    if (svg) return [htmlName];
    const lower = htmlName.toLowerCase();
    return lower === 'value' || lower === 'checked' ? [lower, `default${lower}`] : [lower];
  }

  /** Props with no attribute equivalent, so they can't go in the template. */
  const PROPERTY_ONLY = new Set(['innerHTML', 'textContent', 'innerText', 'indeterminate']);

  function isPropertyOnly(tag: string, name: string): boolean {
    if (tag === 'textarea' || tag === 'select') {
      return name === 'value' || name === 'defaultValue' || PROPERTY_ONLY.has(name);
    }
    return PROPERTY_ONLY.has(name);
  }

  function addRuntimeImport(state: PluginState, name: string): void {
    state.runtimeImports.add(name);
  }

  function addReactivityImport(state: PluginState, name: string): void {
    state.reactivityImports.add(name);
  }

  function addServerImport(state: PluginState, name: string): void {
    state.serverImports.add(name);
  }

  function isSSRTarget(state: PluginState): boolean {
    return state.opts.generate === 'ssr';
  }

  /** The children that render something, text as a string. Leaves out comments and line breaks. */
  function renderedChildren(children: BabelTypes.JSXElement['children']) {
    return children.flatMap((child) => {
      if (t.isJSXText(child)) return cleanJSXText(child.value) || [];
      if (t.isJSXExpressionContainer(child) && t.isJSXEmptyExpression(child.expression)) return [];
      return child;
    });
  }

  /**
   * Like `renderedChildren`, without the spaces around all of them. A component
   * gets a lone child as it is and several as an array, so `<A> {x} </A>` has to
   * stay a lone child.
   */
  function componentChildren(children: BabelTypes.JSXElement['children']) {
    const rendered = renderedChildren(children);
    const trimEdge = (index: 0 | -1, spaces: RegExp) => {
      for (let edge = rendered.at(index); typeof edge === 'string'; edge = rendered.at(index)) {
        const text = edge.replace(spaces, '');
        rendered.splice(index, 1, ...(text ? [text] : []));
        if (text) return;
      }
    };
    trimEdge(0, /^[ \t]+/);
    trimEdge(-1, /[ \t]+$/);
    return rendered;
  }

  function buildElementPlan(
    node: BabelTypes.JSXElement,
    state: PluginState,
    scope?: Scope,
  ): ElementPlan {
    const tag = (node.openingElement.name as BabelTypes.JSXIdentifier).name;
    const svg = tag.toLowerCase() === 'svg' || isSvgElement(node, state.sharedSvgElements);
    const plan: ElementPlan = {
      kind: 'element',
      tag,
      svg,
      bakedAttrs: [],
      deferredOps: [],
      children: [],
    };
    const hasSpread = node.openingElement.attributes.some((attr) => t.isJSXSpreadAttribute(attr));
    /** With null, the element does not have the attribute. The last one of a name counts. */
    const bake = (name: string, value: string | null): void => {
      const isOther = ([baked]: [string, string]) => baked.toLowerCase() !== name.toLowerCase();
      plan.bakedAttrs = plan.bakedAttrs.filter(isOther);
      if (value !== null) plan.bakedAttrs.push([name, value]);
    };

    for (const attr of node.openingElement.attributes) {
      if (t.isJSXSpreadAttribute(attr)) {
        plan.deferredOps.push({ kind: 'spread', expr: attr.argument });
        continue;
      }
      const name = (attr as BabelTypes.JSXAttribute).name;
      if (!t.isJSXIdentifier(name)) continue;
      const propName = svg ? svgAttributeName(name.name) : name.name;
      const value = getAttrValue((attr as BabelTypes.JSXAttribute).value);

      if (propName === 'ref') {
        plan.deferredOps.push({ kind: 'ref', expr: value });
        continue;
      }
      if (isEventProp(propName)) {
        plan.deferredOps.push({ kind: 'event', eventName: eventName(propName), expr: value });
        continue;
      }
      if (isPotentiallyReactive(value, scope)) {
        plan.deferredOps.push({ kind: 'reactive-attr', name: propName, expr: value });
        continue;
      }
      if (needsOnlyItem(value, scope)) {
        plan.deferredOps.push({ kind: 'reactive-attr', name: propName, expr: value, item: true });
        continue;
      }
      if (isPropertyOnly(tag, propName)) {
        plan.deferredOps.push({ kind: 'runtime-attr', name: propName, expr: value });
        continue;
      }
      // Non-reactive — try to bake into template HTML.
      const htmlName = Object.hasOwn(HTML_NAMES, propName) ? HTML_NAMES[propName]! : propName;
      if (t.isBooleanLiteral(value)) {
        // The same as `_attributeValue` in the runtime.
        if (WORD_ATTRIBUTES.test(htmlName)) bake(htmlName, String(value.value));
        else bake(htmlName, value.value ? '' : null);
      } else if (t.isStringLiteral(value) || t.isNumericLiteral(value)) {
        bake(htmlName, String(value.value));
      } else {
        plan.deferredOps.push({ kind: 'runtime-attr', name: propName, expr: value });
        continue;
      }
      // Baked after a spread too: an input needs its `type` and `max` before the
      // spread sets its value. The spread leaves it alone (see `emitSpreads`).
      if (hasSpread) plan.deferredOps.push({ kind: 'fixed-attr', name: propName, expr: value });
    }

    // The HTML parser merges adjacent literals into one Text node and drops
    // empty strings. Keep the walker indices aligned with that parsed DOM.
    function appendText(text: string): void {
      if (!text) return;
      const previous = plan.children[plan.children.length - 1];
      if (previous?.kind === 'text') previous.text += text;
      else plan.children.push({ kind: 'text', text });
    }

    for (const child of node.children) {
      if (t.isJSXText(child)) {
        appendText(cleanJSXText(child.value));
      } else if (t.isJSXExpressionContainer(child)) {
        if (t.isJSXEmptyExpression(child.expression)) continue;
        const expr = child.expression;
        if (t.isStringLiteral(expr) || t.isNumericLiteral(expr)) {
          appendText(String(expr.value));
        } else {
          // `_insert` has to be at the slot before the JSX claims server nodes.
          const reactive = isPotentiallyReactive(expr, scope) || buildsNodes(expr);
          plan.children.push({
            kind: 'dynamic',
            expr: reactive && !isSSRTarget(state) ? placeItems(expr, state) : expr,
            reactive,
            item: !reactive && needsOnlyItem(expr, scope),
          });
        }
      } else if (t.isJSXElement(child)) {
        if (isComponent(child.openingElement.name)) {
          // Component child — treat as opaque Node to insert via marker.
          const compExpr = isSSRTarget(state)
            ? transformComponentSSR(child, state, scope)
            : transformComponent(child, state, scope);
          plan.children.push({ kind: 'node', expr: compExpr });
        } else {
          plan.children.push(buildElementPlan(child, state, scope));
        }
      } else if (t.isJSXFragment(child)) {
        const fragExpr = isSSRTarget(state)
          ? transformFragmentSSR(child, state, scope)
          : transformFragment(child, state, scope);
        plan.children.push({ kind: 'node', expr: fragExpr });
      }
    }

    // Text-bake optimisation: `<el>{expr}</el>` where the dynamic is the ONLY
    // child. Instead of emitting `_insert(el, expr)` — which creates a Text
    // node and appendChilds — we bake a whitespace Text node into the template
    // HTML and have the walker assign `.data` on it. Eliminates
    // createTextNode + appendChild per slot.
    //
    if (plan.children.length === 1 && plan.children[0].kind === 'dynamic') {
      const c = plan.children[0];
      c.bakeText = isText(c.expr, scope);
    }

    return plan;
  }

  /** Whether evaluating the expression builds JSX. In a nested function, it is built later. */
  function buildsNodes(node: BabelTypes.Node): boolean {
    if (t.isJSX(node)) return true;
    if (t.isFunction(node) || t.isClass(node)) return false;
    return (t.VISITOR_KEYS[node.type] ?? []).some((key) => {
      const child = (node as unknown as Record<string, unknown>)[key];
      return (Array.isArray(child) ? child : [child]).some(
        (item: BabelTypes.Node | null | undefined) => !!item && buildsNodes(item),
      );
    });
  }

  /**
   * Whether the content of a text-only element is left out of its template, and
   * built by `_insertText`: with more than one child, some of them need markers.
   */
  function insertsText(plan: ElementPlan): boolean {
    return (
      TEXT_ONLY_ELEMENTS.has(plan.tag.toLowerCase()) &&
      plan.children.length > 1 &&
      plan.children.every((child) => child.kind !== 'element')
    );
  }

  /**
   * Whether the expression can only produce text, so it can be assigned to a
   * text node's `.data`. Anything else might be a node, an array, a boolean
   * (which renders nothing) or a signal getter, and goes through `_insert`.
   *
   * Reads of a list item (`row.id`) are assumed to be text: that keeps large
   * lists fast, but means an item holding a node must not be rendered as an
   * element's only child.
   */
  function isText(expr: BabelTypes.Node, scope?: Scope): boolean {
    if ((expr as { type: string }).type === 'ParenthesizedExpression') {
      return isText((expr as unknown as { expression: BabelTypes.Expression }).expression, scope);
    }
    if (
      t.isTSAsExpression(expr) ||
      t.isTSTypeAssertion(expr) ||
      t.isTSNonNullExpression(expr) ||
      t.isTSSatisfiesExpression(expr)
    ) {
      return isText(expr.expression, scope);
    }
    if (t.isConditionalExpression(expr)) {
      return isText(expr.consequent, scope) && isText(expr.alternate, scope);
    }
    if (t.isLogicalExpression(expr)) {
      return isText(expr.left, scope) && isText(expr.right, scope);
    }
    if (isCall(expr)) {
      const callee = expr.callee;
      if (t.isIdentifier(callee)) return PRIMITIVE_CALLS.has(callee.name);
      if (isMember(callee)) {
        const method = callee.property;
        if (t.isIdentifier(method) && PRIMITIVE_METHODS.has(method.name)) return true;
        if (t.isIdentifier(method) && ARRAY_METHODS.has(method.name)) return false;
      }
    }
    if (readsListItem(expr as BabelTypes.Expression, scope)) {
      const read = isCall(expr) ? expr.callee : expr;
      return !(isMember(read) && t.isIdentifier(read.property, { name: 'children' }));
    }
    return (
      t.isStringLiteral(expr) ||
      t.isNumericLiteral(expr) ||
      t.isTemplateLiteral(expr) ||
      t.isNullLiteral(expr) ||
      t.isIdentifier(expr, { name: 'undefined' }) ||
      (t.isBinaryExpression(expr) && !t.BOOLEAN_BINARY_OPERATORS.includes(expr.operator)) ||
      (t.isUnaryExpression(expr) && ['+', '-', '~', 'typeof', 'void'].includes(expr.operator))
    );
  }

  const PRIMITIVE_CALLS = new Set([
    'String', 'Number', 'parseInt', 'parseFloat',
  ]);

  const PRIMITIVE_METHODS = new Set([
    'join', 'padEnd', 'padStart', 'toFixed', 'toISOString', 'toLocaleDateString',
    'toLocaleString', 'toLocaleTimeString', 'toLowerCase', 'toPrecision',
    'toString', 'toUpperCase', 'trim',
  ]);

  // Methods that may return an array of nodes, even on a list item.
  const ARRAY_METHODS = new Set([
    'map', 'flatMap', 'filter', 'flat', 'concat', 'slice', 'reverse', 'sort',
    'reduce', 'reduceRight',
  ]);

  function emitTemplateHTML(plan: Plan, parent?: ElementPlan, indexInParent?: number): string {
    if (plan.kind === 'text') {
      // The HTML parser doesn't decode entities inside these.
      return parent?.tag === 'style' || parent?.tag === 'script'
        ? plan.text
        : escapeHtml(plan.text);
    }
    if (plan.kind === 'dynamic') {
      // Text-bake: bake a space placeholder the walker will mutate via `.data`.
      if (plan.bakeText) return ' ';
      // Tail-dynamic optimisation: if this is the only child of its parent,
      // skip the comment marker and let the walker emit `_insert` with no
      // marker (appendChild semantics). Saves one comment node per slot.
      // Only safe as the sole child: without a marker the hydration cursor
      // starts at the parent's first child, so a preceding static sibling
      // would be adopted instead of the SSR slot.
      if (parent && parent.children.length === 1) {
        return '';
      }
      return '<!>';
    }
    if (plan.kind === 'node') {
      if (parent && parent.children.length === 1) {
        return '';
      }
      return '<!>';
    }
    const tag = plan.tag.toLowerCase();
    let html = `<${tag}`;
    for (const [name, value] of plan.bakedAttrs) {
      html += value === '' ? ` ${name}` : ` ${name}="${escapeAttr(value)}"`;
    }
    html += '>';
    if (!VOID_ELEMENTS.has(tag)) {
      if (!insertsText(plan)) {
        for (let i = 0; i < plan.children.length; i++) {
          html += emitTemplateHTML(plan.children[i], plan, i);
        }
      }
      html += `</${tag}>`;
    }
    return html;
  }

  /**
   * The attributes of a template that are not fixed: names separated by spaces,
   * with `*` for a spread, by the position of their element in the template.
   * Hydration needs them, to tell what another branch left on an element.
   */
  function dynamicAttributes(root: ElementPlan): [position: number, names: string][] {
    const all: [number, string][] = [];
    let position = 0;
    (function visit(plan: ElementPlan): void {
      const names = new Set<string>();
      for (const op of plan.deferredOps) {
        if (op.kind === 'spread') names.add('*');
        if ((op.kind !== 'reactive-attr' && op.kind !== 'runtime-attr') || PROPERTY_ONLY.has(op.name)) continue;
        names.add((Object.hasOwn(HTML_NAMES, op.name) ? HTML_NAMES[op.name]! : op.name).toLowerCase());
      }
      if (names.size) all.push([position, [...names].join(' ')]);
      position++;
      for (const child of plan.children) if (child.kind === 'element') visit(child);
    })(root);
    return all;
  }

  function needsWalking(plan: Plan): boolean {
    if (plan.kind === 'text') return false;
    if (plan.kind !== 'element') return true;
    if (plan.deferredOps.length > 0) return true;
    return plan.children.some(needsWalking);
  }

  function isTailDynamic(plan: ElementPlan, i: number): boolean {
    // Only safe to skip the marker when the dynamic is the sole child.
    // With preceding static siblings, hydration's marker-less cursor
    // starts at parent.childNodes[0] (the static sibling) and adopts
    // the wrong slot. Keeping this in sync with `emitTemplateHTML`'s
    // tail check is critical - if the template emits a `<!>` here but
    // the walker thinks it's tail, the marker becomes orphaned.
    if (plan.children.length !== 1 || i !== 0) return false;
    const c = plan.children[i];
    return c.kind === 'dynamic' || c.kind === 'node';
  }

  function buildPropWriteCall(
    targetId: BabelTypes.Identifier,
    propName: string,
    expr: BabelTypes.Expression,
    state: PluginState,
  ): BabelTypes.CallExpression {
    if (propName === 'class' || propName === 'className') {
      addRuntimeImport(state, '_setClass');
      return t.callExpression(t.identifier('_setClass'), [targetId, expr]);
    }
    if (propName === 'style') {
      addRuntimeImport(state, '_setStyle');
      return t.callExpression(t.identifier('_setStyle'), [targetId, expr]);
    }
    if (propName.startsWith('data-') || propName.startsWith('aria-')) {
      addRuntimeImport(state, '_setAttr');
      return t.callExpression(t.identifier('_setAttr'), [
        targetId,
        t.stringLiteral(propName),
        expr,
      ]);
    }
    addRuntimeImport(state, '_setProp');
    return t.callExpression(t.identifier('_setProp'), [
      targetId,
      t.stringLiteral(propName),
      expr,
    ]);
  }

  /** The statements that `emitWrite` made for a list item, with what each of them writes. */
  const itemWrites = new WeakMap<BabelTypes.Statement, BabelTypes.Expression>();

  /** Emit `write` in an effect. With `item`, in one that is only there if a list item is reactive. */
  function emitWrite(
    write: BabelTypes.Expression,
    item: boolean | undefined,
    state: PluginState,
    stmts: BabelTypes.Statement[],
  ): void {
    const helper = item ? '_itemEffect' : 'renderEffect';
    addReactivityImport(state, helper);
    const stmt = t.expressionStatement(t.callExpression(t.identifier(helper), [writeFunction([write])]));
    if (item) itemWrites.set(stmt, write);
    stmts.push(stmt);
  }

  /**
   * A block body, so that nothing is returned: an effect would take the value of
   * an assignment for its cleanup function.
   */
  function writeFunction(writes: BabelTypes.Expression[]): BabelTypes.ArrowFunctionExpression {
    return t.arrowFunctionExpression([], t.blockStatement(writes.map((write) => t.expressionStatement(write))));
  }

  /**
   * Do the writes for a list item that follow each other at once, since most
   * items are plain and need no effects. Lists have many rows, so a function and
   * a check for each write would add up.
   */
  function mergeItemWrites(stmts: BabelTypes.Statement[], state: PluginState): BabelTypes.Statement[] {
    const merged: BabelTypes.Statement[] = [];
    let run: BabelTypes.Statement[] = [];
    const flush = (): void => {
      if (run.length < 2) {
        merged.push(...run);
      } else {
        addReactivityImport(state, '_readsSignals');
        addReactivityImport(state, 'renderEffect');
        const writes = run.map((stmt) => itemWrites.get(stmt)!);
        merged.push(t.ifStatement(
          t.callExpression(t.identifier('_readsSignals'), [writeFunction(writes)]),
          t.blockStatement(writes.map((write) => t.expressionStatement(
            t.callExpression(t.identifier('renderEffect'), [writeFunction([t.cloneNode(write, true)])]),
          ))),
        ));
      }
      run = [];
    };
    for (const stmt of stmts) {
      if (itemWrites.has(stmt)) {
        run.push(stmt);
        continue;
      }
      // Finding the next element does not depend on the writes.
      if (!t.isVariableDeclaration(stmt)) flush();
      merged.push(stmt);
    }
    flush();
    return merged;
  }

  function emitOp(
    op: DeferredOp,
    targetId: BabelTypes.Identifier,
    state: PluginState,
    stmts: BabelTypes.Statement[]
  ): void {
    if (op.kind === 'event') {
      if (DELEGATED_EVENTS.has(op.eventName)) {
        addRuntimeImport(state, '_delegate');
        stmts.push(t.expressionStatement(
          t.callExpression(t.identifier('_delegate'), [
            targetId, t.stringLiteral(op.eventName), op.expr,
          ])
        ));
      } else {
        stmts.push(t.expressionStatement(
          t.callExpression(
            t.memberExpression(targetId, t.identifier('addEventListener')),
            [t.stringLiteral(op.eventName), op.expr]
          )
        ));
      }
    } else if (op.kind === 'reactive-attr') {
      emitWrite(buildPropWriteCall(targetId, op.name, op.expr, state), op.item, state, stmts);
    } else if (op.kind === 'runtime-attr') {
      stmts.push(t.expressionStatement(
        buildPropWriteCall(targetId, op.name, op.expr, state)
      ));
    } else if (op.kind === 'ref') {
      addRuntimeImport(state, '_ref');
      stmts.push(t.expressionStatement(t.callExpression(t.identifier('_ref'), [targetId, op.expr])));
    }
  }

  /**
   * Emit the operations of an element with a spread, so that the last attribute
   * of a name wins, whichever of them changes. Those after the last spread stay
   * on their own, and the spread gets their names to leave out. All others are
   * set together with the spreads, except for fixed ones before the first spread:
   * those are in the template, and only needed when a spread drops its own.
   */
  function emitSpreads(
    { deferredOps: ops, svg }: ElementPlan,
    targetId: BabelTypes.Identifier,
    state: PluginState,
    stmts: BabelTypes.Statement[],
  ): void {
    const first = ops.findIndex((op) => op.kind === 'spread');
    const last = ops.map((op) => op.kind).lastIndexOf('spread');
    const start = ops.findIndex((op) => op.kind === 'spread' || op.kind === 'reactive-attr' || op.kind === 'runtime-attr');
    const sources: BabelTypes.Expression[] = [];
    const later: string[] = [];
    const before: BabelTypes.ObjectProperty[] = [];
    let attributes: BabelTypes.ObjectExpression | null = null;
    const isMerged = (op: DeferredOp, i: number): boolean =>
      i >= start && i <= last && op.kind !== 'event' && op.kind !== 'ref' && !(op.kind === 'fixed-attr' && i < first);

    ops.forEach((op, i) => {
      if (op.kind === 'event' || op.kind === 'ref') return;
      if (op.kind === 'spread') {
        sources.push(op.expr);
        attributes = null;
      } else if (i > last) {
        later.push(...namesTakenBy(op.name, svg));
      } else if (isMerged(op, i)) {
        if (!attributes) sources.push(attributes = t.objectExpression([]));
        attributes.properties.push(t.objectProperty(t.stringLiteral(op.name), op.expr));
      } else {
        before.push(t.objectProperty(t.stringLiteral(op.name), op.expr));
      }
    });

    const helper = sources.length > 1 ? '_spreads' : '_spread';
    addRuntimeImport(state, helper);
    const args: BabelTypes.Expression[] = [
      targetId,
      t.arrowFunctionExpression([], sources.length > 1 ? t.arrayExpression(sources) : sources[0]!),
    ];
    if (svg || later.length || before.length) args.push(t.booleanLiteral(svg));
    if (later.length || before.length) args.push(t.stringLiteral([...new Set(later)].join(' ')));
    if (before.length) args.push(t.objectExpression(before));

    ops.forEach((op, i) => {
      if (i === start) stmts.push(t.expressionStatement(t.callExpression(t.identifier(helper), args)));
      if (!isMerged(op, i)) emitOp(op, targetId, state, stmts);
    });
  }

  /** The value of an expression that reads a list item, or a getter for it if that is reactive. */
  function itemValue(expr: BabelTypes.Expression, state: PluginState): BabelTypes.Expression {
    addReactivityImport(state, '_itemValue');
    return t.callExpression(t.identifier('_itemValue'), [t.arrowFunctionExpression([], expr)]);
  }

  function emitChildInsert(
    parentId: BabelTypes.Identifier,
    markerId: BabelTypes.Identifier | null,
    child: Plan,
    isLast: boolean,
    state: PluginState,
    stmts: BabelTypes.Statement[]
  ): void {
    if (child.kind === 'node') {
      // Static component / fragment child: `_insertNode` frames the parent
      // during hydration without allocating an auto-disposed `renderEffect`.
      addRuntimeImport(state, '_insertNode');
      const args: BabelTypes.Expression[] = [
        parentId,
        t.arrowFunctionExpression([], child.expr),
      ];
      if (markerId) args.push(markerId);
      // As for `_insert` below.
      if (markerId && isLast) args.push(t.booleanLiteral(true));
      stmts.push(t.expressionStatement(t.callExpression(t.identifier('_insertNode'), args)));
      return;
    }
    if (child.kind !== 'dynamic') return;
    addRuntimeImport(state, '_insert');
    const valueArg: BabelTypes.Expression = child.reactive
      ? t.arrowFunctionExpression([], child.expr)
      : child.item
        ? itemValue(child.expr, state)
        : child.expr;
    const args: BabelTypes.Expression[] = [parentId, valueArg];
    if (markerId) args.push(markerId);
    // The server's HTML can have several nodes for the last slot, which only
    // the template can tell from siblings after it.
    if (markerId && isLast) args.push(t.booleanLiteral(true));
    stmts.push(t.expressionStatement(t.callExpression(t.identifier('_insert'), args)));
  }

  function walkAndEmit(
    plan: ElementPlan,
    elementId: BabelTypes.Identifier,
    state: PluginState,
    stmts: BabelTypes.Statement[],
    mkUid: () => BabelTypes.Identifier
  ): void {
    const emitAttributes = (): void => {
      if (plan.deferredOps.some((op) => op.kind === 'spread')) {
        emitSpreads(plan, elementId, state, stmts);
      } else {
        for (const op of plan.deferredOps) emitOp(op, elementId, state, stmts);
      }
    };
    // The value of a `<select>` is one of its options, so they have to be there.
    const isSelect = plan.tag === 'select';
    if (!isSelect) emitAttributes();
    emitChildren(plan, elementId, state, stmts, mkUid);
    if (!isSelect) return;
    const hasValue = plan.deferredOps.some((op) =>
      op.kind === 'spread' || ('name' in op && (op.name === 'value' || op.name === 'defaultValue')));
    if (hasValue && plan.children.some(needsWalking)) {
      addRuntimeImport(state, '_keepSelected');
      stmts.push(t.expressionStatement(t.callExpression(t.identifier('_keepSelected'), [elementId])));
    }
    emitAttributes();
  }

  function emitChildren(
    plan: ElementPlan,
    elementId: BabelTypes.Identifier,
    state: PluginState,
    stmts: BabelTypes.Statement[],
    mkUid: () => BabelTypes.Identifier
  ): void {
    // Text-bake fast path: element with exactly one dynamic child whose
    // template node is the baked whitespace Text. Walk to firstChild and
    // assign `.data` directly — one DOM op, no allocations. For reactive
    // exprs wrap in renderEffect so `.data` updates on signal change.
    if (
      plan.children.length === 1 &&
      plan.children[0].kind === 'dynamic' &&
      plan.children[0].bakeText
    ) {
      const child = plan.children[0];
      const textId = mkUid();
      stmts.push(t.variableDeclaration('const', [
        t.variableDeclarator(
          textId,
          // An empty string serializes as no child at all. Recreate the
          // template's text slot only when adopting such server HTML.
          t.logicalExpression('??',
            t.memberExpression(elementId, t.identifier('firstChild')),
            t.callExpression(t.memberExpression(elementId, t.identifier('appendChild')), [
              t.callExpression(t.memberExpression(t.identifier('document'), t.identifier('createTextNode')), [
                t.stringLiteral(''),
              ]),
            ]),
          ),
        ),
      ]));
      // `value ?? ''` coerces null/undefined to empty string; anything else
      // stringifies via the DOM's implicit toString on `.data`.
      const assign = t.assignmentExpression(
        '=',
        t.memberExpression(textId, t.identifier('data')),
        t.logicalExpression('??', child.expr, t.stringLiteral('')),
      );
      if (child.reactive || child.item) {
        emitWrite(assign, !child.reactive, state, stmts);
      } else {
        stmts.push(t.expressionStatement(assign));
      }
      return;
    }

    if (insertsText(plan)) {
      addRuntimeImport(state, '_insertText');
      const parts = plan.children.map((child) => {
        if (child.kind === 'text') return t.stringLiteral(child.text);
        const { expr } = child as Exclude<Plan, ElementPlan | { kind: 'text' }>;
        if (child.kind === 'dynamic' && child.item) return itemValue(expr, state);
        return child.kind === 'dynamic' && !child.reactive ? expr : t.arrowFunctionExpression([], expr);
      });
      stmts.push(t.expressionStatement(
        t.callExpression(t.identifier('_insertText'), [elementId, t.arrayExpression(parts)]),
      ));
      return;
    }

    // Capture every child ref before emitting operations that may insert or
    // adopt nodes. This matters during hydration: component slots are real SSR
    // nodes instead of comment markers, so the first `_insert(...)` can shift
    // the sibling chain the next slot would otherwise walk.
    const childRefs = new Map<number, BabelTypes.Identifier>();
    let tplIdx = 0;

    for (let i = 0; i < plan.children.length; i++) {
      const child = plan.children[i];
      const tail = isTailDynamic(plan, i);

      if (tail) {
        // Emitted with no marker — no walk ref, no tplIdx bump (not in HTML).
        continue;
      }

      const myTplIdx = tplIdx++;

      if (!needsWalking(child)) continue;

      const childId = mkUid();
      let navExpr: BabelTypes.Expression = t.memberExpression(
        elementId,
        t.identifier('firstChild'),
      );
      for (let j = 0; j < myTplIdx; j++) {
        navExpr = t.memberExpression(navExpr, t.identifier('nextSibling'));
      }
      stmts.push(t.variableDeclaration('const', [
        t.variableDeclarator(childId, navExpr),
      ]));
      childRefs.set(i, childId);
    }

    for (let i = 0; i < plan.children.length; i++) {
      const child = plan.children[i];
      const tail = isTailDynamic(plan, i);

      if (tail) {
        emitChildInsert(elementId, null, child, true, state, stmts);
        continue;
      }

      const childId = childRefs.get(i);
      if (!childId) continue;
      if (child.kind === 'element') {
        walkAndEmit(child, childId, state, stmts, mkUid);
      } else {
        emitChildInsert(elementId, childId, child, i === plan.children.length - 1, state, stmts);
      }
    }
  }

  function transformNativeElement(
    node: BabelTypes.JSXElement,
    state: PluginState,
    scope?: Scope,
  ): BabelTypes.Expression {
    const plan = buildElementPlan(node, state, scope);
    addRuntimeImport(state, '_template');

    const tmplName = `_tmpl$${state.templateCount++}`;
    const html = emitTemplateHTML(plan);
    state.templateDeclarations.push({
      name: tmplName, html, svg: isSvgElement(node, state.sharedSvgElements), dynamic: dynamicAttributes(plan),
    });

    const stmts: BabelTypes.Statement[] = [];
    let elCounter = 0;
    const mkUid = (): BabelTypes.Identifier => {
      const name = elCounter === 0 ? '_el' : `_el$${elCounter}`;
      elCounter++;
      return t.identifier(name);
    };

    const rootId = mkUid();
    stmts.push(t.variableDeclaration('const', [
      t.variableDeclarator(
        rootId,
        t.callExpression(
          t.memberExpression(t.identifier(tmplName), t.identifier('cloneNode')),
          [t.booleanLiteral(true)]
        )
      ),
    ]));

    walkAndEmit(plan, rootId, state, stmts, mkUid);

    const body = [...mergeItemWrites(stmts, state), t.returnStatement(rootId)];
    return t.callExpression(t.arrowFunctionExpression([], t.blockStatement(body)), []);
  }

  // ---------------------------------------------------------------------------
  // SSR string-emitter target (`generate: 'ssr'`)
  // ---------------------------------------------------------------------------

  type SSRPart = string | BabelTypes.Expression;

  function pushSSRStatic(parts: SSRPart[], text: string): void {
    if (!text) return;
    if (parts.length > 0 && typeof parts[parts.length - 1] === 'string') {
      parts[parts.length - 1] = (parts[parts.length - 1] as string) + text;
    } else {
      parts.push(text);
    }
  }

  function escapeTemplateRaw(s: string): string {
    return s.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${');
  }

  function buildSSRExpr(parts: SSRPart[]): BabelTypes.Expression {
    if (parts.length === 0) return t.stringLiteral('');
    if (parts.length === 1 && typeof parts[0] === 'string') {
      return t.stringLiteral(parts[0]);
    }
    const quasis: BabelTypes.TemplateElement[] = [];
    const expressions: BabelTypes.Expression[] = [];
    let currentStatic = '';
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]!;
      if (typeof part === 'string') {
        currentStatic += part;
      } else {
        quasis.push(
          t.templateElement({ raw: escapeTemplateRaw(currentStatic), cooked: currentStatic }, false),
        );
        currentStatic = '';
        expressions.push(part);
      }
    }
    quasis.push(
      t.templateElement({ raw: escapeTemplateRaw(currentStatic), cooked: currentStatic }, true),
    );
    return t.templateLiteral(quasis, expressions);
  }

  /** Whether the slots in `plan` have a marker in the template of the client. */
  const hasMarker = (plan: ElementPlan): boolean =>
    plan.children.length > 1 && !TEXT_ONLY_ELEMENTS.has(plan.tag.toLowerCase());

  /** Whether `plan` cannot contain a `<mkt-slot>` (see `needsComments` in the server's `serialize.ts`). */
  const hidesSlots = (plan: ElementPlan): boolean =>
    NO_SLOT_PARENTS.has(plan.tag.toLowerCase()) || (plan.svg && plan.tag.toLowerCase() !== 'foreignobject');

  function emitPlanSSR(
    plan: Plan,
    parts: SSRPart[],
    state: PluginState,
    scope?: Scope,
    parent?: ElementPlan,
  ): void {
    if (plan.kind === 'text') {
      pushSSRStatic(
        parts,
        parent?.tag === 'style' || parent?.tag === 'script' ? plan.text : escapeHtml(plan.text),
      );
      return;
    }
    if (plan.kind !== 'element') {
      const isMarked = !!parent && hasMarker(parent);
      const helper = isMarked ? '_ssrSlot' : plan.kind === 'dynamic' && isText(plan.expr, scope) ? '_ssrEscape' : '_ssrInsert';
      addServerImport(state, helper);
      const args = [plan.expr];
      if (parent && helper !== '_ssrEscape' && hidesSlots(parent)) {
        args.push(t.stringLiteral(parent.svg ? 'svg' : parent.tag.toLowerCase()));
      }
      parts.push(t.callExpression(t.identifier(helper), args));
      return;
    }

    const tag = plan.tag.toLowerCase();
    // A spread may have any attribute, and must not write one a second time.
    const hasSpread = plan.deferredOps.some((op) => op.kind === 'spread');
    const sources: BabelTypes.Expression[] = [];
    const addSource = (name: string, value: BabelTypes.Expression): void => {
      sources.push(t.objectExpression([t.objectProperty(t.stringLiteral(name), value)]));
    };
    let open = `<${tag}`;
    // With a spread they are in `deferredOps` as well, in the order of the source.
    for (const [name, value] of hasSpread ? [] : plan.bakedAttrs) {
      open += value === '' ? ` ${name}` : ` ${name}="${escapeAttr(value)}"`;
    }
    pushSSRStatic(parts, open);
    if (plan.children.some((child) => child.kind !== 'text' && child.kind !== 'element') &&
      (hasMarker(plan) || (hidesSlots(plan) && tag !== 'option'))) {
      addServerImport(state, '_ssrSlots');
      parts.push(t.callExpression(t.identifier('_ssrSlots'), []));
    }

    let rawInnerHtmlExpr: BabelTypes.Expression | null = null;
    let textContentExpr: BabelTypes.Expression | null = null;

    for (const op of plan.deferredOps) {
      if (op.kind === 'event' || op.kind === 'ref') continue;
      if (op.kind === 'spread') {
        sources.push(op.expr);
      } else {
        const name = op.name;
        if (name === 'innerHTML') {
          rawInnerHtmlExpr = op.expr;
        } else if (name === 'textContent' || name === 'innerText') {
          textContentExpr = op.expr;
        } else if (hasSpread || ((tag === 'textarea' || tag === 'select') && (name === 'value' || name === 'defaultValue'))) {
          addSource(name, op.expr);
        } else if (name === 'class' || name === 'className') {
          addServerImport(state, '_ssrClass');
          parts.push(t.callExpression(t.identifier('_ssrClass'), [op.expr]));
        } else if (name === 'style') {
          addServerImport(state, '_ssrStyle');
          parts.push(t.callExpression(t.identifier('_ssrStyle'), [op.expr]));
        } else {
          const htmlName = Object.hasOwn(HTML_NAMES, name) ? HTML_NAMES[name]! : name;
          addServerImport(state, '_ssrAttr');
          parts.push(
            t.callExpression(t.identifier('_ssrAttr'), [t.stringLiteral(htmlName), op.expr]),
          );
        }
      }
    }

    const content: SSRPart[] = [];
    if (rawInnerHtmlExpr) {
      content.push(t.logicalExpression('??', rawInnerHtmlExpr, t.stringLiteral('')));
    } else if (textContentExpr) {
      addServerImport(state, '_ssrEscape');
      content.push(t.callExpression(t.identifier('_ssrEscape'), [textContentExpr]));
    } else {
      for (let i = 0; i < plan.children.length; i++) {
        emitPlanSSR(plan.children[i]!, content, state, scope, plan);
      }
    }

    if (tag === 'textarea' && (sources.length || content.some((part) => typeof part !== 'string'))) {
      addServerImport(state, '_ssrTextarea');
      parts.push(t.callExpression(t.identifier('_ssrTextarea'), [buildSSRExpr(content), ...sources]));
    } else if (tag === 'select' && sources.length) {
      addServerImport(state, '_ssrSelect');
      parts.push(t.callExpression(t.identifier('_ssrSelect'), [buildSSRExpr(content), ...sources]));
    } else {
      if (hasSpread) {
        addServerImport(state, '_ssrAttrs');
        parts.push(t.callExpression(t.identifier('_ssrAttrs'), [t.booleanLiteral(plan.svg), ...sources]));
      }
      pushSSRStatic(parts, '>');
      if (VOID_ELEMENTS.has(tag)) return;
      for (const part of content) {
        if (typeof part === 'string') pushSSRStatic(parts, part);
        else parts.push(part);
      }
    }
    pushSSRStatic(parts, `</${tag}>`);
  }

  function transformNativeElementSSR(
    node: BabelTypes.JSXElement,
    state: PluginState,
    scope?: Scope,
  ): BabelTypes.Expression {
    const plan = buildElementPlan(node, state, scope);
    const parts: SSRPart[] = [];
    emitPlanSSR(plan, parts, state, scope);
    addServerImport(state, '_ssr');
    return t.callExpression(t.identifier('_ssr'), [buildSSRExpr(parts)]);
  }

  function transformComponentSSR(
    node: BabelTypes.JSXElement,
    state: PluginState,
    scope?: Scope,
  ): BabelTypes.Expression {
    const opening = node.openingElement;
    const componentExpr = jsxNameToExpression(opening.name);

    addServerImport(state, '_ssrComponent');

    const mergeChunks: BabelTypes.Expression[] = [];
    let propsProperties: BabelTypes.ObjectProperty[] = [];
    let hasSpread = false;

    const flushPropsChunk = (): void => {
      if (propsProperties.length > 0) {
        mergeChunks.push(t.objectExpression(propsProperties as any[]));
        propsProperties = [];
      }
    };

    for (const attr of opening.attributes) {
      if (t.isJSXSpreadAttribute(attr)) {
        hasSpread = true;
        flushPropsChunk();
        mergeChunks.push(attr.argument);
        continue;
      }

      const name = (attr as BabelTypes.JSXAttribute).name;
      if (!t.isJSXIdentifier(name)) continue;
      const propName = name.name;
      const value = getAttrValue((attr as BabelTypes.JSXAttribute).value);

      const isValidIdentifier = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(propName);
      const keyNode: BabelTypes.Identifier | BabelTypes.StringLiteral = isValidIdentifier
        ? t.identifier(propName)
        : t.stringLiteral(propName);

      if (isPotentiallyReactive(value, scope)) {
        propsProperties.push(
          t.objectMethod(
            'get',
            keyNode,
            [],
            t.blockStatement([t.returnStatement(value)]),
          ) as any,
        );
      } else {
        propsProperties.push(t.objectProperty(keyNode, value));
      }
    }

    const children = componentChildren(node.children);

    if (children.length > 0) {
      const childExprs: BabelTypes.Expression[] = [];
      for (const child of children) {
        if (typeof child === 'string') {
          childExprs.push(t.stringLiteral(child));
        } else if (t.isJSXExpressionContainer(child)) {
          childExprs.push(child.expression as BabelTypes.Expression);
        } else if (t.isJSXElement(child)) {
          if (isComponent(child.openingElement.name)) {
            childExprs.push(transformComponentSSR(child, state, scope));
          } else {
            childExprs.push(transformNativeElementSSR(child, state, scope));
          }
        } else if (t.isJSXFragment(child)) {
          childExprs.push(transformFragmentSSR(child, state, scope));
        }
      }

      if (childExprs.length === 1) {
        propsProperties.push(
          t.objectMethod(
            'get',
            t.identifier('children'),
            [],
            t.blockStatement([t.returnStatement(childExprs[0]!)]),
          ) as any,
        );
      } else if (childExprs.length > 1) {
        propsProperties.push(
          t.objectMethod(
            'get',
            t.identifier('children'),
            [],
            t.blockStatement([t.returnStatement(t.arrayExpression(childExprs))]),
          ) as any,
        );
      }
    }

    if (hasSpread) {
      flushPropsChunk();
      addServerImport(state, '_ssrMergeProps');
      return t.callExpression(t.identifier('_ssrComponent'), [
        componentExpr,
        t.callExpression(t.identifier('_ssrMergeProps'), mergeChunks),
      ]);
    }

    const propsObj = t.objectExpression(propsProperties as any[]);
    return t.callExpression(t.identifier('_ssrComponent'), [componentExpr, propsObj]);
  }

  function transformFragmentSSR(
    node: BabelTypes.JSXFragment,
    state: PluginState,
    scope?: Scope,
  ): BabelTypes.Expression {
    const parts: SSRPart[] = [];
    for (const child of node.children) {
      if (t.isJSXText(child)) {
        const text = cleanJSXText(child.value);
        if (text) pushSSRStatic(parts, escapeHtml(text));
      } else if (t.isJSXExpressionContainer(child)) {
        if (!t.isJSXEmptyExpression(child.expression)) {
          const expr = child.expression;
          if (t.isStringLiteral(expr) || t.isNumericLiteral(expr)) {
            pushSSRStatic(parts, escapeHtml(String(expr.value)));
          } else if (isText(expr, scope)) {
            addServerImport(state, '_ssrEscape');
            parts.push(t.callExpression(t.identifier('_ssrEscape'), [expr]));
          } else {
            addServerImport(state, '_ssrInsert');
            parts.push(t.callExpression(t.identifier('_ssrInsert'), [expr]));
          }
        }
      } else if (t.isJSXElement(child)) {
        if (isComponent(child.openingElement.name)) {
          addServerImport(state, '_ssrInsert');
          parts.push(
            t.callExpression(t.identifier('_ssrInsert'), [
              transformComponentSSR(child, state, scope),
            ]),
          );
        } else {
          const plan = buildElementPlan(child, state, scope);
          emitPlanSSR(plan, parts, state, scope);
        }
      } else if (t.isJSXFragment(child)) {
        addServerImport(state, '_ssrInsert');
        parts.push(
          t.callExpression(t.identifier('_ssrInsert'), [
            transformFragmentSSR(child, state, scope),
          ]),
        );
      }
    }
    const helper = componentChildren(node.children).length > 1 ? '_ssrFragment' : '_ssr';
    addServerImport(state, helper);
    return t.callExpression(t.identifier(helper), [buildSSRExpr(parts)]);
  }

  /**
   * Wrap the JSX in a component prop's value in `_detached()`, also inside
   * objects, arrays and call arguments. It runs before the component does, so
   * it must not claim server nodes while hydrating. JSX inside a function runs
   * where the component calls it, and claims nodes as usual.
   */
  function detachJSX<T extends BabelTypes.Node>(node: T, state: PluginState): T {
    if (t.isJSXElement(node) || t.isJSXFragment(node)) {
      addRuntimeImport(state, '_detached');
      return t.callExpression(t.identifier('_detached'), [
        t.arrowFunctionExpression([], node),
      ]) as unknown as T;
    }
    if (t.isFunction(node) || t.isClass(node)) return node;
    const fields = node as unknown as Record<string, unknown>;
    for (const key of t.VISITOR_KEYS[node.type] ?? []) {
      const child = fields[key] as BabelTypes.Node | (BabelTypes.Node | null)[] | null | undefined;
      if (Array.isArray(child)) {
        fields[key] = child.map((item) => (item ? detachJSX(item, state) : item));
      } else if (child) {
        fields[key] = detachJSX(child, state);
      }
    }
    return node;
  }

  /**
   * Text or an expression, which may be a node from a prop, between JSX
   * siblings. `_placed()` puts it in place while hydrating, before the next
   * sibling claims its node.
   */
  function placeExpression(expr: BabelTypes.Expression, state: PluginState): BabelTypes.Expression {
    if (t.isNullLiteral(expr) || t.isBooleanLiteral(expr) || t.isFunction(expr) || t.isJSX(expr)) return expr;
    addRuntimeImport(state, '_placed');
    return t.callExpression(t.identifier('_placed'), [placeItems(expr, state)]);
  }

  /**
   * Like `placeExpression`, for the children of a component or fragment, which
   * nobody builds again. If it may read signals, `_child()` keeps it up to date.
   * A component can use a function as it likes, but a fragment only shows it.
   */
  function liveExpression(
    expr: BabelTypes.Expression, state: PluginState, scope?: Scope, inFragment = false,
  ): BabelTypes.Expression {
    if (inFragment && t.isArrowFunctionExpression(expr) && expr.params.length === 0) {
      addRuntimeImport(state, '_child');
      return t.callExpression(t.identifier('_child'), [expr]);
    }
    if (!isPotentiallyReactive(expr, scope, true) || updatesItself(expr, scope)) return placeExpression(expr, state);
    addRuntimeImport(state, '_child');
    return t.callExpression(t.identifier('_child'), [
      t.arrowFunctionExpression([], placeItems(expr, state)),
    ]);
  }

  /**
   * The items of an array are siblings as well: in `["Total: ", show(...)]` the
   * text has to be placed before `show()` looks for its node. Only arrays that
   * `expr` evaluates to are changed, not those it uses as data.
   */
  function placeItems<T extends BabelTypes.Expression>(expr: T, state: PluginState): T {
    if (
      t.isParenthesizedExpression(expr) ||
      t.isTSAsExpression(expr) ||
      t.isTSTypeAssertion(expr) ||
      t.isTSNonNullExpression(expr) ||
      t.isTSSatisfiesExpression(expr)
    ) {
      expr.expression = placeItems(expr.expression, state);
    } else if (t.isConditionalExpression(expr)) {
      expr.consequent = placeItems(expr.consequent, state);
      expr.alternate = placeItems(expr.alternate, state);
    } else if (t.isLogicalExpression(expr)) {
      if (expr.operator !== '&&') expr.left = placeItems(expr.left, state);
      expr.right = placeItems(expr.right, state);
    } else if (t.isArrayExpression(expr)) {
      const single = expr.elements.length < 2;
      expr.elements = expr.elements.map((item) => {
        if (!item || t.isSpreadElement(item)) return item;
        return single ? placeItems(item, state) : placeExpression(item, state);
      });
    } else if (isCall(expr) && isMember(expr.callee)) {
      const { property } = expr.callee;
      const callback = expr.arguments[0];
      if (t.isIdentifier(property) && MAP_METHODS.has(property.name) && t.isFunction(callback)) {
        if (!t.isBlockStatement(callback.body)) {
          callback.body = placeItems(callback.body, state);
        } else {
          const last = callback.body.body.at(-1);
          if (t.isReturnStatement(last) && last.argument) last.argument = placeItems(last.argument, state);
        }
      }
    }
    return expr;
  }

  const MAP_METHODS = new Set(['map', 'flatMap']);

  function transformComponent(
    node: BabelTypes.JSXElement,
    state: PluginState,
    scope?: Scope,
  ): BabelTypes.Expression {
    const opening = node.openingElement;
    const componentExpr = jsxNameToExpression(opening.name);

    addRuntimeImport(state, '_createComponent');

    // Preserve left-to-right JSX attribute order across spreads:
    // `<Comp a="1" {...rest} b="2" />` compiles to
    // `_mergeProps({ a: "1" }, rest, { b: "2" })`.
    const mergeChunks: BabelTypes.Expression[] = [];
    let propsProperties: BabelTypes.ObjectProperty[] = [];
    let hasSpread = false;

    const flushPropsChunk = (): void => {
      if (propsProperties.length > 0) {
        mergeChunks.push(t.objectExpression(propsProperties as any[]));
        propsProperties = [];
      }
    };

    for (const attr of opening.attributes) {
      if (t.isJSXSpreadAttribute(attr)) {
        hasSpread = true;
        flushPropsChunk();
        mergeChunks.push(detachJSX(attr.argument, state));
        continue;
      }

      const name = (attr as BabelTypes.JSXAttribute).name;
      if (!t.isJSXIdentifier(name)) continue;
      const propName = name.name;
      const rawValue = getAttrValue((attr as BabelTypes.JSXAttribute).value);
      // A getter runs again on every read, so do not build JSX in it for an item's sake.
      const reactive = isPotentiallyReactive(rawValue, scope, !buildsNodes(rawValue));
      const value = detachJSX(rawValue, state);

      const isValidIdentifier = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(propName);
      const keyNode: BabelTypes.Identifier | BabelTypes.StringLiteral = isValidIdentifier
        ? t.identifier(propName)
        : t.stringLiteral(propName);

      if (reactive) {
        // Identifier and string-literal keys (`aria-label`, `data-id`)
        // both get getters: an eager property would snapshot the value at
        // setup and miss later signal updates.
        propsProperties.push(
          t.objectMethod(
            'get',
            keyNode,
            [],
            t.blockStatement([t.returnStatement(value)])
          ) as any
        );
      } else {
        propsProperties.push(t.objectProperty(keyNode, value));
      }
    }

    // Children — transform JSX children inline so component output is
    // self-contained (enter visitor skips nested JSX).
    const children = componentChildren(node.children);

    if (children.length > 0) {
      const childExprs: BabelTypes.Expression[] = [];
      const hasSiblings = children.length > 1;
      for (const child of children) {
        if (typeof child === 'string' || t.isJSXExpressionContainer(child)) {
          const expr = typeof child === 'string'
            ? t.stringLiteral(child)
            : child.expression as BabelTypes.Expression;
          childExprs.push(hasSiblings ? liveExpression(expr, state, scope) : placeItems(expr, state));
        } else if (t.isJSXElement(child)) {
          if (isComponent(child.openingElement.name)) {
            childExprs.push(transformComponent(child, state, scope));
          } else {
            childExprs.push(transformNativeElement(child, state, scope));
          }
        } else if (t.isJSXFragment(child)) {
          childExprs.push(transformFragment(child, state, scope));
        }
      }

      // Children getter — evaluated inside the component's setup scope so
      // context `inject()` can walk past the provider's scope boundary.
      if (childExprs.length === 1) {
        propsProperties.push(
          t.objectMethod(
            'get',
            t.identifier('children'),
            [],
            t.blockStatement([t.returnStatement(childExprs[0])])
          ) as any
        );
      } else if (childExprs.length > 1) {
        propsProperties.push(
          t.objectMethod(
            'get',
            t.identifier('children'),
            [],
            t.blockStatement([t.returnStatement(t.arrayExpression(childExprs))])
          ) as any
        );
      }
    }

    if (hasSpread) {
      flushPropsChunk();
      addRuntimeImport(state, '_mergeProps');
      return t.callExpression(t.identifier('_createComponent'), [
        componentExpr,
        t.callExpression(t.identifier('_mergeProps'), mergeChunks),
      ]);
    }

    const propsObj = t.objectExpression(propsProperties as any[]);
    return t.callExpression(t.identifier('_createComponent'), [
      componentExpr,
      propsObj,
    ]);
  }

  function transformFragment(
    node: BabelTypes.JSXFragment,
    state: PluginState,
    scope?: Scope,
  ): BabelTypes.Expression {
    addRuntimeImport(state, '_createFragment');

    const childExprs: BabelTypes.Expression[] = [];
    for (const child of renderedChildren(node.children)) {
      if (typeof child === 'string') {
        childExprs.push(placeExpression(t.stringLiteral(child), state));
      } else if (t.isJSXExpressionContainer(child)) {
        childExprs.push(liveExpression(child.expression as BabelTypes.Expression, state, scope, true));
      } else if (t.isJSXElement(child)) {
        if (isComponent(child.openingElement.name)) {
          childExprs.push(transformComponent(child, state, scope));
        } else {
          childExprs.push(transformNativeElement(child, state, scope));
        }
      } else if (t.isJSXFragment(child)) {
        childExprs.push(transformFragment(child, state, scope));
      }
    }

    return t.callExpression(t.identifier('_createFragment'), [
      t.arrayExpression(childExprs),
    ]);
  }

  return {
    name: 'mikata-jsx',

    pre() {
      this.runtimeImports = new Set();
      this.reactivityImports = new Set();
      this.serverImports = new Set();
      this.templateCount = 0;
      this.templateDeclarations = [];
      this.sharedSvgElements = new WeakSet();
    },

    visitor: {
      Program: {
        enter(path, state) {
          state.sharedSvgElements = findSharedSvgElements(path);
        },
      },

      JSXElement: {
        enter(path, state) {
          // Only transform the outermost JSX element in each tree; the
          // transform recurses into nested JSX manually, so nested elements
          // must not be hit by this visitor while their parent is still JSX.
          // After replaceWith() the parent becomes a CallExpression and babel
          // continues traversal — any JSX left in attr-value expressions is
          // picked up then.
          if (path.findParent((p) => t.isJSXElement(p.node) || t.isJSXFragment(p.node))) {
            return;
          }
          const node = path.node;
          const result = isSSRTarget(state)
            ? isComponent(node.openingElement.name)
              ? transformComponentSSR(node, state, path.scope)
              : transformNativeElementSSR(node, state, path.scope)
            : isComponent(node.openingElement.name)
              ? transformComponent(node, state, path.scope)
              : transformNativeElement(node, state, path.scope);
          path.replaceWith(result);
        },
      },

      JSXFragment: {
        enter(path, state) {
          if (path.findParent((p) => t.isJSXElement(p.node) || t.isJSXFragment(p.node))) {
            return;
          }
          path.replaceWith(
            isSSRTarget(state)
              ? transformFragmentSSR(path.node, state, path.scope)
              : transformFragment(path.node, state, path.scope),
          );
        },
      },

      CallExpression: {
        enter(path) {
          // `show()` branches that are plain static JSX need no scope of
          // their own, so opt them into `{ static: true }`.
          if (!canAutoStaticShow(path.node, path.scope)) return;
          if (path.node.arguments.length === 2) {
            path.node.arguments.push(t.identifier('undefined'));
          }
          path.node.arguments.push(t.objectExpression([
            t.objectProperty(t.identifier('static'), t.booleanLiteral(true)),
          ]));
        },
      },

      VariableDeclarator: {
        exit(path, state) {
          if (state.opts.labels === false) return;
          // Auto-label signal() and computed() calls with the binding name so
          // dev tools can identify them without the user writing
          // `signal(0, 'count')`. Only fires when the user hasn't provided
          // their own label. The Vite plugin turns labels off in production.
          const init = path.node.init;
          if (!init || !t.isCallExpression(init)) return;
          const callee = init.callee;
          if (!t.isIdentifier(callee)) return;

          let name: string | null = null;
          if (callee.name === 'signal') {
            if (init.arguments.length > 1) return;
            if (!t.isArrayPattern(path.node.id)) return;
            const first = path.node.id.elements[0];
            if (!first || !t.isIdentifier(first)) return;
            name = first.name;
          } else if (callee.name === 'computed') {
            if (init.arguments.length > 1) return;
            if (!t.isIdentifier(path.node.id)) return;
            name = path.node.id.name;
          } else {
            return;
          }

          init.arguments.push(t.stringLiteral(name));
        },
      },
    },

    post(state) {
      const program = state.ast.program;
      const runtimeSource = this.opts.runtimeImportSource ?? RUNTIME_MODULE;
      const reactivitySource = this.opts.reactivityImportSource ?? REACTIVITY_MODULE;
      const serverSource = this.opts.serverImportSource ?? SERVER_MODULE;

      // Template declarations — emit after imports so `_template` is bound.
      if (this.templateDeclarations.length > 0) {
        const decls = this.templateDeclarations.map(({ name, html, svg, dynamic }) =>
          t.variableDeclaration('const', [
            t.variableDeclarator(
              t.identifier(name),
              t.callExpression(t.identifier('_template'), [
                t.stringLiteral(html),
                ...(svg || dynamic.length ? [t.booleanLiteral(svg)] : []),
                ...(dynamic.length ? [t.objectExpression(dynamic.map(([position, names]) =>
                  t.objectProperty(t.numericLiteral(position), t.stringLiteral(names))))] : []),
              ])
            ),
          ])
        );
        program.body.unshift(...decls);
      }

      if (this.serverImports.size > 0) {
        const specifiers = [...this.serverImports].map((name) =>
          t.importSpecifier(t.identifier(name), t.identifier(name))
        );
        program.body.unshift(
          t.importDeclaration(
            specifiers,
            t.stringLiteral(serverSource),
          )
        );
      }

      if (this.runtimeImports.size > 0) {
        const specifiers = [...this.runtimeImports].map((name) =>
          t.importSpecifier(t.identifier(name), t.identifier(name))
        );
        program.body.unshift(
          t.importDeclaration(
            specifiers,
            t.stringLiteral(runtimeSource),
          )
        );
      }

      if (this.reactivityImports.size > 0) {
        const specifiers = [...this.reactivityImports].map((name) =>
          t.importSpecifier(t.identifier(name), t.identifier(name))
        );
        program.body.unshift(
          t.importDeclaration(
            specifiers,
            t.stringLiteral(reactivitySource),
          )
        );
      }
    },
  };
}

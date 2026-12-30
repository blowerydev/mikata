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
import { createTransformHelpers } from './transform-helpers';
import {
  DELEGATED_EVENTS,
  REACTIVITY_MODULE,
  RUNTIME_MODULE,
  SERVER_MODULE,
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
    jsxNameToExpression,
    readsListItem,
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

  function buildElementPlan(
    node: BabelTypes.JSXElement,
    state: PluginState,
    scope?: Scope,
  ): ElementPlan {
    const tag = (node.openingElement.name as BabelTypes.JSXIdentifier).name;
    const plan: ElementPlan = {
      kind: 'element',
      tag,
      bakedAttrs: [],
      deferredOps: [],
      children: [],
    };

    for (const attr of node.openingElement.attributes) {
      if (t.isJSXSpreadAttribute(attr)) {
        plan.deferredOps.push({ kind: 'spread', expr: attr.argument });
        continue;
      }
      const name = (attr as BabelTypes.JSXAttribute).name;
      if (!t.isJSXIdentifier(name)) continue;
      const propName = name.name;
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
      if (isPropertyOnly(tag, propName)) {
        plan.deferredOps.push({ kind: 'runtime-attr', name: propName, expr: value });
        continue;
      }
      // Non-reactive — try to bake into template HTML.
      const htmlName = Object.hasOwn(HTML_NAMES, propName) ? HTML_NAMES[propName]! : propName;
      if (t.isBooleanLiteral(value)) {
        if (value.value) plan.bakedAttrs.push([htmlName, '']);
        continue;
      }
      if (t.isStringLiteral(value)) {
        plan.bakedAttrs.push([htmlName, value.value]);
        continue;
      }
      if (t.isNumericLiteral(value)) {
        plan.bakedAttrs.push([htmlName, String(value.value)]);
        continue;
      }
      plan.deferredOps.push({ kind: 'runtime-attr', name: propName, expr: value });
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
          plan.children.push({
            kind: 'dynamic',
            expr,
            reactive: isPotentiallyReactive(expr, scope),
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
      for (let i = 0; i < plan.children.length; i++) {
        html += emitTemplateHTML(plan.children[i], plan, i);
      }
      html += `</${tag}>`;
    }
    return html;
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
      addReactivityImport(state, 'renderEffect');
      stmts.push(t.expressionStatement(
        t.callExpression(t.identifier('renderEffect'), [
          t.arrowFunctionExpression([], buildPropWriteCall(targetId, op.name, op.expr, state)),
        ])
      ));
    } else if (op.kind === 'runtime-attr') {
      stmts.push(t.expressionStatement(
        buildPropWriteCall(targetId, op.name, op.expr, state)
      ));
    } else if (op.kind === 'ref') {
      stmts.push(t.expressionStatement(t.callExpression(op.expr, [targetId])));
    } else if (op.kind === 'spread') {
      addRuntimeImport(state, '_spread');
      stmts.push(t.expressionStatement(
        t.callExpression(t.identifier('_spread'), [
          targetId, t.arrowFunctionExpression([], op.expr),
        ])
      ));
    }
  }

  function emitChildInsert(
    parentId: BabelTypes.Identifier,
    markerId: BabelTypes.Identifier | null,
    child: Plan,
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
      stmts.push(t.expressionStatement(t.callExpression(t.identifier('_insertNode'), args)));
      return;
    }
    if (child.kind !== 'dynamic') return;
    addRuntimeImport(state, '_insert');
    const valueArg: BabelTypes.Expression = child.reactive
      ? t.arrowFunctionExpression([], child.expr)
      : child.expr;
    const args: BabelTypes.Expression[] = [parentId, valueArg];
    if (markerId) args.push(markerId);
    stmts.push(t.expressionStatement(t.callExpression(t.identifier('_insert'), args)));
  }

  function walkAndEmit(
    plan: ElementPlan,
    elementId: BabelTypes.Identifier,
    state: PluginState,
    stmts: BabelTypes.Statement[],
    mkUid: () => BabelTypes.Identifier
  ): void {
    for (const op of plan.deferredOps) {
      emitOp(op, elementId, state, stmts);
    }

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
      if (child.reactive) {
        addReactivityImport(state, 'renderEffect');
        // Arrow MUST have a block body: expression-bodied arrows return the
        // assignment's value, which `renderEffect` then stores as `_cleanup`
        // and invokes on re-run / dispose — crashing on "string is not a
        // function". Block body makes the return `void`.
        stmts.push(t.expressionStatement(t.callExpression(t.identifier('renderEffect'), [
          t.arrowFunctionExpression(
            [],
            t.blockStatement([t.expressionStatement(assign)]),
          ),
        ])));
      } else {
        stmts.push(t.expressionStatement(assign));
      }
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
        emitChildInsert(elementId, null, child, state, stmts);
        continue;
      }

      const childId = childRefs.get(i);
      if (!childId) continue;
      if (child.kind === 'element') {
        walkAndEmit(child, childId, state, stmts, mkUid);
      } else {
        emitChildInsert(elementId, childId, child, state, stmts);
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
    state.templateDeclarations.push({ name: tmplName, html });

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

    stmts.push(t.returnStatement(rootId));
    return t.callExpression(t.arrowFunctionExpression([], t.blockStatement(stmts)), []);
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

  function emitPlanSSR(
    plan: Plan,
    parts: SSRPart[],
    state: PluginState,
    scope?: Scope,
    parentTag?: string,
  ): void {
    if (plan.kind === 'text') {
      pushSSRStatic(
        parts,
        parentTag === 'style' || parentTag === 'script' ? plan.text : escapeHtml(plan.text),
      );
      return;
    }
    if (plan.kind === 'dynamic') {
      if (isText(plan.expr, scope)) {
        addServerImport(state, '_ssrEscape');
        parts.push(t.callExpression(t.identifier('_ssrEscape'), [plan.expr]));
      } else {
        addServerImport(state, '_ssrInsert');
        parts.push(t.callExpression(t.identifier('_ssrInsert'), [plan.expr]));
      }
      return;
    }
    if (plan.kind === 'node') {
      addServerImport(state, '_ssrInsert');
      parts.push(t.callExpression(t.identifier('_ssrInsert'), [plan.expr]));
      return;
    }

    const tag = plan.tag.toLowerCase();
    let open = `<${tag}`;
    for (const [name, value] of plan.bakedAttrs) {
      open += value === '' ? ` ${name}` : ` ${name}="${escapeAttr(value)}"`;
    }
    pushSSRStatic(parts, open);

    let rawInnerHtmlExpr: BabelTypes.Expression | null = null;
    let textContentExpr: BabelTypes.Expression | null = null;

    for (const op of plan.deferredOps) {
      if (op.kind === 'event' || op.kind === 'ref') continue;
      if (op.kind === 'spread') {
        addServerImport(state, '_ssrSpread');
        parts.push(t.callExpression(t.identifier('_ssrSpread'), [op.expr]));
      } else {
        const name = op.name;
        if (name === 'innerHTML') {
          rawInnerHtmlExpr = op.expr;
        } else if (name === 'textContent' || name === 'innerText') {
          textContentExpr = op.expr;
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

    pushSSRStatic(parts, '>');
    if (VOID_ELEMENTS.has(tag)) return;

    if (rawInnerHtmlExpr) {
      parts.push(t.logicalExpression('??', rawInnerHtmlExpr, t.stringLiteral('')));
    } else if (textContentExpr) {
      addServerImport(state, '_ssrEscape');
      parts.push(t.callExpression(t.identifier('_ssrEscape'), [textContentExpr]));
    } else {
      for (let i = 0; i < plan.children.length; i++) {
        emitPlanSSR(plan.children[i]!, parts, state, scope, tag);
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

    const rawChildren = node.children.filter(
      (child) => !t.isJSXText(child) || child.value.trim() !== '',
    );

    if (rawChildren.length > 0) {
      const childExprs: BabelTypes.Expression[] = [];
      for (const child of rawChildren) {
        if (t.isJSXText(child)) {
          const text = child.value.replace(/\s+/g, ' ').trim();
          if (text) childExprs.push(t.stringLiteral(text));
        } else if (t.isJSXExpressionContainer(child)) {
          if (!t.isJSXEmptyExpression(child.expression)) {
            childExprs.push(child.expression);
          }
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
    addServerImport(state, '_ssr');
    return t.callExpression(t.identifier('_ssr'), [buildSSRExpr(parts)]);
  }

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
    const rawChildren = node.children.filter(
      (child) => !t.isJSXText(child) || child.value.trim() !== ''
    );

    if (rawChildren.length > 0) {
      const childExprs: BabelTypes.Expression[] = [];
      for (const child of rawChildren) {
        if (t.isJSXText(child)) {
          const text = child.value.replace(/\s+/g, ' ').trim();
          if (text) childExprs.push(t.stringLiteral(text));
        } else if (t.isJSXExpressionContainer(child)) {
          if (!t.isJSXEmptyExpression(child.expression)) {
            childExprs.push(child.expression);
          }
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

    const children = node.children.filter(
      (child) => !t.isJSXText(child) || child.value.trim() !== ''
    );

    const childExprs: BabelTypes.Expression[] = [];
    for (const child of children) {
      if (t.isJSXText(child)) {
        const text = child.value.replace(/\s+/g, ' ').trim();
        if (text) {
          childExprs.push(t.callExpression(
            t.memberExpression(t.identifier('document'), t.identifier('createTextNode')),
            [t.stringLiteral(text)]
          ));
        }
      } else if (t.isJSXExpressionContainer(child)) {
        if (!t.isJSXEmptyExpression(child.expression)) {
          childExprs.push(child.expression);
        }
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
    },

    visitor: {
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
        const decls = this.templateDeclarations.map(({ name, html }) =>
          t.variableDeclaration('const', [
            t.variableDeclarator(
              t.identifier(name),
              t.callExpression(t.identifier('_template'), [t.stringLiteral(html)])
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

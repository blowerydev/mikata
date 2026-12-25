import { RuleTester } from 'eslint';
import { describe } from 'vitest';
import { rulesOfSetup } from '../src/rules/rules-of-setup';

const ruleTester = new RuleTester({
  languageOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
  },
});

describe('rules-of-setup', () => {
  ruleTester.run('rules-of-setup', rulesOfSetup, {
    valid: [
      // Inside a PascalCase component
      { code: `function Counter() { onCleanup(() => {}); return null; }` },
      // Arrow component
      { code: `const Counter = () => { provide(Ctx, v); return null; };` },
      // Custom hook
      { code: `function useTheme() { return inject(Ctx); }` },
      // createScope wrapper
      { code: `createScope(() => { onCleanup(() => {}); });` },
      // render wrapper
      { code: `render(() => { provide(Ctx, v); return null; }, el);` },
      // Helper called inside a component - we allow unnamed/camelCase helpers
      // only when they bubble up to a component, so this nested form is valid.
      { code: `function App() { function setup() { onCleanup(() => {}); } setup(); }` },
      // Not a scope-required name - should be ignored entirely
      { code: `effect(() => { console.log('fine'); });` },
      // Anonymous default-export arrow component (route file shape) -
      // must not be reported as `insideHelper`.
      { code: `export default () => { onCleanup(() => {}); };` },
      // Effects run their callback in a scope of their own.
      { code: `function App() { effect(() => { onCleanup(() => {}); }); }` },
      { code: `function App() { renderEffect(() => { useEventListener(window, 'x', f); }); }` },
      { code: `function App() { effect(() => { inject(Ctx); }); }` },
      // Anonymous default-export function expression
      { code: `export default function () { provide(Ctx, v); };` },
    ],
    invalid: [
      // provide() in an effect doesn't reach the component's children
      {
        code: `function App() { effect(() => { provide(Ctx, v); }); }`,
        errors: [{ messageId: 'provideInEffect' }],
      },
      // After an await, an effect's scope is gone too
      {
        code: `function App() { effect(async () => { await x; onCleanup(() => {}); }); }`,
        errors: [{ messageId: 'asyncComponent' }],
      },
      // Inside setTimeout
      {
        code: `function App() { setTimeout(() => { provide(Ctx, v); }, 0); }`,
        errors: [{ messageId: 'insideDeferred' }],
      },
      // Inside Promise.then
      {
        code: `function App() { fetch('/').then(() => { onMount(() => {}); }); }`,
        errors: [{ messageId: 'insideDeferred' }],
      },
      // Inside async function
      {
        code: `async function App() { await x; onCleanup(() => {}); }`,
        errors: [{ messageId: 'asyncComponent' }],
      },
      // At module top level
      {
        code: `onCleanup(() => {});`,
        errors: [{ messageId: 'atTopLevel' }],
      },
      // Inside a plain camelCase helper that is itself at top level
      {
        code: `function setup() { onCleanup(() => {}); } setup();`,
        errors: [{ messageId: 'insideHelper' }],
      },
      // Additional scoped APIs exported by Mikata packages.
      {
        code: `useLoaderData();`,
        errors: [{ messageId: 'atTopLevel' }],
      },
      {
        code: `useEventListener(window, 'resize', handler);`,
        errors: [{ messageId: 'atTopLevel' }],
      },
      {
        code: `provideActionData(data);`,
        errors: [{ messageId: 'atTopLevel' }],
      },
    ],
  });
});

import { RuleTester } from 'eslint';
import { describe } from 'vitest';
import { noAsyncComponent } from '../src/rules/no-async-component';

const ruleTester = new RuleTester({
  languageOptions: { ecmaVersion: 2022, sourceType: 'module' },
});

describe('no-async-component', () => {
  ruleTester.run('no-async-component', noAsyncComponent, {
    valid: [
      { code: `function App() { return null; }` },
      { code: `async function fetchData() { return await fetch('/'); }` },
      { code: `const App = () => null;` },
      // Kit API route handlers
      { code: `export async function GET() { return Response.json({}); }` },
      { code: `export const POST = async () => new Response();` },
    ],
    invalid: [
      {
        code: `async function App() { return null; }`,
        errors: [{ messageId: 'async' }],
      },
      {
        code: `const App = async () => null;`,
        errors: [{ messageId: 'async' }],
      },
      {
        code: `export default async () => null;`,
        errors: [{ messageId: 'async' }],
      },
      {
        code: `export default async function () { return null; }`,
        errors: [{ messageId: 'async' }],
      },
    ],
  });
});

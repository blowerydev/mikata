import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';

export const nav = { title: 'Cookies, sessions, CSRF', section: 'App Framework', order: 8 };

const sessionExample = await highlight(
  `// src/session.ts
import { createSessionCookie } from '@mikata/kit/session';

export const sessionCookie = createSessionCookie<{
  userId: string;
}>({
  name: 'acme_session',
  secret: process.env.SESSION_SECRET!,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: true,
    path: '/',
  },
});`,
  'ts',
);

const loginExample = await highlight(
  `// src/routes/login.tsx
import { redirect, type ActionContext } from '@mikata/kit/action';
import { sessionCookie } from '../session';

export async function action({ request, cookies }: ActionContext) {
  const data = await request.formData();
  const user = await verifyLogin(data);

  if (!user) {
    return { ok: false, message: 'Invalid email or password.' };
  }

  sessionCookie.commit({ userId: user.id }, cookies);
  return redirect('/dashboard');
}`,
  'tsx',
);

const logoutExample = await highlight(
  `import { redirect, type ActionContext } from '@mikata/kit/action';
import { sessionCookie } from '../session';

export async function action({ cookies }: ActionContext) {
  sessionCookie.destroy(cookies);
  return redirect('/login');
}`,
  'tsx',
);

const csrfField = await highlight(
  `import { CSRF_FORM_FIELD, useCsrfToken } from '@mikata/kit/csrf';

export function SubscribeForm() {
  const token = useCsrfToken();
  return (
    <form method="post" action="/newsletter">
      <input type="hidden" name={CSRF_FORM_FIELD} value={token} />
      <input name="email" type="email" />
      <button type="submit">Subscribe</button>
    </form>
  );
}`,
  'tsx',
);

const csrfApi = await highlight(
  `// src/routes/api/preferences.ts
import type { ApiContext } from '@mikata/kit/api';
import { verifyCsrfFromRequest } from '@mikata/kit/csrf-server';

export async function POST({ request, cookies }: ApiContext) {
  if (!(await verifyCsrfFromRequest(request, cookies))) {
    return Response.json({ error: 'Invalid CSRF token' }, { status: 403 });
  }
  return Response.json({ ok: true });
}`,
  'ts',
);

export default function Sessions() {
  useMeta({
    title: 'Cookies, sessions, and CSRF - Mikata Kit',
    description: 'Use Mikata Kit cookie helpers, signed sessions, and CSRF protection.',
  });

  return (
    <article>
      <h1>Cookies, sessions, CSRF</h1>
      <p>
        Kit exposes request-aware cookie helpers to loaders, actions, and API
        handlers. The session helper builds on those cookies with signed values
        for common login flows.
      </p>

      <h2>Cookies</h2>
      <p>
        The <code>cookies</code> handle supports <code>get</code>,{' '}
        <code>set</code>, <code>delete</code>, and outgoing queued writes.
        Reads come from the request snapshot. Writes are appended to the server
        response as <code>Set-Cookie</code> headers.
      </p>

      <h2>Signed sessions</h2>
      <p>
        <code>createSessionCookie()</code> signs JSON payloads with HMAC. Keep
        session payloads small, store only data you are comfortable sending to
        the browser, and prefer IDs over full user records.
      </p>
      <CodeBlock html={sessionExample} />

      <h2>Login action</h2>
      <p>
        Commit a session in an action, queue the cookie, then redirect. The
        helper also accepts an array of secrets so you can rotate signing keys
        while still reading older cookies.
      </p>
      <CodeBlock html={loginExample} />

      <h2>Logout action</h2>
      <p>
        Delete the cookie with the same path and domain options used when it was
        created, then redirect to a public page.
      </p>
      <CodeBlock html={logoutExample} />

      <h2>Server-only boundaries</h2>
      <p>
        The session helper uses <code>node:crypto</code>. Read and write
        sessions in <code>.loader.ts</code> files, actions, API routes, or the
        server entry. Browser builds replace the helper with a stub that does
        nothing, but the rest of a route module, including the code of its{' '}
        <code>action</code>, is part of the browser bundle, so never write a
        secret in it. Edge hosts
        must provide <code>node:crypto</code>. HttpOnly
        cookies are intentionally invisible to browser-side loaders and client
        components.
      </p>

      <h2>CSRF</h2>
      <p>
        Page actions use a double-submit CSRF token. Kit issues a{' '}
        <code>mikata_csrf</code> cookie, <code>&lt;Form&gt;</code> adds a hidden{' '}
        <code>_csrf</code> field, and enhanced submissions send{' '}
        <code>X-Mikata-CSRF</code>. API routes are not covered by this automatic
        action protection.
      </p>
      <p>
        The cookie is signed. In production, set{' '}
        <code>MIKATA_CSRF_SECRET</code> or pass <code>csrf.secret</code> to{' '}
        <code>renderRoute()</code>. Every instance needs the same value.
      </p>
      <p>
        If you write a plain <code>&lt;form&gt;</code> for a page action, add
        the token yourself with <code>useCsrfToken()</code>.
      </p>
      <CodeBlock html={csrfField} />
      <p>
        <code>csrf={'{false}'}</code> on <code>&lt;Form&gt;</code> only leaves
        the token out. Page actions still require it and answer{' '}
        <code>403</code>, so use the option for forms that post to an API route
        or another site.
      </p>
      <p>
        API routes that rely on cookies for authentication should check the
        token too. Send it as a form field or in the{' '}
        <code>X-Mikata-CSRF</code> header.
      </p>
      <CodeBlock html={csrfApi} />

      <h2>Where next</h2>
      <ul>
        <li>
          <Link to="/app/actions">Actions &amp; forms</Link> covers form
          submissions and redirects.
        </li>
        <li>
          <Link to="/app/api-routes">API routes</Link> shows server endpoints
          that can also read and write cookies.
        </li>
      </ul>
    </article>
  );
}

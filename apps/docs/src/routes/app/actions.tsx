import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';

export const nav = { title: 'Actions & forms', section: 'App Framework', order: 5 };

const actionExample = await highlight(
  `// src/routes/contact.tsx
import { redirect, useActionData, type ActionContext } from '@mikata/kit/action';
import { Form, useSubmission } from '@mikata/kit/form';

export async function action({ request }: ActionContext) {
  const data = await request.formData();
  const email = String(data.get('email') ?? '');

  if (!email.includes('@')) {
    return { ok: false, fieldErrors: { email: 'Enter an email address.' } };
  }

  await messages.create({ email, body: String(data.get('body') ?? '') });
  return redirect('/contact?sent=1');
}

function SubmitButton() {
  const submission = useSubmission();
  return (
    <button type="submit" disabled={submission.isSubmitting()}>
      {submission.isSubmitting() ? 'Sending...' : 'Send'}
    </button>
  );
}

export default function Contact() {
  const result = useActionData<typeof action>();

  return (
    <Form method="post">
      <input name="email" aria-invalid={!!result()?.fieldErrors?.email} />
      <textarea name="body" />
      <SubmitButton />
    </Form>
  );
}`,
  'tsx',
);

const methodExample = await highlight(
  `<Form method="delete" action="/projects/123">
  <button type="submit">Delete project</button>
</Form>`,
  'tsx',
);

export default function Actions() {
  useMeta({
    title: 'Actions and forms - Mikata Kit',
    description: 'Handle mutations in Mikata Kit with route actions and Form.',
  });

  return (
    <article>
      <h1>Actions &amp; forms</h1>
      <p>
        Actions handle mutating route requests. A page route can export{' '}
        <code>action()</code>, and Kit calls the leaf route action for non-GET
        submissions before reloading matched loader data.
      </p>

      <h2>Route action</h2>
      <p>
        <code>ActionContext</code> gives the action the <code>Request</code>,
        route params, URL, and cookies. Return plain data for validation results
        or return a <code>Response</code> for lower-level control.
      </p>
      <CodeBlock html={actionExample} />
      <p>
        An action only runs on the server, but its code and imports are part
        of the page module and are included in the browser bundle. Don’t write
        secrets in it. Put database code that can’t be bundled for a browser in
        an <Link to="/app/api-routes">API route</Link>, which is never sent to
        the browser.
      </p>

      <h2>Progressive forms &amp; submission status</h2>
      <p>
        <code>&lt;Form&gt;</code> renders a real HTML form. With JavaScript
        loaded, it intercepts the submit, sends a fetch request, updates action
        and loader stores, and follows redirects through the router. Call{' '}
        <code>useSubmission()</code> (or its alias <code>useFormStatus()</code>)
        inside the form to read reactive <code>isSubmitting()</code>,{' '}
        <code>method()</code>, <code>action()</code>, and{' '}
        <code>formData()</code> signals while a submission is in flight. Without
        JavaScript, the browser submits the form normally.
      </p>
      <CodeBlock html={methodExample} />

      <h2>Validation data</h2>
      <p>
        <code>useActionData&lt;typeof action&gt;()</code> returns a read signal
        for the latest result from the current route action. It is cleared on
        navigation so stale validation messages do not follow the user to a
        different page.
      </p>

      <h2>Redirects and cookies</h2>
      <p>
        Use <code>redirect('/path')</code> after successful mutations. Cookie
        writes queued through the action context are appended to the response,
        including redirect responses.
      </p>
      <p>
        The URL becomes the <code>Location</code> header, so it is a real URL:
        when the app is mounted under a router <code>base</code>, include it
        (<code>redirect('/docs/thanks')</code>). Enhanced submits follow
        in-app targets through the router and use a full navigation for
        anything else, such as another origin during an OAuth flow.
      </p>

      <h2>Errors</h2>
      <p>
        A thrown action is recorded for the route and the response status
        becomes <code>500</code>. In production the browser only receives a
        generic <code>Internal Server Error</code> message and the real error
        is logged on the server. To show a message to the user, set{' '}
        <code>expose: true</code> on the error, or return field errors as
        action data like the example above. Enhanced submits that fail without
        a per-route result (a CSRF <code>403</code>, an oversized body, a
        crashed render) surface as an action error too.
      </p>

      <h2>CSRF</h2>
      <p>
        Kit uses a double-submit CSRF token for page actions. The{' '}
        <code>Form</code> component injects the hidden token and sends the
        matching header for enhanced requests. API routes are separate and
        should apply their own protection when they accept browser credentials.
      </p>
      <p>
        The token cookie is signed. Set <code>MIKATA_CSRF_SECRET</code> (or
        pass <code>csrf: {'{'} secret {'}'}</code> to <code>renderRoute</code>) in
        production so every server instance, and the next deploy, accepts
        tokens issued by the others. Without it Kit falls back to a
        per-process key and warns once in production.
      </p>

      <h2>Where next</h2>
      <ul>
        <li>
          <Link to="/app/loaders">Loaders</Link> covers the data refresh that
          follows successful submissions.
        </li>
        <li>
          <Link to="/app/sessions">Cookies, sessions, CSRF</Link> shows login
          and logout patterns.
        </li>
      </ul>
    </article>
  );
}

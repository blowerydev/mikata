import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';

export const nav = { title: 'Forms', section: 'State & Data', order: 5 };

const basic = await highlight(
  `import { createForm } from '@mikata/form';
import { Button, Checkbox, TextInput } from '@mikata/ui';

function SignupForm() {
  const form = createForm({
    initialValues: { email: '', terms: false },
    validate: {
      email: (value) => (/^\\S+@\\S+$/.test(String(value)) ? null : 'Enter a valid email'),
      terms: (value) => (value ? null : 'Accept the terms to continue'),
    },
  });

  return (
    <form onSubmit={form.onSubmit((values) => signUp(values))}>
      <TextInput type="email" label="Email" {...form.getInputProps('email')} />
      <Checkbox label="I accept the terms" {...form.getInputProps('terms', { type: 'checkbox' })} />
      <Button type="submit">Sign up</Button>
    </form>
  );
}`,
  'tsx',
);

const native = await highlight(
  `import { show } from 'mikata';
import { createForm } from '@mikata/form';

const form = createForm({ initialValues: { name: '' } });
const { error, ...nameProps } = form.getInputProps('name');

<label>
  Name
  <input {...nameProps} />
  {show(() => error?.(), (message) => <span role="alert">{message}</span>)}
</label>`,
  'tsx',
);

const asyncValidation = await highlight(
  `import { createForm } from '@mikata/form';

const form = createForm({
  initialValues: { username: '' },
  validateInputOnChange: true,
  asyncDebounceMs: 300,
  validate: {
    username: async (value) =>
      (await isUsernameTaken(String(value))) ? 'That name is taken' : null,
  },
});

const submit = form.onSubmit(async (values) => {
  const result = await createAccount(values);
  // The server has the final say.
  if (result.error) form.setFieldError('username', result.error);
});

// Check form.isSubmitting() to disable the submit button while pending.`,
  'ts',
);

const schema = await highlight(
  `import { z } from 'zod';
import { createForm } from '@mikata/form';
import { zodResolver } from '@mikata/form/resolvers/zod';

const accountSchema = z.object({
  email: z.string().email(),
  address: z.object({ city: z.string().min(1) }),
});

const form = createForm({
  initialValues: { email: '', address: { city: '' } },
  validate: zodResolver(accountSchema, {
    messages: (issue) => (issue.path.join('.') === 'address.city' ? 'City is required' : null),
  }),
});`,
  'ts',
);

const arrays = await highlight(
  `import { each } from 'mikata';
import { createForm } from '@mikata/form';
import { Button, TextInput } from '@mikata/ui';

function TeamForm() {
  const form = createForm({ initialValues: { members: [{ name: '' }] } });
  const members = form.fieldArray<{ name: string }>('members');

  return (
    <form onSubmit={form.onSubmit(saveTeam)}>
      {each(
        () => members.entries(),
        (entry, index) => (
          <div>
            <TextInput label="Name" {...form.scope(entry.path).getInputProps('name')} />
            <Button onClick={() => members.remove(index())}>Remove</Button>
          </div>
        ),
        undefined,
        { key: (entry) => entry.key },
      )}
      <Button onClick={() => members.append({ name: '' })}>Add member</Button>
    </form>
  );
}`,
  'tsx',
);

export default function Forms() {
  useMeta({
    title: 'Forms - Mikata',
    description: 'Form state, validation, schema resolvers and dynamic lists with @mikata/form.',
  });

  return (
    <article>
      <h1>Forms</h1>
      <p>
        <code>@mikata/form</code> keeps the values, errors, touched and dirty
        state of a form. For one or two inputs,{' '}
        <Link to="/core/model-binding">model binding</Link> is enough. To post to
        a Kit route that also works without JavaScript, use{' '}
        <Link to="/app/actions">actions</Link>.
      </p>

      <h2>Create a form</h2>
      <CodeBlock html={basic} />
      <p>
        <code>getInputProps(path)</code> connects a field by its dotted path,
        such as <code>address.city</code>. Pass{' '}
        <code>{"{ type: 'checkbox' }"}</code> for checkboxes and switches.{' '}
        <code>onSubmit()</code> prevents the browser's submit, validates, and then
        calls your handler or an optional second handler that receives the
        errors. The first invalid field is focused.
      </p>

      <h2>Plain inputs</h2>
      <p>
        Mikata UI inputs show the error themselves. On a native element, take{' '}
        <code>error</code> out of the props and render it.
      </p>
      <CodeBlock html={native} />

      <h2>When validation runs</h2>
      <table>
        <thead><tr><th>Option</th><th>Default</th><th>Effect</th></tr></thead>
        <tbody>
          <tr><td><code>validateInputOnChange</code></td><td><code>false</code></td><td>Validates a field as it changes</td></tr>
          <tr><td><code>validateInputOnBlur</code></td><td><code>false</code></td><td>Validates a field when it loses focus</td></tr>
          <tr><td><code>clearInputErrorOnChange</code></td><td><code>true</code></td><td>Clears a field's error as soon as it changes</td></tr>
          <tr><td><code>asyncDebounceMs</code></td><td><code>0</code></td><td>Delays validation on change</td></tr>
        </tbody>
      </table>
      <p>
        <code>validate</code> is an object of field validators, or one function
        that receives all values and returns errors keyed by path. A field
        validator gets the value (typed <code>unknown</code>), all values, and
        the path. Call <code>validate()</code> or <code>validateField(path)</code>{' '}
        to run them yourself.
      </p>

      <h2>Async validation &amp; submission</h2>
      <p>
        A field validator can return a promise. It runs on change or blur when
        those options are on, and pending debounce timers are cleaned up
        automatically when the component scope disposes. Call{' '}
        <code>validateAsync()</code> to await all sync and async field validators.{' '}
        <code>onSubmit()</code> awaits async validators and async{' '}
        <code>onValid</code> handlers while exposing{' '}
        <code>form.isSubmitting()</code>.
      </p>
      <CodeBlock html={asyncValidation} />

      <h2>Schema libraries</h2>
      <p>
        Each resolver has its own import path, so only the one you use is
        bundled. All accept a <code>messages</code> option for custom or
        translated errors.
      </p>
      <CodeBlock html={schema} />
      <table>
        <thead><tr><th>Import from</th><th>Function</th><th>Note</th></tr></thead>
        <tbody>
          <tr><td><code>@mikata/form/resolvers/zod</code></td><td><code>zodResolver</code></td><td>Zod 3 and 4</td></tr>
          <tr><td><code>@mikata/form/resolvers/valibot</code></td><td><code>valibotResolver</code></td><td>Requires <code>{'{ safeParse }'}</code> from Valibot as an option</td></tr>
          <tr><td><code>@mikata/form/resolvers/yup</code></td><td><code>yupResolver</code></td><td>Synchronous schemas only</td></tr>
          <tr><td><code>@mikata/form/resolvers/joi</code></td><td><code>joiResolver</code></td><td></td></tr>
          <tr><td><code>@mikata/form/resolvers/superstruct</code></td><td><code>superstructResolver</code></td><td></td></tr>
        </tbody>
      </table>

      <h2>Lists and nested fields</h2>
      <p>
        <code>fieldArray(path)</code> is memoized per path and gives every item a
        stable key (updated atomically inside a batch), so inputs keep their
        focus when items are added, removed or moved. <code>scope(path)</code>{' '}
        returns the same field methods and a reactive <code>errors</code> getter
        relative to that path.
      </p>
      <CodeBlock html={arrays} />
      <p>
        The list also has <code>prepend</code>, <code>insert</code>,{' '}
        <code>move</code>, <code>swap</code>, <code>replace</code> and{' '}
        <code>clear</code>. <code>createFieldArray(form, path)</code> is the same
        thing as a function.
      </p>

      <h2>Read and change state</h2>
      <ul>
        <li><code>values</code>, <code>getValue(path)</code>, <code>setFieldValue(path, value)</code> and <code>setValues()</code> read and write values with typed dot-path inference (<code>FieldPath</code> / <code>FieldPathValue</code>) and per-field reactivity.</li>
        <li><code>isDirty(path?)</code>, <code>isTouched(path?)</code>, <code>isValid()</code> and <code>isSubmitting()</code> report reactive status.</li>
        <li><code>watch(path, callback)</code> calls back when a field changes and returns a function that stops it.</li>
        <li><code>reset()</code> returns to the initial values; <code>initialize(values)</code> sets new ones, for example after loading a record.</li>
        <li><code>setErrors()</code> and <code>setFieldError()</code> show errors from the server.</li>
        <li><code>transformValues</code> applies to <code>getTransformedValues()</code> only. <code>onSubmit</code> receives the untransformed values.</li>
      </ul>

      <h2>Where next</h2>
      <ul>
        <li><Link to="/ui/inputs">Inputs</Link> shows the fields that accept these props.</li>
        <li><Link to="/app/actions">Actions &amp; forms</Link> covers server-side submission.</li>
        <li><Link to="/packages/form">@mikata/form</Link> lists every export.</li>
      </ul>
    </article>
  );
}

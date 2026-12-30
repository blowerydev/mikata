import { FormExample } from '../../components/Examples';
import { useMeta } from '@mikata/kit/head';
import { Link } from '@mikata/router';
import { CodeBlock, highlight } from '../../components/CodeBlock';
import { ComponentCardGrid } from '../../components/ComponentCardGrid';
import { componentPath } from '../../ui-catalog';

export const nav = { title: 'Inputs', section: 'UI', order: 4 };

const modelExample = await highlight(
  `import { signal, model } from 'mikata';
import { TextInput, Checkbox, Select } from '@mikata/ui';

const [name, setName] = signal('');
const [agree, setAgree] = signal(false);
const [role, setRole] = signal('reader');

<>
  <TextInput label="Name" {...model(name, setName)} />
  <Checkbox label="I agree" {...model(agree, setAgree, 'checkbox')} />
  <Select
    label="Role"
    data={[
      { value: 'reader', label: 'Reader' },
      { value: 'editor', label: 'Editor' },
    ]}
    value={role()}
    onChange={(event) => setRole(event.currentTarget.value)}
  />
</>`,
  'tsx',
);

const validationExample = await highlight(
  `<>
  <TextInput
    label="Email"
    type="email"
    required
    error={() => emailError()}
    aria-invalid={!!emailError()}
  />

  <NumberInput
    label="Seats"
    min={1}
    max={50}
    onValueChange={setSeats}
  />
</>`,
  'tsx',
);

export default function Inputs() {
  useMeta({
    title: 'Inputs - @mikata/ui',
    description: 'Use @mikata/ui text, selection, boolean, range, rating, file, and date inputs.',
  });

  return (
    <article>
      <h1>Inputs</h1>
      <p>
        Input components follow native form semantics while adding labels,
        descriptions, errors, sizing, and themed styling. Click any preview card
        below to open that component's interactive playground and generated
        props reference.
      </p>

      <h2>Component gallery</h2>

      <h3>Text and numbers</h3>
      <p>Single-line, multi-line, masked password, numeric, PIN, and bare input primitives.</p>
      <ComponentCardGrid
        items={['TextInput', 'Textarea', 'PasswordInput', 'NumberInput', 'PinInput', 'Input', 'Fieldset']}
      />

      <h3>Choices</h3>
      <p>Boolean toggles, single/multi selection, suggestions, free-form tags, chips, and star ratings.</p>
      <ComponentCardGrid
        items={['Select', 'Autocomplete', 'MultiSelect', 'TagsInput', 'Checkbox', 'Radio', 'Switch', 'Chip', 'Rating']}
      />

      <h3>Ranges and files</h3>
      <p>Continuous/stepped sliders and file upload controls.</p>
      <ComponentCardGrid
        items={['Slider', 'RangeSlider', 'FileInput', 'FileButton', 'Dropzone']}
      />

      <h3>Dates and time</h3>
      <p>Inline calendars, typeable date fields, popover pickers, and time inputs.</p>
      <ComponentCardGrid
        items={['DateInput', 'DatePickerInput', 'DatePicker', 'Calendar', 'MonthPicker', 'YearPicker', 'TimeInput']}
      />

      <h2>Which input should I use?</h2>
      <table>
        <thead>
          <tr>
            <th>Need</th>
            <th>Components</th>
            <th>Key difference</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Text, secret, or OTP</td>
            <td>
              <Link to={componentPath('TextInput')}><code>TextInput</code></Link>,{' '}
              <Link to={componentPath('PasswordInput')}><code>PasswordInput</code></Link>,{' '}
              <Link to={componentPath('PinInput')}><code>PinInput</code></Link>
            </td>
            <td><code>PasswordInput</code> adds a visibility toggle; <code>PinInput</code> splits fixed-length cells with auto-advance.</td>
          </tr>
          <tr>
            <td>Picking from options</td>
            <td>
              <Link to={componentPath('Select')}><code>Select</code></Link>,{' '}
              <Link to={componentPath('Autocomplete')}><code>Autocomplete</code></Link>,{' '}
              <Link to={componentPath('MultiSelect')}><code>MultiSelect</code></Link>,{' '}
              <Link to={componentPath('TagsInput')}><code>TagsInput</code></Link>
            </td>
            <td><code>Select</code> picks one predefined option; <code>Autocomplete</code> allows free text with suggestions; <code>MultiSelect</code> picks multiple fixed options; <code>TagsInput</code> creates free-form tags.</td>
          </tr>
          <tr>
            <td>Boolean or small choice</td>
            <td>
              <Link to={componentPath('Switch')}><code>Switch</code></Link>,{' '}
              <Link to={componentPath('Checkbox')}><code>Checkbox</code></Link>,{' '}
              <Link to={componentPath('Radio')}><code>Radio</code></Link>,{' '}
              <Link to={componentPath('Chip')}><code>Chip</code></Link>
            </td>
            <td>Use <code>Switch</code> for settings that apply immediately, <code>Checkbox</code> for form submission, <code>Radio</code> for mutually exclusive choices, and <code>Chip</code> for compact filter bars.</td>
          </tr>
          <tr>
            <td>Dates</td>
            <td>
              <Link to={componentPath('DateInput')}><code>DateInput</code></Link>,{' '}
              <Link to={componentPath('DatePickerInput')}><code>DatePickerInput</code></Link>,{' '}
              <Link to={componentPath('DatePicker')}><code>DatePicker</code></Link>
            </td>
            <td><code>DateInput</code> lets users type a date directly; <code>DatePickerInput</code> opens a calendar popover (and supports ranges); <code>DatePicker</code> renders inline.</td>
          </tr>
        </tbody>
      </table>

      <h2>Model binding</h2>
      <p>
        Text and checkbox-style controls match Mikata's native{' '}
        <code>model()</code> helper shape. Selection controls expose native
        change events or typed <code>onChange</code> callbacks.
      </p>
      <CodeBlock html={modelExample} />

      <h2>Validation</h2>
      <p>Try a two-letter name, correct it and submit again. Toggle loading to see the form while validation is pending.</p>
      <FormExample />
      <p>
        Inputs that use the shared wrapper accept <code>label</code>,{' '}
        <code>description</code>, <code>error</code>, <code>required</code>, and{' '}
        <code>aria-invalid</code>. Keep validation text close to the control it
        describes.
      </p>
      <CodeBlock html={validationExample} />

      <h2>Common props</h2>
      <table>
        <thead>
          <tr>
            <th>Prop</th>
            <th>Use</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>value</code> / <code>defaultValue</code>
            </td>
            <td>Controlled or initial value for text, select, and range inputs.</td>
          </tr>
          <tr>
            <td>
              <code>checked</code> / <code>defaultChecked</code>
            </td>
            <td>Controlled or initial state for boolean inputs.</td>
          </tr>
          <tr>
            <td>
              <code>size</code>
            </td>
            <td>Applies a shared density scale (<code>xs</code>–<code>xl</code>).</td>
          </tr>
          <tr>
            <td>
              <code>classNames</code>
            </td>
            <td>Targets internal slots such as wrapper, input, label, or error.</td>
          </tr>
        </tbody>
      </table>

      <h2>Where next</h2>
      <ul>
        <li>
          <Link to="/core/model-binding">Model binding</Link> explains{' '}
          <code>model()</code> for native and UI controls.
        </li>
        <li>
          <Link to="/state/forms">Forms</Link> covers schema validation with{' '}
          <code>@mikata/form</code>.
        </li>
        <li>
          <Link to="/ui/components">All components</Link> lets you visually browse
          every <code>@mikata/ui</code> component.
        </li>
      </ul>
    </article>
  );
}

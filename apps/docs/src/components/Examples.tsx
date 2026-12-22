import { signal } from '@mikata/reactivity';
import { show } from '@mikata/runtime';
import { Button, DateInput, Drawer, Menu, Modal, Notification, Select, Table, TextInput } from '@mikata/ui';
import { Playground } from './Playground';

const disabled = { name: 'disabled', type: 'boolean', default: false } as const;
const size = { name: 'size', type: 'select', options: ['sm', 'md', 'lg'], default: 'md' } as const;

export function DialogExample() {
  const [open, setOpen] = signal(false);
  const [confirm, setConfirm] = signal(false);
  function close() {
    setConfirm(false);
    setOpen(false);
  }
  return (
    <Playground
      controls={[
        { name: 'title', type: 'text', default: 'Project settings' },
        { name: 'centered', type: 'boolean', default: true },
      ]}
      render={props => (
        <div>
          <Button onClick={() => setOpen(true)}>Open dialog</Button>
          {show(open, () => (
            <Modal title={props.title || 'Project settings'} centered={props.centered} onClose={close}>
              <div>
                <p>Choose who can edit the project.</p>
                <Button variant="outline" onClick={() => setConfirm(true)}>Manage access</Button>
                {show(confirm, () => (
                  <Drawer title="Manage access" size="min(90vw, 340px)" onClose={() => setConfirm(false)}>
                    <div class="demo-fields">
                      <Select label="Team role" data={roles} defaultValue="reader" />
                      <Button onClick={() => setConfirm(false)}>Done</Button>
                    </div>
                  </Drawer>
                ))}
              </div>
            </Modal>
          ))}
        </div>
      )}
    />
  );
}

const roles = [{ value: 'reader', label: 'Reader' }, { value: 'editor', label: 'Editor' }];

export function SelectExample() {
  const [role, setRole] = signal('reader');
  return (
    <Playground controls={[size, disabled]} render={props => (
      <div class="demo-fields">
        <Select label="Team role" size={props.size} disabled={props.disabled} data={roles}
          value={role()} onChange={event => setRole(event.currentTarget.value)} />
        <output>{role() === 'reader' ? 'Can view projects' : 'Can edit projects'}</output>
      </div>
    )} />
  );
}

export function DateExample() {
  const [date, setDate] = signal<Date | null>(null);
  return (
    <Playground controls={[size, disabled]} render={props => (
      <div class="demo-fields">
        <DateInput label="Start date" locale="en-US" placeholder="YYYY-MM-DD" size={props.size}
          disabled={props.disabled} onChange={setDate} />
        <output>{date()?.toLocaleDateString('en-US', { dateStyle: 'long' }) ?? 'No date selected'}</output>
      </div>
    )} />
  );
}

export function FormExample() {
  const [name, setName] = signal('');
  const [submitted, setSubmitted] = signal(false);
  const error = () => submitted() && name().trim().length < 3 ? 'Use at least three characters.' : '';
  return (
    <Playground controls={[
      { name: 'loading', type: 'boolean', default: false },
      { name: 'label', type: 'text', default: 'Project name' },
    ]} render={props => (
      <form class="demo-fields" onSubmit={(event: Event) => {
        event.preventDefault();
        if (!props.loading) setSubmitted(true);
      }}>
        <TextInput label={props.label || 'Project name'} error={error} disabled={props.loading}
          onInput={event => { setName(event.currentTarget.value); setSubmitted(false); }} />
        <Button loading={props.loading} type="submit">Validate</Button>
        <output>{props.loading ? 'Checking…' : submitted() && !error() ? 'Name accepted' : ''}</output>
      </form>
    )} />
  );
}

export function TableExample() {
  return (
    <Playground controls={[
      { name: 'withBorder', label: 'Show border', type: 'boolean', default: true },
      { name: 'empty', label: 'Empty results', type: 'boolean', default: false },
    ]} render={props => (
      <div class="demo-table">
        {show(() => !props.empty, () => (
          <Table withBorder={props.withBorder} striped
            columns={[{ key: 'team', title: 'Team' }, { key: 'seats', title: 'Seats', align: 'right' }]}
            data={[{ team: 'Design', seats: 12 }, { team: 'Engineering', seats: 24 }, { team: 'Support', seats: 8 }]} />
        ), () => <p role="status">No matching teams</p>)}
      </div>
    )} />
  );
}

export function MenuExample() {
  const [action, setAction] = signal('No action selected');
  return (
    <Playground controls={[size, disabled]} render={props => (
      <div class="demo-fields">
        <Menu size={props.size} target={() => <Button disabled={props.disabled}>Actions</Button>}
          items={[
            { label: 'Rename', onClick: () => setAction('Rename selected') },
            { label: 'Duplicate', onClick: () => setAction('Duplicate selected') },
            { label: 'Archive', disabled: true },
          ]} />
        <output>{action()}</output>
      </div>
    )} />
  );
}

export function NotificationExample() {
  return (
    <Playground controls={[
      { name: 'loading', type: 'boolean', default: false },
      { name: 'withBorder', label: 'Show border', type: 'boolean', default: true },
    ]} render={props => (
      <div class="demo-table">
        {show(() => props.loading,
          () => <Notification loading withBorder={props.withBorder} withCloseButton={false} title="Saving">Updating settings…</Notification>,
          () => <Notification color="green" withBorder={props.withBorder} withCloseButton={false} title="Saved">Project settings updated.</Notification>,
        )}
      </div>
    )} />
  );
}

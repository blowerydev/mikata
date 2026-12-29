import { each, onMount, show } from '@mikata/runtime';
import { componentGroups } from 'virtual:ui-components';

/** Props of every component in one group, collapsed until opened. */
export function ComponentProps(props: {
  group: string;
  filter?: string;
  openAll?: boolean | null;
}) {
  const components = () => {
    const all = componentGroups.find(group => group.title === props.group)?.components ?? [];
    const term = props.filter?.trim().toLowerCase() ?? '';
    if (!term) return all;
    return all.filter(
      (c) =>
        c.name.toLowerCase().includes(term) ||
        c.props.some((p) => p.name.toLowerCase().includes(term)),
    );
  };

  onMount(() => {
    const hash = typeof window !== 'undefined' ? window.location.hash.slice(1) : '';
    if (!hash) return;
    const target = document.getElementById(hash);
    if (target instanceof HTMLDetailsElement) target.open = true;
  });

  return (
    <div class="props-reference">
      {each(components, component => (
        <details
          id={component.name}
          open={props.openAll != null ? props.openAll : (props.filter?.trim().length ?? 0) > 0}
        >
          <summary><code>{component.name}</code></summary>
          <dl>
            {each(() => component.props, prop => (
              <div>
                <dt><code>{prop.name}</code> <code>{prop.type}</code> {show(() => prop.required, () => <strong>required</strong>)}</dt>
                {show(() => prop.description, description => <dd>{description}</dd>)}
              </div>
            ))}
          </dl>
        </details>
      ))}
    </div>
  );
}

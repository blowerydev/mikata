import { each, onCleanup, onMount, show } from '@mikata/runtime';
import { componentGroups } from 'virtual:ui-components';

export function filterGroupComponents(group: string, filter?: string) {
  const all = componentGroups.find((item) => item.title === group)?.components ?? [];
  const term = filter?.trim().toLowerCase() ?? '';
  if (!term) return all;
  return all.filter(
    (c) =>
      c.name.toLowerCase().includes(term) ||
      c.props.some((p) => p.name.toLowerCase().includes(term)),
  );
}

export function totalComponentCount(): number {
  return componentGroups.reduce((sum, group) => sum + group.components.length, 0);
}

export function matchingComponentCount(filter?: string): number {
  return componentGroups.reduce(
    (sum, group) => sum + filterGroupComponents(group.title, filter).length,
    0,
  );
}

/** Props of every component in one group, collapsed until opened. */
export function ComponentProps(props: {
  group: string;
  filter?: string;
  openAll?: boolean | null;
}) {
  const components = () => filterGroupComponents(props.group, props.filter);

  onMount(() => {
    const openFromHash = () => {
      const hash = typeof window !== 'undefined' ? window.location.hash.slice(1) : '';
      if (!hash) return;
      const target = document.getElementById(hash);
      if (target instanceof HTMLDetailsElement) target.open = true;
    };
    openFromHash();
    window.addEventListener('hashchange', openFromHash);
    onCleanup(() => window.removeEventListener('hashchange', openFromHash));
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

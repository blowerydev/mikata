import { each, show } from '@mikata/runtime';
import { componentGroups } from 'virtual:ui-components';

/** Props of every component in one group, collapsed until opened. */
export function ComponentProps(props: { group: string }) {
  const components = () => componentGroups.find(group => group.title === props.group)?.components ?? [];
  return (
    <div class="props-reference">
      {each(components, component => (
        <details id={component.name}>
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

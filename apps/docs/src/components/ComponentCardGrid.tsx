import { Link } from '@mikata/router';
import { show } from '@mikata/runtime';
import { COMPONENT_DEMOS } from '../demos';
import { COMPONENT_META, componentPath } from '../ui-catalog';

export interface ComponentCardItem {
  name: string;
  category?: string;
}

/**
 * Grid of clickable visual preview cards for `@mikata/ui` components.
 * Each card displays a non-interactive miniature live render of the real
 * component plus its summary and links to `/ui/components/<slug>`.
 */
export function ComponentCardGrid(props: {
  items: readonly (string | ComponentCardItem)[];
  showCategory?: boolean;
}) {
  return (
    <div class="component-card-grid">
      {props.items.map((raw) => {
        const item = typeof raw === 'string' ? { name: raw } : raw;
        const href = componentPath(item.name);
        const demo = COMPONENT_DEMOS[item.name];
        const summary = COMPONENT_META[item.name]?.summary ?? '';
        return (
          <div class="component-card">
            <div class="component-card-preview" aria-hidden="true">
              {demo ? demo.preview() : <code>{item.name}</code>}
            </div>
            <div class="component-card-body">
              <div class="component-card-head">
                <Link to={href} class="component-card-title">
                  <code>{item.name}</code>
                </Link>
                {show(
                  () => !!(props.showCategory && item.category),
                  () => <span class="component-card-badge">{item.category}</span>,
                  () => <span class="component-card-arrow" aria-hidden="true">→</span>,
                )}
              </div>
              {show(
                () => !!summary,
                () => <p class="component-card-summary">{summary}</p>,
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

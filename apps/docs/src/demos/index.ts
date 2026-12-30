import { ACTIONS_FEEDBACK_DEMOS } from './actions-feedback';
import { DATA_NAV_OVERLAYS_DEMOS } from './data-nav-overlays';
import { INPUT_DEMOS } from './inputs';
import { LAYOUT_TYPOGRAPHY_DEMOS } from './layout-typography';
import type { ComponentDemoSpec } from './types';

export type { ComponentDemoExample, ComponentDemoSpec } from './types';

export const COMPONENT_DEMOS: Record<string, ComponentDemoSpec> = {
  ...INPUT_DEMOS,
  ...ACTIONS_FEEDBACK_DEMOS,
  ...LAYOUT_TYPOGRAPHY_DEMOS,
  ...DATA_NAV_OVERLAYS_DEMOS,
};

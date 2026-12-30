export interface ComponentDemoExample {
  title: string;
  description?: string;
  render: () => Node;
  code: string;
}

export interface ComponentDemoSpec {
  /** Compact visual preview rendered inside category cards and the /ui/components gallery. */
  preview: () => Node;
  /** Interactive playground or live demo rendered at the top of /ui/components/<slug>. */
  playground: () => Node;
  /** Optional focused usage examples showing key variants, states, or companion sub-components. */
  examples?: readonly ComponentDemoExample[];
}

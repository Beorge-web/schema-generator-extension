import type { JsonSample, ViewMode } from '../popup/types/common';
import type { RequestTypeFilter } from '../capture/types';

export type Workspace = {
  samples: JsonSample[];
  activeSampleId?: string;
  pane: 'json' | 'schema';
  schemaTab: 'schema' | 'notes';
  viewMode: ViewMode;
  filter: string;
  requestTypeFilter: RequestTypeFilter;
};

export type WorkspaceMetadata = Omit<Workspace, 'samples'> & { samples: Omit<JsonSample, 'text'>[] };
export type WorkspaceUpdate = {
  metadata: WorkspaceMetadata;
  texts: { id: string; text: string }[];
  removed: string[];
};

export function workspaceUpdate(previous: Workspace | undefined, next: Workspace): WorkspaceUpdate {
  const previousTexts = new Map(previous?.samples.map(sample => [sample.id, sample.text]));
  const ids = new Set(next.samples.map(sample => sample.id));
  return {
    metadata: { ...next, samples: next.samples.map(({ id, name, included }) => ({ id, name, included })) },
    texts: next.samples.filter(sample => previousTexts.get(sample.id) !== sample.text).map(({ id, text }) => ({ id, text })),
    removed: previous?.samples.filter(sample => !ids.has(sample.id)).map(sample => sample.id) ?? [],
  };
}

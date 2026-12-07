import { describe, expect, it } from 'vitest';
import { workspaceUpdate, type Workspace } from '../src/workspace/types';

const workspace = (): Workspace => ({
  samples: [
    { id: 'a', name: 'first.json', text: '{"name":"Example"}', included: true },
    { id: 'b', name: 'large.json', text: 'x'.repeat(100_000), included: false },
  ],
  activeSampleId: 'a', pane: 'json', schemaTab: 'schema', viewMode: 'custom', filter: '', requestTypeFilter: 'fetch',
});

describe('tab workspace snapshots', () => {
  it('saves all initial texts, including excluded samples', () => {
    const state = workspace();
    const update = workspaceUpdate(undefined, state);
    expect(update.texts).toEqual(state.samples.map(({ id, text }) => ({ id, text })));
    expect(update.metadata.samples[0]).not.toHaveProperty('text');
  });

  it('does not resend large texts when selection, inclusion or editor tabs change', () => {
    const before = workspace();
    const after: Workspace = { ...before, activeSampleId: 'b', schemaTab: 'notes', samples: before.samples.map(sample => ({ ...sample, included: !sample.included })) };
    const update = workspaceUpdate(before, after);
    expect(update.texts).toEqual([]);
    expect(update.metadata.schemaTab).toBe('notes');
    expect(update.metadata.samples[1].included).toBe(true);
  });

  it('sends only the edited sample and tracks deleted samples', () => {
    const before = workspace();
    const after = { ...before, samples: [{ ...before.samples[0], text: '{"name":null}' }] };
    expect(workspaceUpdate(before, after)).toMatchObject({ texts: [{ id: 'a', text: '{"name":null}' }], removed: ['b'] });
  });
});

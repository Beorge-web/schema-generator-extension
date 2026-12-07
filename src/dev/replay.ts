import dictionaries from '../../fixtures/dictionaries.json';
import sea from '../../fixtures/sea.json';
import businessError from '../../fixtures/business-error.json';
import { RequestStore } from '../capture/store';
import type { CaptureClient, MonitoringState } from '../capture/types';
import type { Workspace } from '../workspace/types';

export function replayClient(): CaptureClient {
  const store = new RequestStore();
  let state: MonitoringState = { isMonitoring: false, requestTypeFilter: 'fetch' };
  let workspace: Workspace | undefined;
  return {
    mode: 'replay',
    async initialize() { return state; },
    async loadWorkspace() { return workspace; },
    async saveWorkspace(next) { workspace = next; },
    async state() { return state; },
    async start(requestTypeFilter) {
      state = { isMonitoring: true, requestTypeFilter };
      store.clear();
      for (const [id, data] of Object.entries({ dictionaries, sea, 'business-error': businessError })) {
        store.add({ id, url: `https://replay.local/${id}`, method: 'POST', type: 'Fetch', timestamp: Date.now(), status: 200, bodyState: 'pending' });
        store.setBody(id, JSON.stringify(data, null, 2));
      }
    },
    async stop() { state.isMonitoring = false; },
    async list() { return store.list(); },
    async response(id) { return store.body(id); },
    async clear() { store.clear(); },
  };
}

import type { CaptureClient, CaptureMessage, MonitoringState, RequestSummary } from './types';
import { workspaceUpdate, type Workspace } from '../workspace/types';

export function extensionClient(): CaptureClient {
  let tabId: number | undefined;
  let previousWorkspace: Workspace | undefined;
  async function send<T>(message: { type: CaptureMessage['type'] | 'GET_WORKSPACE' | 'SAVE_WORKSPACE'; requestTypeFilter?: 'all' | 'fetch'; requestId?: string; update?: ReturnType<typeof workspaceUpdate> }) {
    if (tabId === undefined) throw new Error('No active browser tab.');
    const reply = await chrome.runtime.sendMessage({ ...message, tabId }) as T & { error?: string };
    if (!reply) throw new Error('The extension service worker did not respond.');
    if (reply.error) throw new Error(reply.error);
    return reply;
  }
  return {
    mode: 'extension',
    async initialize() {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      tabId = tab?.id;
      return (await send<{ monitoringState: MonitoringState }>({ type: 'GET_MONITORING_STATE' })).monitoringState;
    },
    async start(requestTypeFilter) { await send({ type: 'START_MONITORING', requestTypeFilter }); },
    async loadWorkspace() {
      previousWorkspace = (await send<{ workspace?: Workspace }>({ type: 'GET_WORKSPACE' })).workspace;
      return previousWorkspace;
    },
    async saveWorkspace(workspace) {
      const update = workspaceUpdate(previousWorkspace, workspace);
      previousWorkspace = workspace;
      try { await send({ type: 'SAVE_WORKSPACE', update }); }
      catch (error) { previousWorkspace = undefined; throw error; }
    },
    async state() { return (await send<{ monitoringState: MonitoringState }>({ type: 'GET_MONITORING_STATE' })).monitoringState; },
    async stop() { await send({ type: 'STOP_MONITORING' }); },
    async list() { return (await send<{ requests: RequestSummary[] }>({ type: 'GET_REQUESTS' })).requests; },
    async response(requestId) { return (await send<{ text: string }>({ type: 'GET_RESPONSE', requestId })).text; },
    async clear() { await send({ type: 'CLEAR_REQUESTS' }); },
  };
}

export async function createClient(): Promise<CaptureClient> {
  if (typeof chrome !== 'undefined' && chrome.runtime?.id) return extensionClient();
  if (import.meta.env.DEV) return (await import('../dev/replay')).replayClient();
  throw new Error('Open this page through the installed extension.');
}

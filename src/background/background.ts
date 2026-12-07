import { decodeBody, isJsonResponse } from '../capture/body';
import { RequestStore } from '../capture/store';
import type { CaptureMessage, MonitoringState, RequestTypeFilter, WorkspaceMessage } from '../capture/types';
import { workspaceStorage } from '../workspace/storage';

let workspaceReady = Promise.resolve();
const closedTabs = new Set<number>();
chrome.runtime.onStartup.addListener(() => { workspaceReady = workspaceStorage.clear(); });
chrome.runtime.onInstalled.addListener(() => { workspaceReady = workspaceStorage.clear(); });

const tabs = new Map<number, { store: RequestStore; state: MonitoringState; changing: boolean }>();
function tabState(tabId: number) {
  let tab = tabs.get(tabId);
  if (!tab) {
    tab = { store: new RequestStore(), state: { isMonitoring: false, requestTypeFilter: 'fetch' }, changing: false };
    tabs.set(tabId, tab);
  }
  return tab;
}

async function start(tabId: number, requestTypeFilter: RequestTypeFilter) {
  const tab = tabState(tabId);
  if (tab.changing) throw new Error('Monitoring state is changing. Try again.');
  if (tab.state.isMonitoring) return;
  tab.changing = true;
  let attached = false;
  try {
    await chrome.debugger.attach({ tabId }, '1.3');
    attached = true;
    await chrome.debugger.sendCommand({ tabId }, 'Network.enable', {
      maxTotalBufferSize: 40_000_000, maxResourceBufferSize: 20_000_000,
    });
    if (!tabs.has(tabId)) throw new Error('The monitored tab was closed.');
    tab.store.clear();
    tab.state = { isMonitoring: true, requestTypeFilter };
  } catch (error) {
    if (attached) await chrome.debugger.detach({ tabId }).catch(() => undefined);
    throw error;
  } finally { tab.changing = false; }
}

async function stop(tabId: number) {
  const tab = tabState(tabId);
  if (tab.changing) throw new Error('Monitoring state is changing. Try again.');
  if (!tab.state.isMonitoring) return;
  tab.changing = true;
  try { await chrome.debugger.detach({ tabId }); tab.state.isMonitoring = false; }
  finally { tab.changing = false; }
}

chrome.debugger.onEvent.addListener((source, method, params) => {
  if (source.tabId === undefined) return;
  const tab = tabs.get(source.tabId);
  if (!tab?.state.isMonitoring || !params) return;
  if (method === 'Network.requestWillBeSent') {
    const event = params as { requestId: string; type?: string; request: { url: string; method: string } };
    if (tab.state.requestTypeFilter === 'fetch' && !['fetch', 'xhr'].includes(event.type?.toLowerCase() ?? '')) return;
    tab.store.add({ id: event.requestId, url: event.request.url, method: event.request.method, type: event.type, timestamp: Date.now(), bodyState: 'pending' });
  } else if (method === 'Network.responseReceived') {
    const event = params as { requestId: string; response: { status: number; mimeType: string; headers: Record<string, string> } };
    tab.store.update(event.requestId, {
      status: event.response.status, mimeType: event.response.mimeType,
      bodyState: isJsonResponse(event.response.mimeType, event.response.headers) ? 'pending' : 'unavailable',
    });
  } else if (method === 'Network.loadingFailed') {
    const event = params as { requestId: string; errorText: string };
    tab.store.update(event.requestId, { bodyState: 'error', error: event.errorText });
  } else if (method === 'Network.loadingFinished') {
    const { requestId } = params as { requestId: string };
    const request = tab.store.get(requestId);
    if (!request || request.bodyState !== 'pending' || request.status === undefined) return;
    void chrome.debugger.sendCommand(source, 'Network.getResponseBody', { requestId }).then(response => {
      if (tab.store.get(requestId) !== request || !tab.state.isMonitoring) return;
      const body = response as { body: string; base64Encoded: boolean };
      tab.store.setBody(requestId, decodeBody(body.body, body.base64Encoded));
    }).catch(error => {
      if (tab.store.get(requestId) === request) tab.store.update(requestId, { bodyState: 'error', error: error instanceof Error ? error.message : String(error) });
    });
  }
});

chrome.debugger.onDetach.addListener(source => {
  const tab = source.tabId === undefined ? undefined : tabs.get(source.tabId);
  if (!tab) return;
  tab.state.isMonitoring = false;
  for (const request of tab.store.list()) {
    if (request.bodyState === 'pending') tab.store.update(request.id, { bodyState: 'unavailable', error: 'Monitoring stopped before the response was captured.' });
  }
});

chrome.tabs.onRemoved.addListener(tabId => {
  tabs.delete(tabId);
  closedTabs.add(tabId);
  void workspaceReady.then(() => workspaceStorage.remove(tabId)).catch(error => console.error('Could not remove tab workspace:', error));
});

async function route(message: CaptureMessage | WorkspaceMessage) {
  if (message.type === 'GET_WORKSPACE' || message.type === 'SAVE_WORKSPACE') {
    await workspaceReady;
    if (closedTabs.has(message.tabId)) throw new Error('The browser tab was closed.');
    if (message.type === 'GET_WORKSPACE') return { workspace: await workspaceStorage.load(message.tabId) };
    await workspaceStorage.save(message.tabId, message.update);
    return { success: true };
  }
  const tab = tabState(message.tabId);
  switch (message.type) {
    case 'START_MONITORING': await start(message.tabId, message.requestTypeFilter); return { success: true };
    case 'STOP_MONITORING': await stop(message.tabId); return { success: true };
    case 'GET_MONITORING_STATE': return { monitoringState: tab.state };
    case 'GET_REQUESTS': return { requests: tab.store.list() };
    case 'GET_RESPONSE': return { text: tab.store.body(message.requestId) };
    case 'CLEAR_REQUESTS': tab.store.clear(); return { success: true };
  }
}

chrome.runtime.onMessage.addListener((message: CaptureMessage | WorkspaceMessage, _sender, sendResponse) => {
  if (!message || !Number.isInteger(message.tabId) || message.tabId < 0) {
    sendResponse({ error: 'No valid tabId provided.' });
    return false;
  }
  void route(message).then(sendResponse, error => sendResponse({ error: error instanceof Error ? error.message : String(error) }));
  return true;
});

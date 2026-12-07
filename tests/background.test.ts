import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CaptureMessage, WorkspaceMessage } from '../src/capture/types';
import { workspaceUpdate, type Workspace } from '../src/workspace/types';

function event<Args extends unknown[]>() {
  let listener: (...args: Args) => unknown;
  return {
    addListener(fn: (...args: Args) => unknown) { listener = fn; },
    emit(...args: Args) { return listener(...args); },
  };
}

function chromeMock() {
  return {
    debugger: {
      attach: vi.fn(async () => undefined),
      detach: vi.fn(async () => undefined),
      sendCommand: vi.fn(async (_source: { tabId?: number }, _command: string, _params?: object): Promise<object | undefined> => undefined),
      onEvent: event<[{ tabId: number }, string, object]>(),
      onDetach: event<[{ tabId: number }]>(),
    },
    tabs: { onRemoved: event<[number]>() },
    runtime: {
      onMessage: event<[CaptureMessage | WorkspaceMessage, object, (reply: unknown) => void]>(),
      onStartup: event<[]>(), onInstalled: event<[]>(),
    },
  };
}

describe('Chrome capture adapter', () => {
  let api: ReturnType<typeof chromeMock>;
  let saved: Map<number, Workspace>;
  const send = (message: CaptureMessage | WorkspaceMessage) => new Promise<unknown>(resolve => api.runtime.onMessage.emit(message, {}, resolve));
  const start = (tabId = 1) => send({ type: 'START_MONITORING', tabId, requestTypeFilter: 'fetch' });
  const emit = (method: string, params: object, tabId = 1) => api.debugger.onEvent.emit({ tabId }, method, params);

  beforeEach(async () => {
    vi.resetModules();
    api = chromeMock();
    saved = new Map();
    vi.doMock('../src/workspace/storage', () => ({ workspaceStorage: {
      async load(tabId: number) { return saved.get(tabId); },
      async save(tabId: number, update: ReturnType<typeof workspaceUpdate>) {
        const previous = saved.get(tabId);
        saved.set(tabId, { ...update.metadata, samples: update.metadata.samples.map(sample => ({ ...sample, text: update.texts.find(text => text.id === sample.id)?.text ?? previous?.samples.find(item => item.id === sample.id)?.text ?? '' })) });
      },
      async remove(tabId: number) { saved.delete(tabId); },
      async clear() { saved.clear(); },
    } }));
    vi.stubGlobal('chrome', api);
    await import('../src/background/background');
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.doUnmock('../src/workspace/storage'); });

  it('isolates workspaces by tab and removes data when its tab closes', async () => {
    const workspace: Workspace = { samples: [{ id: 'a', name: 'sample.json', text: 'false', included: true }], pane: 'json', schemaTab: 'schema', viewMode: 'custom', filter: '', requestTypeFilter: 'fetch' };
    expect(await send({ type: 'SAVE_WORKSPACE', tabId: 1, update: workspaceUpdate(undefined, workspace) })).toEqual({ success: true });
    expect(await send({ type: 'GET_WORKSPACE', tabId: 1 })).toEqual({ workspace });
    expect(await send({ type: 'GET_WORKSPACE', tabId: 2 })).toEqual({ workspace: undefined });
    api.tabs.onRemoved.emit(1);
    await vi.waitFor(() => expect(saved.has(1)).toBe(false));
    expect(await send({ type: 'SAVE_WORKSPACE', tabId: 1, update: workspaceUpdate(undefined, workspace) })).toEqual({ error: 'The browser tab was closed.' });
  });

  it('clears tab workspaces when the browser session starts or the extension updates', async () => {
    const workspace: Workspace = { samples: [], pane: 'json', schemaTab: 'schema', viewMode: 'custom', filter: '', requestTypeFilter: 'fetch' };
    saved.set(1, workspace);
    api.runtime.onStartup.emit();
    expect(await send({ type: 'GET_WORKSPACE', tabId: 1 })).toEqual({ workspace: undefined });
    saved.set(1, workspace);
    api.runtime.onInstalled.emit();
    expect(await send({ type: 'GET_WORKSPACE', tabId: 1 })).toEqual({ workspace: undefined });
  });

  it('reports failed debugger attachment instead of claiming monitoring started', async () => {
    api.debugger.attach.mockRejectedValueOnce(new Error('Cannot access this page'));
    expect(await start()).toEqual({ error: 'Cannot access this page' });
    expect(await send({ type: 'GET_MONITORING_STATE', tabId: 1 })).toMatchObject({ monitoringState: { isMonitoring: false } });
  });

  it('rolls back attachment when Network.enable fails', async () => {
    api.debugger.sendCommand.mockRejectedValueOnce(new Error('Network unavailable'));
    expect(await start()).toEqual({ error: 'Network unavailable' });
    expect(api.debugger.detach).toHaveBeenCalledWith({ tabId: 1 });
  });

  it('reads the body after loadingFinished and excludes request headers from metadata', async () => {
    await start();
    emit('Network.requestWillBeSent', { requestId: 'a', type: 'Fetch', request: { url: 'https://example.test', method: 'GET', headers: { private: 'not-for-list' } } });
    emit('Network.responseReceived', { requestId: 'a', response: { status: 200, mimeType: 'application/json', headers: {} } });
    expect(api.debugger.sendCommand).toHaveBeenCalledTimes(1);
    api.debugger.sendCommand.mockResolvedValueOnce({ body: '{"value":false}', base64Encoded: false });
    emit('Network.loadingFinished', { requestId: 'a' });
    await vi.waitFor(async () => expect(await send({ type: 'GET_RESPONSE', tabId: 1, requestId: 'a' })).toEqual({ text: '{"value":false}' }));
    const metadata = JSON.stringify(await send({ type: 'GET_REQUESTS', tabId: 1 }));
    expect(metadata).not.toContain('headers');
    expect(metadata).not.toContain('value');
  });

  it('ignores a late body after requests are cleared', async () => {
    await start();
    emit('Network.requestWillBeSent', { requestId: 'a', type: 'XHR', request: { url: 'https://example.test', method: 'GET' } });
    emit('Network.responseReceived', { requestId: 'a', response: { status: 200, mimeType: 'application/json', headers: {} } });
    let finish!: (value: object) => void;
    api.debugger.sendCommand.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    emit('Network.loadingFinished', { requestId: 'a' });
    await send({ type: 'CLEAR_REQUESTS', tabId: 1 });
    finish({ body: '{}', base64Encoded: false });
    await Promise.resolve();
    expect(await send({ type: 'GET_REQUESTS', tabId: 1 })).toEqual({ requests: [] });
  });

  it('updates the state when the user cancels debugger monitoring', async () => {
    await start();
    api.debugger.onDetach.emit({ tabId: 1 });
    expect(await send({ type: 'GET_MONITORING_STATE', tabId: 1 })).toMatchObject({ monitoringState: { isMonitoring: false } });
  });
});

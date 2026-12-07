import { useEffect, useMemo, useRef, useState, type StateUpdater } from 'preact/hooks';
import { createClient } from '../../capture/client';
import type { CaptureClient, RequestSummary, RequestTypeFilter } from '../../capture/types';
import type { ViewMode } from '../types/common';
import type { Workspace } from '../../workspace/types';
import { createSample } from '../utils/samples';
import { Header } from './Header';
import { MonitorControls } from './MonitorControls';
import { FilterControls } from './FilterControls';
import { RequestList } from './RequestList';
import { Preview } from './Preview';
import { CustomJsonView } from './CustomJsonView';
import './styles.css';

export function App() {
  const [client, setClient] = useState<CaptureClient | null>(null);
  const [workspace, setWorkspace] = useState<Workspace>(() => ({ samples: [createSample('Sample 1')], pane: 'json', schemaTab: 'schema', viewMode: 'custom', filter: '', requestTypeFilter: 'fetch' }));
  const workspaceRef = useRef(workspace);
  const { viewMode, filter, requestTypeFilter } = workspace;
  const [ready, setReady] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [isMonitoring, setIsMonitoring] = useState(false);
  const [requests, setRequests] = useState<RequestSummary[]>([]);
  const [selection, setSelection] = useState<{ request: RequestSummary; texts: string[] } | null>(null);
  const [visibleCount, setVisibleCount] = useState(50);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const selectionVersion = useRef(0);
  const requestVersion = useRef(0);
  const actionPending = useRef(false);

  useEffect(() => {
    let canceled = false;
    void createClient().then(async next => {
      const state = await next.initialize();
      const [items, saved] = await Promise.all([next.list(), next.loadWorkspace()]);
      if (canceled) return;
      const restored = saved ?? workspaceRef.current;
      workspaceRef.current = state.isMonitoring ? { ...restored, requestTypeFilter: state.requestTypeFilter } : restored;
      setWorkspace(workspaceRef.current);
      setClient(next);
      setIsMonitoring(state.isMonitoring);
      setRequests(items);
      setReady(true);
    }).catch(error => { if (!canceled) setError(String(error)); });
    return () => { canceled = true; };
  }, []);

  useEffect(() => {
    if (!client || !isMonitoring) return;
    let canceled = false;
    let timeout: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const version = requestVersion.current;
      try {
        const [items, state] = await Promise.all([client.list(), client.state()]);
        if (!canceled && !actionPending.current && version === requestVersion.current) { setRequests(items); setIsMonitoring(state.isMonitoring); }
      } catch (error) { if (!canceled) setError(String(error)); }
      if (!canceled) timeout = setTimeout(poll, 1000);
    };
    void poll();
    return () => { canceled = true; clearTimeout(timeout); };
  }, [client, isMonitoring]);

  const filtered = useMemo(() => requests.filter(item => item.url.toLowerCase().includes(filter.toLowerCase())), [requests, filter]);

  function updateWorkspace(update: StateUpdater<Workspace>) {
    const next = typeof update === 'function' ? update(workspaceRef.current) : update;
    workspaceRef.current = next;
    setWorkspace(next);
    setSaveError('');
    void client?.saveWorkspace(next).catch(error => setSaveError(`Could not save this tab's workspace: ${error instanceof Error ? error.message : String(error)}`));
  }
  const setViewMode = (viewMode: ViewMode) => updateWorkspace(previous => ({ ...previous, viewMode }));
  const setRequestTypeFilter = (requestTypeFilter: RequestTypeFilter) => updateWorkspace(previous => ({ ...previous, requestTypeFilter }));

  async function act(action: () => Promise<void>) {
    actionPending.current = true;
    ++requestVersion.current;
    setBusy(true);
    setError('');
    try { await action(); }
    catch (error) { setError(error instanceof Error ? error.message : String(error)); }
    finally { ++requestVersion.current; actionPending.current = false; setBusy(false); }
  }

  function invalidateRequests() { ++selectionVersion.current; }

  async function select(request: RequestSummary) {
    const version = ++selectionVersion.current;
    await act(async () => {
      if (!client) return;
      const text = await client.response(request.id);
      if (version === selectionVersion.current) setSelection({ request, texts: [text] });
    });
  }

  return <div class="container">
    {saveError && <div class="error-message" role="alert">{saveError}</div>}
    <div class="content" aria-busy={busy}>
      {!ready && <div class="empty-state">{error || 'Restoring workspace...'}</div>}
      {ready && viewMode === 'monitor' && <div class="monitor-view">
        <Header viewMode={viewMode} onViewModeChange={setViewMode} />
        {client?.mode === 'replay' && <div class="notice">Local replay. Start Monitoring loads synthetic regression examples.</div>}
        {error && <div class="error-message" role="alert">{error}</div>}
        <MonitorControls isMonitoring={isMonitoring} hasRequests={requests.length > 0} disabled={busy || !client}
          onStartMonitoring={() => void act(async () => {
            invalidateRequests();
            await client!.start(requestTypeFilter);
            setRequests(await client!.list()); setIsMonitoring(true); setSelection(null); setVisibleCount(50);
          })}
          onStopMonitoring={() => void act(async () => {
            invalidateRequests();
            await client!.stop(); setIsMonitoring(false); setRequests(await client!.list());
          })}
          onClearRequests={() => void act(async () => {
            invalidateRequests(); await client!.clear(); setRequests([]); setSelection(null);
          })} />
        <FilterControls requestTypeFilter={requestTypeFilter} isMonitoring={isMonitoring}
          filter={filter} onRequestTypeFilterChange={setRequestTypeFilter}
          onFilterChange={filter => { updateWorkspace(previous => ({ ...previous, filter })); setVisibleCount(50); }} />
        <div class="request-list-container">
          <RequestList requests={filtered.slice(0, visibleCount)} onPreview={request => void select(request)}
            onLoadMore={() => setVisibleCount(count => count + 50)} hasMore={visibleCount < filtered.length} />
        </div>
        {selection && <Preview key={selection.request.id} request={selection.request} texts={selection.texts}
          onClose={() => { ++selectionVersion.current; setSelection(null); }}
          onAddSample={() => {
            let name = 'Network response';
            try { name = new URL(selection.request.url).pathname.split('/').filter(Boolean).at(-1) || name; } catch {}
            const added = selection.texts.map(text => createSample(name, text));
            updateWorkspace(previous => ({ ...previous, samples: [...previous.samples.filter(sample => sample.text.trim()), ...added], activeSampleId: added.at(-1)?.id, pane: 'json', viewMode: 'custom' }));
            setSelection(null);
          }} />}
      </div>}
      {ready && viewMode === 'custom' && <CustomJsonView workspace={workspace} onWorkspaceChange={updateWorkspace} />}
    </div>
  </div>;
}

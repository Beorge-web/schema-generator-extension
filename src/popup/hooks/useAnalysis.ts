import { useEffect, useState } from 'preact/hooks';
import type { Analysis, WorkerReply } from '../../schema/analyze';

export function useAnalysis(texts: readonly string[] | null, debounceMs = 0) {
  const [state, setState] = useState<{
    input?: readonly string[] | null;
    result?: Analysis;
    error?: string;
    loading: boolean;
  }>({ loading: false });
  useEffect(() => {
    if (!texts) { setState({ input: texts, loading: false }); return; }
    setState(previous => ({ input: texts, result: previous.result, loading: true }));
    let worker: Worker | undefined;
    let canceled = false;
    const timer = setTimeout(() => {
      worker = new Worker(new URL('../../schema/worker.ts', import.meta.url), { type: 'module' });
      worker.onmessage = (event: MessageEvent<WorkerReply>) => {
        if (canceled) return;
        setState({ input: texts, ...event.data, loading: false });
        worker?.terminate();
      };
      worker.onerror = event => {
        if (canceled) return;
        setState({ input: texts, loading: false, error: event.message || 'Schema worker failed.' });
        worker?.terminate();
      };
      worker.postMessage(texts);
    }, debounceMs);
    return () => { canceled = true; clearTimeout(timer); worker?.terminate(); };
  }, [texts, debounceMs]);
  if (!texts) return { loading: false };
  const pending = state.input !== texts;
  return { result: state.result, error: pending ? undefined : state.error, loading: pending || state.loading };
}

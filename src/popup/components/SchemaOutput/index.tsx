import { useEffect, useMemo, useState } from 'preact/hooks';
import type { Analysis } from '../../../schema/analyze';
import { PREVIEW_CHARS } from '../../../schema/analyze';
import { download } from '../../utils/download';

function Code({ text }: { text: string }) {
  const tokens = useMemo(() => text.slice(0, PREVIEW_CHARS).split(/("(?:\\.|[^"\\])*"|\b(?:import|from|export|const|type|typeof)\b|\bz\.[a-zA-Z]+\b)/g), [text]);
  return <pre class="schema-output" data-testid="schema-output">{tokens.map((token, index) => {
    const kind = token.startsWith('"') ? 'string' : /^(import|from|export|const|type|typeof)$/.test(token) ? 'keyword' : token.startsWith('z.') ? 'method' : '';
    return kind ? <span key={index} class={`code-${kind}`}>{token}</span> : token;
  })}</pre>;
}

export function SchemaOutput({ result, loading, error, tab: controlledTab, onTabChange }: { result?: Analysis; loading: boolean; error?: string; tab?: 'schema' | 'notes'; onTabChange?: (tab: 'schema' | 'notes') => void }) {
  const [localTab, setLocalTab] = useState<'schema' | 'notes'>('schema');
  const tab = controlledTab ?? localTab;
  const setTab = onTabChange ?? setLocalTab;
  const [copyStatus, setCopyStatus] = useState('Copy schema');
  useEffect(() => setCopyStatus('Copy schema'), [result]);
  return <section class="output-section" aria-label="Generated schema" aria-busy={loading}>
    <div class="pane-header">
      <div class="pane-tabs">
        <button aria-selected={tab === 'schema'} onClick={() => setTab('schema')}>Zod Schema</button>
        <button aria-selected={tab === 'notes'} onClick={() => setTab('notes')}>Notes{result ? ` (${result.diagnosticCount})` : ''}</button>
      </div>
      <div class="pane-actions">
        <button class="primary-button" disabled={!result || loading || !!error} onClick={() => void navigator.clipboard.writeText(result!.module).then(() => setCopyStatus('Copied!'), () => setCopyStatus('Copy failed'))}>{copyStatus}</button>
        <button disabled={!result || loading || !!error} onClick={() => download('response-schema.ts', result!.module)} aria-label="Download schema">.ts</button>
      </div>
    </div>
    {loading && <div class="analysis-status" role="status">Analyzing samples...</div>}
    {error && <div class="error-message" role="alert">{error}</div>}
    {result && <div class="analysis-stats">
      <span>{result.sampleCount} {result.sampleCount === 1 ? 'sample' : 'samples'}</span>
      <span>{result.visitedValues.toLocaleString()} values</span>
      <span>{result.arrayItems.toLocaleString()} items</span>
      <span>{result.durationMs} ms</span>
    </div>}
    <div class={`output-body ${loading ? 'updating' : ''}`}>
      {tab === 'schema' && result && <>
        <Code text={result.module} />
        {result.module.length > PREVIEW_CHARS && <p class="notice">Preview limited to 50,000 characters. Copy or download the complete schema.</p>}
      </>}
      {tab === 'notes' && <div class="inference-notes">
        <p>Inferred from observed samples. Required means present in every observed object. Unknown object keys are preserved. Unseen nulls and error responses cannot be inferred.</p>
        {result?.diagnostics.map(note => <div class="inference-note" key={`${note.path}:${note.message}`}><code>{note.path}</code><p>{note.message}</p></div>)}
        {result && result.diagnosticCount > result.diagnostics.length && <p>Showing the first {result.diagnostics.length} of {result.diagnosticCount} notes.</p>}
      </div>}
      {tab === 'schema' && !result && !loading && !error && <div class="empty-state"><strong>Your Zod schema appears here</strong><span>Paste JSON or import response files to start.</span></div>}
    </div>
  </section>;
}

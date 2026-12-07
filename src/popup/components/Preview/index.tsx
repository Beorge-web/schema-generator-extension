import { useState } from 'preact/hooks';
import type { RequestSummary } from '../../../capture/types';
import { useAnalysis } from '../../hooks/useAnalysis';
import { download } from '../../utils/download';
import { SchemaOutput } from '../SchemaOutput';
import './styles.css';

type Props = { request: RequestSummary; texts: string[]; onClose: () => void; onAddSample: () => void };

export function Preview({ request, texts, onClose, onAddSample }: Props) {
  const [tab, setTab] = useState<'schema' | 'response'>('schema');
  const analysis = useAnalysis(texts);
  return <div class="preview-container">
    <div class="preview-header"><span class="url-path">{request.url}</span><button onClick={onClose}>Close</button></div>
    <div class="preview-tabs">
      <button aria-selected={tab === 'schema'} onClick={() => setTab('schema')}>Schema</button>
      <button aria-selected={tab === 'response'} onClick={() => setTab('response')}>Response</button>
      <button onClick={onAddSample}>Add sample</button>
      <button onClick={() => download('response.json', texts[0], 'application/json')}>Save JSON</button>
    </div>
    <div class="preview-content">
      {tab === 'schema' ? <SchemaOutput {...analysis} /> : <>
        <pre>{analysis.result?.responsePreview ?? texts[0].slice(0, 50_000)}</pre>
        {texts[0].length > 50_000 && <p>Showing the first 50,000 characters. Save JSON exports the complete response.</p>}
      </>}
    </div>
  </div>;
}

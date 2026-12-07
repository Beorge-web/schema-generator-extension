import { useMemo, useState, type StateUpdater } from 'preact/hooks';
import { useAnalysis } from '../../hooks/useAnalysis';
import { MAX_INPUT_CHARS, PREVIEW_CHARS } from '../../../schema/analyze';
import type { JsonSample } from '../../types/common';
import type { Workspace } from '../../../workspace/types';
import { createSample } from '../../utils/samples';
import { download } from '../../utils/download';
import { Header } from '../Header';
import { SchemaOutput } from '../SchemaOutput';
import './styles.css';

type Props = {
  workspace: Workspace;
  onWorkspaceChange: (update: StateUpdater<Workspace>) => void;
};

export function CustomJsonView({ workspace, onWorkspaceChange }: Props) {
  const { samples, activeSampleId, pane, schemaTab } = workspace;
  const [fileError, setFileError] = useState('');
  const [importing, setImporting] = useState(false);
  const active = samples.find(sample => sample.id === activeSampleId) ?? samples.at(-1);
  const onSamplesChange = (update: StateUpdater<JsonSample[]>) => onWorkspaceChange(previous => ({ ...previous, samples: typeof update === 'function' ? update(previous.samples) : update }));
  const selectSample = (activeSampleId: string) => onWorkspaceChange(previous => ({ ...previous, activeSampleId, pane: 'json' }));
  const setPane = (pane: Workspace['pane']) => onWorkspaceChange(previous => ({ ...previous, pane }));
  const texts = useMemo(() => {
    const selected = samples.filter(sample => sample.included && sample.text.trim()).map(sample => sample.text);
    return selected.length ? selected : null;
  }, [samples]);
  const analysis = useAnalysis(texts, 250);
  const large = (active?.text.length ?? 0) > 100_000;
  const updateText = (text: string) => onSamplesChange(previous => previous.map(sample => sample.id === active?.id ? { ...sample, text } : sample));

  function addSample() {
    const sample = createSample(`Sample ${samples.length + 1}`);
    onWorkspaceChange(previous => ({ ...previous, samples: [...previous.samples, sample], activeSampleId: sample.id, pane: 'json' }));
  }

  async function importFiles(files: File[]) {
    if (!files.length) return;
    setImporting(true);
    setFileError('');
    try {
      if (files.reduce((total, file) => total + file.size, 0) > MAX_INPUT_CHARS) throw new Error('Selected files exceed 20 MB.');
      const loaded = await Promise.all(files.map(async file => createSample(file.name, await file.text())));
      onWorkspaceChange(previous => ({ ...previous, samples: [...previous.samples.filter(sample => sample.text.trim()), ...loaded], activeSampleId: loaded[0].id, pane: 'json' }));
    } catch (error) { setFileError(error instanceof Error ? error.message : String(error)); }
    finally { setImporting(false); }
  }

  return <div class="json-workspace">
    <Header viewMode="custom" onViewModeChange={viewMode => onWorkspaceChange(previous => ({ ...previous, viewMode }))}>
      <label class={`file-button ${importing ? 'disabled' : ''}`}>Import .json<input aria-label="Import JSON files" type="file" accept=".json,application/json" multiple disabled={importing}
        onChange={event => { const files = [...(event.currentTarget.files ?? [])]; event.currentTarget.value = ''; void importFiles(files); }} /></label>
      <button disabled={!active?.text} onClick={() => download(active!.name.endsWith('.json') ? active!.name : 'response.json', active!.text, 'application/json')}>Save JSON</button>
      <button onClick={() => { onWorkspaceChange(previous => ({ ...previous, samples: [createSample('Sample 1')], activeSampleId: undefined, pane: 'json', schemaTab: 'schema' })); setFileError(''); }}>Clear</button>
    </Header>
    <div class="sample-strip">
      <span class="sample-count">Samples {texts?.length ?? 0}/{samples.length}</span>
      <div class="sample-tabs">{samples.map(sample => <div class={`sample-chip ${sample.id === active?.id ? 'active' : ''}`} key={sample.id}>
        <input type="checkbox" checked={sample.included} aria-label={`Include ${sample.name}`} onChange={event => {
          const included = event.currentTarget.checked;
          onSamplesChange(previous => previous.map(item => item.id === sample.id ? { ...item, included } : item));
        }} />
        <button aria-pressed={sample.id === active?.id} onClick={() => selectSample(sample.id)}>{sample.name}</button>
        <button class="remove-sample" aria-label={`Remove ${sample.name}`} onClick={() => onSamplesChange(previous => {
          const remaining = previous.filter(item => item.id !== sample.id);
          return remaining.length ? remaining : [createSample('Sample 1')];
        })}>×</button>
      </div>)}</div>
      <button class="add-sample" onClick={addSample}>+ Add sample</button>
    </div>
    {fileError && <div role="alert" class="error-message">{fileError}</div>}
    <div class="mobile-pane-tabs" aria-label="Editor pane">
      <button aria-selected={pane === 'json'} onClick={() => setPane('json')}>JSON Input</button>
      <button aria-selected={pane === 'schema'} onClick={() => setPane('schema')}>Zod Schema</button>
    </div>
    <div class="editor-split" data-pane={pane}>
      <section class="input-section" aria-label="JSON input editor">
        <div class="pane-header"><span class="pane-title">JSON Input <span class="active-sample-name">{active?.name}</span></span>
          <button disabled={!active?.text || large} onClick={() => {
            try { updateText(JSON.stringify(JSON.parse(active!.text), null, 2)); setFileError(''); }
            catch { setFileError('Invalid JSON. Fix the sample before formatting.'); }
          }}>Format</button>
        </div>
        {large ? <div class="large-input">
          <div class="large-summary"><strong>Large JSON sample</strong><span>{active!.text.length.toLocaleString()} characters. Analysis uses the complete response.</span>
            <button onClick={() => updateText('')}>Replace JSON</button></div>
          <pre data-testid="json-preview">{active!.text.slice(0, PREVIEW_CHARS)}</pre>
        </div> : <textarea aria-label="Input JSON" value={active?.text ?? ''} onInput={event => { setFileError(''); updateText(event.currentTarget.value); }}
          placeholder={'Paste a JSON response here...\n\n{\n  "id": 1,\n  "name": "Example"\n}'} class="json-input" spellcheck={false} />}
        <div class="editor-footer"><span>{importing ? 'Importing...' : active?.text ? `${active.text.length.toLocaleString()} characters${active.included ? '' : ' · Excluded'}` : 'Paste JSON or import a file'}</span><span class="live-badge">Live</span></div>
      </section>
      <SchemaOutput {...analysis} tab={schemaTab} onTabChange={schemaTab => onWorkspaceChange(previous => ({ ...previous, schemaTab }))} />
    </div>
  </div>;
}

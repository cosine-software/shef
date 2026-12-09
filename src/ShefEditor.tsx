import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './Icon';
import { measurement, type UnitMode } from './measurement';
import { observationsCsv } from './observationsCsv';
import { downloadText } from './downloadText';
import { analyzeShef, type Reading } from './analyze';
import { ReportEditor, type ReportEditorHandle } from './editor/ReportEditor';
import { TrendPanel } from './TrendPanel';
import { stationCoordinates } from './location';
import { stationCoverage } from './stationMap';
import { StationMap } from './StationMap';
import starterReport from './examples/great-lakes.shef?raw';

const pageSize = 12;
const cosineHome = 'https://cosine-software.github.io/';

function Observations({ readings, select, mode }: { readings: Reading[]; mode: UnitMode; select: (start: number, end: number) => void }) {
  const [page, setPage] = useState(0);
  const begin = Math.max(0, Math.min(page, Math.ceil(readings.length / pageSize) - 1)) * pageSize;
  return <section className="panel ledger" aria-labelledby="readings-title">
    <div className="ledger-head"><h2 id="readings-title"><Icon name="list"/>Decoded observations</h2>
      <div className="file-actions">
        {!!readings.length && <div className="pager"><span>{begin + 1}–{Math.min(begin + pageSize, readings.length)} of {readings.length}</span>
          {readings.length > pageSize && <><button aria-label="Previous observations" disabled={!begin} onClick={() => setPage(begin / pageSize - 1)}><Icon name="previous"/></button>
            <button aria-label="Next observations" disabled={begin + pageSize >= readings.length} onClick={() => setPage(begin / pageSize + 1)}><Icon name="next"/></button></>}</div>}
        <button type="button" disabled={!readings.length} title="Export all decoded observations, across all pages"
          onClick={() => downloadText(mode === 'reported' ? 'observations.csv' : `observations-${mode}.csv`, '\uFEFF' + observationsCsv(readings, mode), 'text/csv')}><Icon name="download"/>Export CSV</button>
      </div>
    </div>
    {readings.length ? <><div className="row-head" aria-hidden="true"><span>Station</span><span>Reported time</span><span>Parameter</span><span>Reading</span></div>
      <div className="rows">{readings.slice(begin, begin + pageSize).map(r => {
        const coordinates = stationCoordinates(r.station);
        const { value, unit } = measurement(r, mode);
        const details = [r.revised && 'Revised', r.qualifier !== 'Z' && `Qualifier ${r.qualifier}`, r.comment].filter(Boolean).join(' · ');
        const zone = r.zone === 'Z' ? 'UTC' : r.zone;
        const label = [r.station, coordinates, `${r.date} ${r.time} ${zone}`, `${r.label} (${r.code})`, `${value} ${unit}`.trim(), details].filter(Boolean).join(' · ');
        return <button className="reading" key={r.start} aria-label={label} onClick={() => select(r.start, r.end)}>
          <span className="station">{r.station}{coordinates && <small>{coordinates}</small>}</span>
          <span className="when">{r.date} <b>{r.time} {zone}</b></span>
          <span>{r.label} <code>{r.code}</code>{details && <small>{details}</small>}</span>
          <strong className={value === 'Missing' ? 'missing' : ''}>{value} <small>{unit}</small></strong>
        </button>;
      })}</div></> : <p className="empty">Decoded readings will appear here once a message passes the checks.</p>}
  </section>;
}

export function ShefEditor() {
  const [source, setSource] = useState(starterReport);
  const [mode, setMode] = useState<UnitMode>('reported');
  const input = useRef<ReportEditorHandle>(null);
  const filePicker = useRef<HTMLInputElement>(null), pendingRead = useRef<FileReader>(null);
  const [fileError, setFileError] = useState('');
  useEffect(() => () => pendingRead.current?.abort(), []);
  const { readings, findings } = useMemo(() => analyzeShef(source), [source]);
  const coverage = useMemo(() => stationCoverage(readings), [readings]);
  function select(start: number, end: number) {
    input.current?.select(start, end);
  }
  function loadFile(file: File) {
    pendingRead.current?.abort();
    const reader = new FileReader();
    pendingRead.current = reader;
    setFileError('');
    reader.onload = () => {
      if (pendingRead.current === reader && typeof reader.result === 'string') input.current?.replaceDocument(reader.result);
    };
    reader.onerror = () => setFileError(`Could not read ${file.name}. Your report was not changed.`);
    reader.onloadend = () => { if (pendingRead.current === reader) pendingRead.current = null; };
    reader.readAsText(file);
  }
  return <main className="workspace">
    <header className="masthead"><div className="identity">
      <a className="cosine-brand" href={cosineHome}>
        <svg viewBox="0 0 40 40" width="24" height="24" fill="none" aria-hidden="true"><path d="M4 20c5-18 11-18 16 0s11 18 16 0" stroke="currentColor" strokeWidth="4" strokeLinecap="round"/></svg>
        <span><strong>Cosine</strong> Software<span aria-hidden="true">.</span></span>
      </a>
      <h1>SHEF Inspector</h1><p>Decode and edit hydrological station reports in the Standard Hydrometeorological Exchange Format (SHEF). Trace each reading back to its source.</p>
    </div><dl className="summary">{[[coverage.total,'Stations'],[readings.length,'Readings'],[findings.length,'Notices']].map(([n,label]) => <div key={label}><dt>{label}</dt><dd>{n}</dd></div>)}</dl></header>
    <section className="panel input-panel" aria-label="Report editor">
      <div className="ledger-head"><h2 id="source-title"><Icon name="fileText"/>SHEF report text</h2>
        <div className="file-actions"><input ref={filePicker} type="file" accept=".shef" hidden aria-label="SHEF file" onChange={e => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = ''; // Allow the same file to be opened again after editing.
          if (file) loadFile(file);
        }}/>
          <button type="button" onClick={() => filePicker.current?.click()}><Icon name="folder"/>Load .shef file</button>
          <button type="button" onClick={() => downloadText('observations.shef', source, 'text/plain')} disabled={!source}><Icon name="download"/>Download .shef</button></div></div>
      <p className="file-hint">Open a .shef file or paste its contents directly into the editor below.</p>
      {fileError && <p role="alert">{fileError}</p>}
      <ReportEditor ref={input} initialDoc={starterReport} onChange={setSource} findings={findings}/>
      {findings.length > 0 && <section className="syntax-checks" aria-labelledby="checks-title">
        <h3 id="checks-title"><Icon name="warning"/>Syntax checks</h3>
        <p role="status">{findings.length} {findings.length === 1 ? 'notice' : 'notices'}. Select one to jump to the source.</p>
        <ul className="findings">{findings.map((f, i) => <li key={i}><button className="notice" onClick={() => select(f.start, f.end)}>
          <strong>{f.kind === 'scope' ? 'Not checked' : f.kind === 'warning' ? 'Warning' : 'Error'} · {f.line}:{f.column}</strong> {f.message}</button></li>)}</ul>
      </section>}
      <div className="editor-foot"><span>Ctrl/⌘ F to find · Ctrl/⌘ Z to undo</span>
        <span className="token-key"><b className="shef-header">Header</b><b className="shef-station">Station</b><b className="shef-control">Control</b><b className="shef-parameter">Parameter</b><b className="shef-value">Value</b><b className="shef-comment">Comment</b></span></div>
    </section>
    <section className="panel unit-options" aria-label="Display settings">
      <span id="unit-help">Applies to charts, map readings, the table and CSV. The SHEF text is unchanged.</span>
      <label>Observation units <select aria-describedby="unit-help" value={mode} onChange={e => setMode(e.target.value as UnitMode)}>
        <option value="reported">Original</option><option value="metric">Metric (SI)</option><option value="customary">U.S. customary</option>
      </select></label>
    </section>
    <TrendPanel readings={readings} select={select} mode={mode}/>
    {coverage.sites.length > 0 && <StationMap sites={coverage.sites} total={coverage.total} select={select} mode={mode}/>}
    <Observations readings={readings} select={select} mode={mode}/>
    <footer><b>Local processing</b> · Download your draft before closing it. Times in the index use the reported zone; charts use UTC. Short dates depend on the decoding date. This preview is not a full conformance check. <a href="./guide/">How to read a SHEF report</a> · <a href="https://www.weather.gov/media/mdl/SHEF_CodeManual_5July2012.pdf">NWS SHEF Code Manual</a><p>Built by <a href={cosineHome}>Cosine Software</a>.</p></footer>
  </main>;
}

import { useMemo, useRef, useState } from 'react';
import { analyzeShef } from './analyze';

const example = '.A TEST1 20260715 Z DH1200/HG 3.42/TA 72';
const exercise = '.A TEST2 20260715 Z DH1260/HG 2.80';

export function ShefEditor() {
  const [source, setSource] = useState(example);
  const input = useRef<HTMLTextAreaElement>(null);
  const { readings, findings } = useMemo(() => analyzeShef(source), [source]);
  function select(start: number, end: number) {
    const box = input.current;
    if (box) { box.focus(); box.setSelectionRange(start, end); }
  }
  function download() {
    const url = URL.createObjectURL(new Blob([source], { type: 'text/plain;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'observations.shef'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return <main className="workspace">
    <header><div className="kicker">Hydrology tools</div><h1>SHEF observation editor</h1>
      <p>Edit a station report and see what each measurement means. Text stays in this tab.</p></header>
    <div className="panels"><section>
      <h2><label htmlFor="source">Report text</label></h2>
      <textarea ref={input} id="source" value={source} spellCheck={false} autoCapitalize="off" autoCorrect="off" onChange={e => setSource(e.target.value)} />
      <div className="actions"><button type="button" onClick={() => setSource(s => s + (s && !s.endsWith('\n') ? '\n' : '') + exercise)}>Append error example</button>
        <button type="button" onClick={download} disabled={!source}>Download .shef</button></div>
      <h2>Syntax checks</h2>
      <p role="status">{!source.trim() ? 'Enter a report to begin.' : findings.length ? `${findings.length} field or line notice${findings.length === 1 ? '' : 's'}. Select one to jump to the source.` : 'No issues in the supported profile.'}</p>
      {!!findings.length && <ul>{findings.map((f, i) => <li key={i}><button className="notice" onClick={() => select(f.start, f.end)}>
        <strong>{f.kind === 'error' ? 'Error' : 'Not checked'} · {f.line}:{f.column}</strong> {f.message}</button></li>)}</ul>}
    </section><section>
      <h2>Decoded observations</h2><p>Only fully understood lines appear here. Select a measurement to locate its source.</p>
      {readings.length ? <div className="cards">{readings.map(r => <button className="reading" key={r.start} onClick={() => select(r.start, r.end)}>
        <span>{r.station} · {r.date} · {r.time} UTC</span>
        <b>{r.label} <small>({r.code})</small></b><strong>{r.value} {r.unit}</strong>
      </button>)}</div> : <p className="empty">No observations to preview.</p>}
    </section></div>
    <footer><strong>Prototype scope:</strong> standalone <code>.A</code> lines, eight-digit dates, explicit <code>Z</code> (UTC), river stage (<code>HG</code>) and air temperature (<code>TA</code>). Supports <code>DH</code> times, <code>DUS</code>/<code>DUE</code> units, and missing readings. Not a full conformance check. Drafts are not saved automatically. <a href="https://www.weather.gov/media/mdl/SHEF_CodeManual_5July2012.pdf">NWS SHEF Code Manual</a></footer>
  </main>;
}

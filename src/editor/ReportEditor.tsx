import { useEffect, useImperativeHandle, useRef, type Ref } from 'react';
import { EditorState } from '@codemirror/state';
import { EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, isolateHistory } from '@codemirror/commands';
import { search, searchKeymap } from '@codemirror/search';
import { setDiagnostics } from '@codemirror/lint';
import type { Finding } from '../analyze';
import { shefHighlight, shefLanguage } from './shefLanguage';

export type ReportEditorHandle = {
  select: (start: number, end: number) => void;
  replaceDocument: (text: string) => void;
};
type Props = { ref: Ref<ReportEditorHandle>; initialDoc: string; onChange: (text: string) => void; findings: Finding[] };

export function ReportEditor({ ref, initialDoc, onChange, findings }: Props) {
  const host = useRef<HTMLDivElement>(null), editor = useRef<EditorView>(null);
  useImperativeHandle(ref, () => ({ select(start, end) {
    const view = editor.current;
    if (!view) return;
    view.dispatch({ selection: { anchor: start, head: end }, scrollIntoView: true });
    view.focus();
  }, replaceDocument(text) {
    const view = editor.current;
    if (!view) return;
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text },
      selection: { anchor: 0 }, scrollIntoView: true, annotations: isolateHistory.of('full') });
    view.focus();
  } }), []);
  // Mount once. React consumes a plain-text mirror; edits and history belong to CodeMirror.
  useEffect(() => {
    const view = new EditorView({ parent: host.current!, state: EditorState.create({ doc: initialDoc, extensions: [
      lineNumbers(), highlightActiveLineGutter(), highlightActiveLine(), EditorView.lineWrapping,
      history(), search({ top: true }), keymap.of([...searchKeymap, ...historyKeymap, ...defaultKeymap]),
      shefLanguage, shefHighlight,
      EditorView.contentAttributes.of({ 'aria-labelledby': 'source-title', 'aria-multiline': 'true', spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' }),
      EditorView.updateListener.of(update => { if (update.docChanged) onChange(update.state.doc.toString()); }),
    ] }) });
    editor.current = view;
    return () => { editor.current = null; view.destroy(); };
  }, [initialDoc, onChange]);
  useEffect(() => {
    const view = editor.current;
    if (view) view.dispatch(setDiagnostics(view.state, findings.map(f => ({
      from: f.start, to: f.end, severity: f.kind === 'scope' ? 'info' : f.kind, message: f.message,
    }))));
  }, [findings]);
  return <div className="report-editor" ref={host}/>;
}

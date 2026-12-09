import { decode, header, type Reading } from './shef/message';
import { fail, Issue, mask, slice, trim, type Token } from './shef/token';
export type { Reading } from './shef/message';

export type Finding = { kind: 'error' | 'scope' | 'warning'; line: number; column: number; start: number; end: number; message: string };
const continuation = /^\.([ABE])(R?)(\d+)(?=\s|$)\s*/i;

export function analyzeShef(source: string, reference = new Date()) {
  const findings: Finding[] = [], readings: Reading[] = [];
  const starts: number[] = [], comments = new Map<number, string>();
  const recordErrors = new Map<number, Issue>();
  const lines: Token[] = [];
  for (const match of source.matchAll(/([^\r\n]*)(?:\r\n|[\r\n]|$)/g)) {
    starts.push(match.index);
    lines.push(mask({ text: match[1]!, start: match.index }, comments, recordErrors));
  }
  function report(e: { token: Token; kind: Finding['kind']; message: string }) {
    const { start, text } = e.token;
    let lo = 0, hi = starts.length;
    while (lo + 1 < hi) { const mid = (lo + hi) >>> 1; if (starts[mid]! <= start) lo = mid; else hi = mid; }
    findings.push({ kind: e.kind, line: lo + 1, column: start - starts[lo]! + 1, start, end: start + text.length, message: e.message });
  }
  for (let i = 0; i < lines.length;) {
    const begin = i, first = lines[i++]!;
    if (!first.text.trim()) { const err = recordErrors.get(first.start); if (err) report(err); continue; }
    const type = header.exec(first.text);
    if (!type) {
      const t = trim(first), word = slice(t, 0, t.text.match(/^\S+/)![0].length);
      report(header.test(t.text) ? new Issue(word, 'Place the format specifier in column 1.')
        : new Issue(word, 'Expected a .A, .B or .E message header.', /^\.(?:END|[ABE]R?\d)/i.test(t.text) || /^[ABE] /i.test(t.text) ? 'error' : 'scope'));
      continue;
    }
    const format = type[1]!.toUpperCase(), parts = [first], body: Token[] = [];
    let bad: Issue | undefined, ended = false;
    while (i < lines.length) {
      const next = lines[i]!;
      if (!next.text.trim()) { i++; continue; }
      if (format === 'B' && /^\.END\s*$/i.test(next.text)) { ended = true; i++; break; }
      const cont = continuation.exec(next.text);
      if (cont) {
        if (body.length || cont[1]!.toUpperCase() !== format || +cont[3]! !== parts.length || (cont[2] && !type[2]))
          bad ??= new Issue(slice(next, 0, cont[0].trim().length), `Expected .${format}${parts.length} before any body rows.`);
        parts.push(slice(next, cont[0].length)); i++; continue;
      }
      if (format !== 'B' || next.text.trimStart().startsWith('.')) break;
      body.push(next); i++;
    }
    try {
      for (let n = begin; n < i; n++) {
        const error = recordErrors.get(lines[n]!.start);
        if (error) throw error;
      }
      if (bad) throw bad;
      if (format === 'B' && !ended) fail(slice(first, 0, type[0].length), 'Terminate the .B message with .END in column 1.');
      const warnings: { token: Token; message: string }[] = [];
      const decoded = decode(parts, body, reference, comments, (token, message) => warnings.push({ token, message }));
      for (const reading of decoded) readings.push(reading);
      for (const warning of warnings) report({ ...warning, kind: 'warning' });
    } catch (e) {
      if (!(e instanceof Issue)) throw e;
      report(e);
    }
  }
  return { readings, findings };
}

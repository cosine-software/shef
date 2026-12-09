import { elements } from './elements';
import { fail, Issue, type Token } from './token';

// Tables 2–7. Preserve the transmitted code alongside its default-expanded form.
const send: Record<string, string> = { HN: 'HGIRZNZ', HX: 'HGIRZXZ', HY: 'HGIRZZZ', PF: 'PPTCFZZ', PY: 'PPDRZZZ', QN: 'QRIRZNZ', QX: 'QRIRZXZ', QY: 'QRIRZZZ', SF: 'SFDRZZZ', TN: 'TAIRZNZ', TX: 'TAIRZXZ' };
const daily = new Set('AT AU AW EA EM EP ER ET EV LC PP PR QC QV RI RP RT SF UC UL'.split(' '));
const tsPattern = /^(?:C[A-Z1-9]|F[ABCDEFGLMNPQRUVWXZ]|HZ|M[ASCKHTW]|P[A-Z]|[R1-9][2-9A-DFGMPRSTVWXZ])$/;
export type Parameter = ReturnType<typeof parameter>;
export function parameter(t: Token) {
  const code = t.text.toUpperCase();
  if (!/^[A-Z]{2}[A-Z0-9]{0,5}$/.test(code)) fail(t, 'Expected a 2–7 character parameter code.');
  const pe = code.slice(0, 2), info = elements[pe];
  if (!info) throw new Issue(t, `No definition for physical element ${pe}.`, 'scope');
  const duration = daily.has(pe) ? 'D' : ({ TC: 'S', TF: 'S', TH: 'S', XG: 'J', XP: 'Q' }[pe] ?? 'I');
  const defaults = `${pe}${duration}RZZZ`;
  let full = '';
  for (let i = 0; i < 7; i++) full += (!code[i] || (i >= 2 && code[i] === 'Z')) ? defaults[i] : code[i];
  if (send[pe] && code.length === 2) full = send[pe]!;
  else if (send[pe] && pe !== 'SF') fail(t, 'Send codes cannot have parameter suffixes.');
  if (!'IUEGCJHBTFQAKLDWNMYPSVRX'.includes(full[2]!) || !tsPattern.test(full.slice(3, 5)) ||
      !'JKLMNFGHPITUVWXDERYSZ'.includes(full[5]!) || !/^[A-HJ-NP-QT-Z1-9]$/.test(full[6]!)) fail(t, 'Invalid duration, type/source, extremum, or probability code.');
  return { code, full, pe, label: info[0], english: info[1], metric: info[2], atSeven: ['PY', 'HY', 'QY'].includes(pe) };
}
export const qualifiers = 'GMSVWPFQNBRZEDLT';
export function valueOf(t: Token, p: Parameter, si: boolean, fallbackQualifier: string) {
  const m = /^([+-]?(?:\d+(?:\.\d*)?|\.\d+)|MM?|[+-]|T)([A-Z]?)$/i.exec(t.text);
  if (!m) fail(t, 'Expected a numeric value or a missing-value code, optionally followed by a qualifier.');
  const raw = m[1]!, qualifier = m[2]!.toUpperCase() || fallbackQualifier;
  if (!qualifiers.includes(qualifier)) fail(t, 'Unknown data qualifier.');
  const missing = /^(?:MM?|[+-]|-0*9999(?:\.0*)?)$/i.test(raw);
  const precip = ['PC', 'PP'].includes(p.full.slice(0, 2));
  let value = raw;
  if (missing) value = 'Missing';
  else if (/^T$/i.test(raw)) {
    if (!precip) fail(t, 'Trace is only defined for precipitation.');
    value = si ? '0.0254' : '0.001';
  } else if (precip && !si && !raw.includes('.')) value = String(Number(raw) / 100);
  else if (p.pe === 'HI' && (!Number.isInteger(+raw) || +raw < 0 || +raw > 7)) fail(t, 'River trend code must be 0–7 (Table 19).');
  return { qualifier, value, unit: missing ? '' : si ? p.metric : p.english };
}

// A deliberately narrow profile of NWS SHEF (2012), §§3–5 and Table 1.
export type Finding = { kind: 'error' | 'scope'; line: number; column: number; start: number; end: number; message: string };
export type Reading = { station: string; date: string; time: string; code: string; label: string; value: string; unit: string; start: number; end: number };
const elements = {
  HG: ['River stage', 'ft', 'm'], TA: ['Air temperature', '°F', '°C'],
} as const;

export function analyzeShef(source: string) {
  const findings: Finding[] = [];
  const readings: Reading[] = [];
  function inspect(line: string, n: number, offset: number) {
    function report(kind: Finding['kind'], at: number, length: number, message: string) {
      findings.push({ kind, line: n, column: at + 1, start: offset + at, end: offset + at + length, message });
    }
    if (!line.trim()) return;
    if (!/^\.A(?:\s|$)/i.test(line)) {
      report(/^\s+\.A\b/i.test(line) ? 'error' : 'scope', 0, line.match(/^\s*\S+/)![0].length,
        /^\s+\.A\b/i.test(line) ? 'Place .A in column 1.' : 'Only standalone .A observation lines are checked.');
      return;
    }
    const comment = line.search(/[:"']/);
    if (comment >= 0) { report('scope', comment, 1, 'Comments are outside this profile.'); return; }
    // Capture the header separately so all field spans refer to the original text.
    const header = /^(\.A) +(\S+) +(\S+) +(Z)(?= |$) */i.exec(line);
    if (!header) {
      report('scope', 0, line.length, 'This profile expects .A STATION YYYYMMDD Z followed by observations.'); return;
    }
    const station = header[2]!;
    const date = header[3]!;
    const dateAt = line.indexOf(date, line.indexOf(station, 2) + station.length);
    const initial = findings.length;
    if (!/^[a-z\d_]{3,8}$/i.test(station)) report('error', line.indexOf(station, 2), station.length, 'Station ID must be 3–8 letters, digits, or underscores.');
    if (/^(?:\d{4}|\d{6})$/.test(date)) report('scope', dateAt, date.length, 'Short dates are not resolved; use an eight-digit date for preview.');
    else {
      const calendar = `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`;
      const day = new Date(calendar + 'T00:00:00Z');
      if (!/^(?:1[789]|2[01])\d{6}$/.test(date) || !Number.isFinite(+day) || day.toISOString().slice(0, 10) !== calendar)
        report('error', dateAt, date.length, 'Expected a real YYYYMMDD date in the years 1700–2199.');
    }
    let at = header[0].length;
    let time = '12:00'; // §4.4.1 default for Z
    let metric = false;
    const staged: Reading[] = [];
    for (const raw of line.slice(at).split('/')) {
      const text = raw.trim();
      const start = at + (text.length ? raw.indexOf(text) : 0);
      at += raw.length + 1;
      if (!text) { report('error', start, 0, 'Expected an observation or control field.'); continue; }
      if (/^DH/i.test(text)) {
        const m = /^DH(\d{2})(\d{2})?(\d{2})?$/i.exec(text);
        if (!m) { report('error', start, text.length, 'Use DHhh, DHhhmm, or DHhhmmss.'); continue; }
        const [, h, minute = '00', second = '00'] = m;
        if (+h! > 24) report('error', start + 2, 2, 'Hour must be 00–24.');
        else if (+minute > 59) report('error', start + 4, 2, 'Minute must be 00–59.');
        else if (+second > 59) report('error', start + 6, 2, 'Second must be 00–59.');
        else if (h === '24' && (+minute || +second)) report('error', start, text.length, 'Hour 24 denotes the end of the day; use 24:00.');
        else time = `${h}:${minute}${m[3] ? ':' + second : ''}`;
        continue;
      }
      if (/^DU[ES]$/i.test(text)) { metric = text.toUpperCase() === 'DUS'; continue; }
      const field = /^(HG|TA)(?: +(\S+))?$/i.exec(text);
      if (!field) { report('scope', start, text.length, 'Field not checked: this preview supports HG, TA, DH, DUE and DUS.'); continue; }
      const code = field[1]!.toUpperCase() as keyof typeof elements;
      const value = field[2];
      if (!value) { report('error', start + text.length, 0, `Add a value after ${code}.`); continue; }
      const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value);
      const missing = /^(?:M{1,2}|[+-])$/i.test(value) || (numeric && Number(value) === -9999);
      if (!numeric && !missing) { report('scope', start + text.indexOf(value, 2), value.length, 'Only unqualified numbers and missing-value codes are decoded.'); continue; }
      const [label, english, si] = elements[code];
      staged.push({ station, date: `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6)}`, time, code, label,
        value: missing ? 'Missing' : value, unit: missing ? '' : metric ? si : english, start: offset + start, end: offset + start + text.length });
    }
    if (initial === findings.length) {
      if (staged.length) readings.push(...staged);
      else report('error', line.length, 0, 'Add at least one observation, such as HG 3.42.');
    }
  }
  let offset = 0;
  source.split('\n').forEach((raw, i) => { inspect(raw.replace(/\r$/, ''), i + 1, offset); offset += raw.length + 1; });
  return { readings, findings };
}

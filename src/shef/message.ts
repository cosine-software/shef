import { control, observationTime, type Controls } from './controls';
import { parameter, valueOf, type Parameter } from './parameter';
import { elements } from './elements';
import { display, headerTime, sevenAM, shift, zonePattern } from './time';
import { fail, slice, split, trim, type Token } from './token';

export type Reading = {
  station: string; messageSource?: string; date: string; time: string; zone: string; utc: string; code: string; parameter: string; label: string;
  qualifier: string; value: string; unit: string; reportedUnit: string; revised: boolean; start: number; end: number;
  duration?: string; created?: string; comment?: string;
  seriesSlot?: { message: number; index: number };
};
export const header = /^\.([ABE])(R)?(?=\s|$)/i;
function stationId(t: Token) {
  if (!/^[a-z0-9_]{3,8}$/i.test(t.text)) fail(t, 'Station ID must be 3–8 letters, digits, or underscores.');
  return t.text.toUpperCase();
}
// One implicit separator at a continuation unless one is already encoded.
// Two explicit boundary slashes therefore still produce one null slot (§5.3.3).
function dataFields(lines: Token[]) {
  const fields: Token[] = [];
  let endedWithSlash = false;
  for (const line of lines) {
    const text = trim(line);
    if (!text.text) continue;
    const parts = split(text, '/');
    if (text.text.startsWith('/') && !endedWithSlash) parts.shift();
    endedWithSlash = text.text.endsWith('/');
    if (endedWithSlash) parts.pop();
    for (const part of parts) fields.push(part);
  }
  return fields;
}

export function decode(lines: Token[], body: Token[], reference: Date, comments: Map<number, string>, warn: (t: Token, msg: string) => void) {
  const first = lines[0]!, type = header.exec(first.text)!;
  const format = type[1]!.toUpperCase(), revised = !!type[2];
  const pos = /^\.[ABE]R?\s+(\S+)\s+(\S+)\s*/i.exec(first.text);
  if (!pos) fail(trim(first), `Expected .${format} STATION DATE [ZONE] followed by data.`);
  const stationAt = first.text.indexOf(pos[1]!, type[0].length);
  const station = stationId(slice(first, stationAt, stationAt + pos[1]!.length));
  const dateAt = first.text.indexOf(pos[2]!, stationAt + pos[1]!.length);
  const data = slice(first, pos[0].length);
  let tz = zonePattern.exec(data.text);
  // LS, PD and several other two-letter tokens are also physical elements.
  // A first parameter/value pair (or lone .B column) is not a time zone.
  if (tz && elements[tz[1]!.toUpperCase()]) {
    const rest = data.text.slice(tz[0].length);
    if ((format === 'A' && /^(?:[+\-.\d]|(?:MM?|T)[A-Z]?\s*(?:\/|$))/i.test(rest)) || (format === 'B' && !rest)) tz = null;
  }
  const zone = tz?.[1]?.toUpperCase() ?? 'Z';
  let state: Controls = { base: headerTime(slice(first, dateAt, dateAt + pos[2]!.length), reference, zone), si: false, qualifier: 'Z' };
  const fields = dataFields([slice(data, tz?.[0].length ?? 0), ...lines.slice(1)]);
  const staged: Reading[] = [];
  const columns: { param: Parameter; state: Controls }[] = [];
  let series: Parameter | undefined;
  let slot = 0;

  function emit(id: string, param: Parameter, c: Controls, field: Token, value: Token) {
    const marker = value.text.indexOf('\ufffc');
    let comment: string | undefined;
    if (marker >= 0) {
      if (value.text.slice(marker + 1).trim()) fail(value, 'Unexpected text after retained comment.');
      comment = comments.get(value.start + marker);
      if (comment && comment.length > 80) {
        warn(slice(value, marker, marker + 1), 'Retained comment truncated to 80 characters.');
        comment = comment.slice(0, 80);
      }
      value = trim(slice(value, 0, marker));
    }
    if (!value.text) fail(value, `Add a value after ${param.code}.`);
    if (param.full[2] === 'V' && !c.duration) fail(field, 'Variable duration requires a DV control.');
    if (param.full[3] === 'F' && !c.created) warn(field, 'Forecast has no creation date (DC).');
    let time = observationTime(c, zone);
    if (param.atSeven) {
      if (zone === 'Z' || format === 'E' || c.relative) fail(field, `${param.code} requires a local time without DR and is not valid in .E.`);
      time = sevenAM(time, zone, field);
    }
    if (!(time.day >= Date.UTC(1700, 0) && time.day < Date.UTC(2200, 0))) fail(field, 'Observation outside the SHEF date range.');
    staged.push({ station: id, messageSource: format === 'B' ? station : undefined, ...display(time), zone, code: param.code, parameter: param.full, label: param.label,
      reportedUnit: c.si ? param.metric : param.english, seriesSlot: format === 'E' ? { message: first.start, index: slot } : undefined,
      ...valueOf(value, param, c.si, c.qualifier), revised, created: c.created, duration: param.full[2] === 'V' ? c.duration : undefined,
      comment, start: field.start, end: value.start + value.text.length });
  }

  for (const field of fields) {
    if (/^D/i.test(field.text)) {
      state = { ...state, ...control(field, state, zone, format) }; continue;
    }
    if (format === 'B') columns.push({ param: parameter(field), state });
    else if (format === 'A') {
      const code = /^\S*/.exec(field.text)![0];
      emit(station, parameter(slice(field, 0, code.length)), state, field, trim(slice(field, code.length)));
    } else if (!series && /^[A-Z]{2}/i.test(field.text)) {
      series = parameter(field);
    } else {
      if (!series || !state.interval) fail(field, 'The .E parameter and DI interval must precede its values.');
      if (field.text) emit(station, series, state, field, field);
      slot++;
      state = { ...state, base: shift(observationTime(state, zone), state.interval, zone), relative: undefined };
    }
  }
  if (format === 'B') {
    if (!columns.length) fail(first, 'Add parameters to the .B header.');
    for (const line of body) for (const row of split(line, ',')) {
      const m = /^(\S+)(?:\s+|$)/.exec(row.text);
      if (!m) fail(row, 'Expected a station in the .B body.');
      const id = stationId(slice(row, 0, m[1]!.length));
      let index = 0;
      const overrides: Partial<Controls> = {};
      const slots = split(slice(row, m[0].length), '/');
      // A final slash can terminate the row. Other empty fields consume a column.
      if (!slots[slots.length - 1]!.text) slots.pop();
      for (const field of slots) {
        const col = columns[index];
        if (!col) fail(field, 'More values than parameters in the .B header.');
        const c = { ...col.state, ...overrides };
        if (/^D/i.test(field.text)) {
          const change = control(field, c, zone, format);
          Object.assign(overrides, change);
          // A body time replaces the explicit base, not the header's relative offset (§4.5.2).
          if (change.base) delete overrides.relative;
        } else {
          if (field.text) emit(id, col.param, c, field, field);
          index++;
        }
      }
    }
  }
  if (!staged.length && !(format === 'B' && body.length)) fail(slice(first, first.text.length), 'Add at least one observation, such as HG 3.42.');
  return staged;
}

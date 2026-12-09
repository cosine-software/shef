import { fail, slice, type Token } from './token';
const DAY = 86400000;
const HOUR = DAY / 24;
const pad = (n: number) => String(n).padStart(2, '0');

// Table 8: standard offsets in hours east of Greenwich. One-letter North
// American zones use SHEF change dates, not the browser's system time zone.
const standard: Record<string, number> = { Z: 0, J: 8, N: -3.5, A: -4, E: -5, C: -6, M: -7, P: -8, Y: -9, H: -10, L: -9, B: -10 };
export const zonePattern = /^(Z|J|[NAECMPYLHB]S|[AECMPYLB]D|[NAECMPYLHB])(?=\s|$)\s*/i;
function offset(zone: string) { return standard[zone[0]!]! + (zone[1] === 'D' ? 1 : 0); }
function changes(year: number): [number, number] {
  function sunday(month: number, n: number) {
    const day = new Date(Date.UTC(year, month + (n < 0 ? 1 : 0), n < 0 ? 0 : 1, 2));
    return +day + (n < 0 ? -day.getUTCDay() : (7 - day.getUTCDay()) % 7 + 7 * (n - 1)) * DAY;
  }
  return year >= 2007 ? [sunday(2, 2), sunday(10, 1)] : [sunday(3, year >= 1987 ? 1 : -1), sunday(9, -1)];
}
function seasonal(zone: string, year: number) { return zone.length === 1 && !'ZJH'.includes(zone) && year >= 1967; }
function localAt(utc: number, zone: string) {
  const wall = utc + offset(zone) * HOUR;
  const year = new Date(wall).getUTCFullYear();
  if (!seasonal(zone, year)) return wall;
  const [spring, fall] = changes(year);
  return wall + (wall > spring && wall <= fall - HOUR ? HOUR : 0);
}
export type Stamp = { day: number; seconds: number; precise: boolean; utc: number };
export function stamp(day: number, seconds: number, zone: string, t: Token, precise = false): Stamp {
  const wall = day + seconds * 1000;
  const year = new Date(wall).getUTCFullYear();
  let hours = offset(zone);
  if (seasonal(zone, year)) {
    const [spring, fall] = changes(year);
    if (wall > spring && wall <= spring + HOUR) fail(t, 'Nonexistent local time during the daylight-saving transition.');
    if (wall > spring && wall <= fall) hours++;
  }
  return { day, seconds, precise, utc: wall - hours * HOUR };
}
function calendar(y: number, m: number, d: number, t: Token) {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (y < 1700 || y > 2199 || date.getUTCMonth() + 1 !== m || date.getUTCDate() !== d) fail(t, 'Expected a real calendar date in 1700–2199.');
  return +date;
}
function shortYear(yy: number, month: number, day: number, ref: Date) {
  const limit = ref.getUTCFullYear() + 10;
  let y = limit - (100 + limit % 100 - yy) % 100;
  if (y === limit && month * 100 + day > (ref.getUTCMonth() + 1) * 100 + ref.getUTCDate()) y -= 100;
  return y;
}
export function headerTime(t: Token, reference: Date, zone: string): Stamp {
  if (!/^(?:\d{4}|\d{6}|\d{8})$/.test(t.text)) fail(t, 'Expected MMDD, YYMMDD, or YYYYMMDD.');
  const ref = new Date(localAt(+reference, zone));
  const m = +t.text.slice(-4, -2), d = +t.text.slice(-2);
  let y = ref.getUTCFullYear();
  if (t.text.length === 4) {
    const diff = (m - ref.getUTCMonth() - 1) * 100 + d - ref.getUTCDate();
    if (diff > 600) y--; else if (diff < -600) y++;
  } else y = t.text.length === 6 ? shortYear(+t.text.slice(0, 2), m, d, ref) : +t.text.slice(0, 4);
  return stamp(calendar(y, m, d, t), zone === 'Z' ? 43200 : 86400, zone, t);
}
export function display(s: Stamp) {
  return { date: new Date(s.day).toISOString().slice(0, 10),
    time: `${pad(Math.floor(s.seconds / 3600))}:${pad(Math.floor(s.seconds / 60) % 60)}${s.precise || s.seconds % 60 ? ':' + pad(s.seconds % 60) : ''}`,
    utc: new Date(s.utc).toISOString() };
}
export function absolute(s: Stamp, t: Token, zone: string): Stamp {
  const code = t.text[1]!.toUpperCase(), digits = t.text.slice(2);
  const date = new Date(s.day);
  if (code === 'J') {
    if (!/^(?:\d{2}|\d{4})?\d{3}$/.test(digits)) fail(t, 'Use DJddd, DJyyddd, or DJyyyyddd.');
    const y = digits.length === 3 ? date.getUTCFullYear() : digits.length === 7 ? +digits.slice(0, 4) : shortYear(+digits.slice(0, 2), 1, 1, date);
    const day = calendar(y, 1, 1, t) + (+digits.slice(-3) - 1) * DAY;
    if (new Date(day).getUTCFullYear() !== y) fail(t, 'Invalid day of year.');
    return stamp(day, s.seconds, zone, t, s.precise);
  }
  const first = 'TYMDHNS'.indexOf(code);
  if (first < 0 || !/^(\d\d)+$/.test(digits) || first + digits.length / 2 > 7) fail(t, `Invalid D${code} time field.`);
  const parts = [Math.floor(date.getUTCFullYear() / 100), date.getUTCFullYear() % 100, date.getUTCMonth() + 1, date.getUTCDate(), Math.floor(s.seconds / 3600), Math.floor(s.seconds / 60) % 60, s.seconds % 60];
  const last = first + digits.length / 2 - 1;
  for (let i = first; i <= last; i++) parts[i] = +digits.slice(2 * (i - first), 2 * (i - first + 1));
  if (last === 4) parts[5] = 0;
  if (last === 4 || last === 5) parts[6] = 0;
  const [cc, yy, m, d, h, n, sec] = parts as [number, number, number, number, number, number, number];
  for (const [idx, max, name] of [[4, 24, 'Hour'], [5, 59, 'Minute'], [6, 59, 'Second']] as const) {
    const pos = 2 + 2 * (idx - first);
    if (parts[idx]! > max) fail(slice(t, pos, pos + 2), `${name} must be 00–${max}.`);
  }
  if (h === 24 && (n || sec)) fail(t, 'Hour 24 denotes the end of the day; use 24:00.');
  const y = first === 1 ? shortYear(yy, m, d, date) : cc * 100 + yy;
  return stamp(calendar(y, m, d, t), h * 3600 + n * 60 + sec, zone, t, last === 6 || (last < 4 && s.precise));
}
export type Delta = { unit: string; amount: number; token: Token };
export function delta(t: Token): Delta {
  const m = /^D[IR]([SNHDMEY])\s*([+-]?\d{1,2})$/i.exec(t.text);
  if (!m || (/^DR/i.test(t.text) && !/^[+-]/.test(m[2]!))) fail(t, 'Expected a time unit and signed increment (up to two digits).');
  return { unit: m[1]!.toUpperCase(), amount: +m[2]!, token: t };
}
export function shift(s: Stamp, change: Delta, zone: string): Stamp {
  const { unit, amount, token } = change;
  if ('SNH'.includes(unit)) {
    const utc = s.utc + amount * ({ S: 1000, N: 60000, H: HOUR }[unit] ?? 0);
    const wall = localAt(utc, zone), day = Math.floor(wall / DAY) * DAY;
    return { day, seconds: (wall - day) / 1000, precise: s.precise || unit === 'S', utc };
  }
  let day = s.day;
  if (unit === 'D') day += amount * DAY;
  else {
    const d = new Date(day), y = d.getUTCFullYear(), m = d.getUTCMonth();
    if (unit === 'E' && new Date(day + DAY).getUTCDate() !== 1) fail(token, 'End-of-month increment requires a month-end date.');
    const month = m + (unit === 'Y' ? 12 : 1) * amount;
    const end = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
    day = Date.UTC(y, month, unit === 'E' ? end : Math.min(end, d.getUTCDate()));
  }
  return stamp(day, s.seconds, zone, token, s.precise);
}
export function sevenAM(s: Stamp, zone: string, t: Token) { return stamp(s.day - (s.seconds < 7 * 3600 ? DAY : 0), 7 * 3600, zone, t); }

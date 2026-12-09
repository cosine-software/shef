import { absolute, delta, headerTime, shift, type Stamp, type Delta } from './time';
import { qualifiers } from './parameter';
import { fail, type Token } from './token';

export type Controls = {
  base: Stamp; relative?: Delta; interval?: Delta; si: boolean; qualifier: string; duration?: string; created?: string;
};
export function observationTime(c: Controls, zone: string) { return c.relative ? shift(c.base, c.relative, zone) : c.base; }

// Return only the keys changed by this field. A .B row can thus overlay a
// date/time override on each column without losing a header DR or DU switch.
export function control(t: Token, c: Controls, zone: string, format: string): Partial<Controls> {
  const text = t.text.toUpperCase();
  if (/^D[TYJMDHNS]/.test(text)) return { base: absolute(c.base, t, zone), relative: undefined };
  if (/^DR/.test(text)) return { relative: delta(t) };
  if (/^DI/.test(text) && format === 'E') {
    const interval = delta(t);
    if (!interval.amount) fail(t, 'Time-series interval cannot be zero.');
    return { interval };
  }
  if (/^DU[ES]$/.test(text)) return { si: text === 'DUS' };
  if (/^DQ[A-Z]$/.test(text) && qualifiers.includes(text[2]!)) return { qualifier: text[2]! };
  if (/^DV(?:[SNHDMY]\d{1,2}|Z)$/.test(text)) return { duration: text === 'DVZ' ? undefined : text.slice(2) };
  if (/^DC/.test(text)) {
    // MMDD[hh[nn]], YYMMDDhhnn, or CCYYMMDDhhnn (§4.4.2).
    const v = text.slice(2);
    if (!/^(?:\d\d){2,6}$/.test(v)) fail(t, 'Invalid creation date.');
    const n = Math.max(4, v.length - 4);
    let s = headerTime({ text: v.slice(0, n), start: t.start + 2 }, new Date(c.base.utc), zone);
    if (v.length > n) s = absolute(s, { text: 'DH' + v.slice(n), start: t.start + n }, zone);
    return { created: new Date(s.utc).toISOString() };
  }
  fail(t, `Invalid ${text.slice(0, 2)} control for .${format}.`);
}

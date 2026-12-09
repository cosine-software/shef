import type { Reading } from './analyze';
import { elements } from './shef/elements';

export type UnitMode = 'reported' | 'metric' | 'customary';

// NWS SHEF Table 1 unit pairs (not just source units: e.g. in → mm or cm).
// KAC, KAF and KCFS are thousands; MCM is *millions* of cubic metres.
const scale: Readonly<Record<string, number>> = {
  'ft:m': 0.3048, 'kft:m': 304.8, 'kft:km': 0.3048, 'mi:km': 1.609344,
  'in:mm': 25.4, 'in:cm': 2.54, 'in/day:mm/day': 25.4,
  'kcfs:m³/s': 28.316846592, 'kac:km²': 4.0468564224, 'kaf:million m³': 1.23348183754752,
  'mph:kph': 1.609344, 'mi/hr:m/sec': 0.44704, 'mph:m/s': 0.44704, 'ft/sec:m/sec': 0.3048,
  'in-hg:kpa': 3.386389, 'in-hg:mm-hg': 25.4, 'grams/ft3:grams/m3': 1 / 0.3048 ** 3,
  'in swe/in snow:cm swe/cm snow': 1, 'ppm:mg/l': 1, 'ppb:ug/l': 1,
};
const temperatureDifferences = new Set(['TC', 'TF', 'TH', 'TJ']); // degree days and departures, not absolute temperatures

/** Project a decoded value for display/export. Keep the original Reading and its source spans intact. */
export function measurement(r: Reading, mode: UnitMode) {
  const reported = { value: r.value, unit: r.unit, seriesUnit: r.reportedUnit };
  if (mode === 'reported') return reported;
  const pe = r.code.slice(0, 2), spec = elements[pe];
  if (!spec) return reported;
  const [, english, metric] = spec;
  const toMetric = mode === 'metric';
  const from = toMetric ? english : metric, to = toMetric ? metric : english;
  if (!from || !to || from === to || r.reportedUnit !== from) return reported;
  const temperature = english === '°F' && metric === '°C';
  const factor = temperature ? 5 / 9 : scale[`${english}:${metric}`];
  if (factor === undefined) return reported; // Never relabel an unknown unit.
  if (r.value === 'Missing') return { value: r.value, unit: '', seriesUnit: to };
  const offset = temperature && !temperatureDifferences.has(pe) ? 32 : 0;
  const n = Number(r.value);
  const converted = toMetric ? (n - offset) * factor : n / factor + offset;
  if (!Number.isFinite(converted)) return reported;
  const value = factor === 1 ? r.value : String(Number(converted.toPrecision(8)));
  return { value, unit: to, seriesUnit: to };
}

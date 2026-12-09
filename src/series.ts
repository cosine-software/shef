import type { Reading } from './analyze';

export type Sample = { reading: Reading; instant: number; value: number | null };
export type Series = { key: string; name: string; unit: string; samples: Sample[] };

/** Only compare scalar measurements of the same kind, duration and unit. */
export function chartSeries(readings: Reading[]): Series[] {
  const groups = new Map<string, Series>();
  for (const r of readings) {
    const unit = r.reportedUnit;
    // Unitless codes include categorical reports and packed vectors; hr.min is not decimal hours.
    if (!unit || unit === 'hr.min') continue;
    const instant = Date.parse(r.utc);
    if (!Number.isFinite(instant)) continue;
    const value = Number(r.value);
    const run = r.parameter[3] === 'F' ? r.created : undefined;
    const key = JSON.stringify([r.station, r.parameter, r.duration, unit, run]);
    let group = groups.get(key);
    if (!group) {
      const name = [r.station, r.label, r.parameter, r.duration, unit, run].filter(Boolean).join(' · ');
      group = { key, name, unit, samples: [] };
      groups.set(key, group);
    }
    group.samples.push({ reading: r, instant, value: Number.isFinite(value) ? value : null });
  }
  const result = [];
  for (const group of groups.values()) {
    const first = group.samples.find(p => p.value !== null);
    if (!first || !group.samples.some(p => p.value !== null && p.instant !== first.instant)) continue;
    group.samples.sort((a, b) => a.instant - b.instant);
    result.push(group);
  }
  return result;
}

/** Never interpolate across reported missing values, skipped .E slots or duplicate times. */
export function connected(a: Sample | undefined, b: Sample) {
  if (!a || a.value === null || b.value === null || a.instant === b.instant) return false;
  const left = a.reading.seriesSlot, right = b.reading.seriesSlot;
  return !left || !right || left.message !== right.message || Math.abs(left.index - right.index) === 1;
}

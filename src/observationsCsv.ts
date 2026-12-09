import type { Reading } from './analyze';
import { decodeCoordinates } from './location';

import { measurement, type UnitMode } from './measurement';

const columns = ['station', 'latitude', 'longitude', 'date', 'time', 'zone', 'utc', 'code', 'parameter', 'label',
  'value', 'unit', 'qualifier', 'revised', 'duration', 'created', 'messageSource', 'comment'] as const;

function cell(value: string | number | boolean | undefined): string {
  const text = String(value ?? '');
  return /[,"\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function observationsCsv(readings: readonly Reading[], mode: UnitMode = 'reported'): string {
  const lines = [columns.join(',')];
  for (const r of readings) {
    const location = decodeCoordinates(r.station);
    // Retained comments are free text. Don't let a spreadsheet evaluate one as a formula.
    const comment = r.comment && /^(?:[\t\r\n]|\s*[=+@-])/.test(r.comment) ? "'" + r.comment : r.comment;
    const { value, unit } = measurement(r, mode);
    const row = { ...r, value, unit, latitude: location?.latitude, longitude: location?.longitude, comment };
    lines.push(columns.map(key => cell(row[key])).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

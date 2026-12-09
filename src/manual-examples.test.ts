import { expect, it } from 'vitest';
import { analyzeShef } from './analyze';
import manifest from './test/manual/index.json';

const sources = import.meta.glob('./test/manual/*.shef', { eager: true, query: '?raw', import: 'default' }) as Record<string, string>;
const fixture = (id: string) => sources[`./test/manual/${id}.shef`]!;

// Pin the decoding date, not the machine clock. Short dates in archived SHEF
// are relative to the original decoding date (§4.1.4).
const reference = new Date('2026-07-15T00:00:00Z');

it.each(['\n', '\r\n', '\r'])('decodes §7.1.2 Example 2 with line ending %j', eol => {
  const source = fixture('7.1.2-2').trimEnd().split('\n').map(line => line + ' ').join(eol);
  const { readings, findings } = analyzeShef(source, reference);
  expect(findings).toEqual([]);
  // Expected readings from the manual's line-by-line explanation, not the parser table.
  expect(readings.map(r => [r.station, r.code, r.label, r.value, r.unit])).toEqual([
    ['AMIT2', 'HP', 'Pool elevation', '1099.21', 'ft'],
    ['AMIT2', 'QS', 'Spillway discharge', '2.33', 'kcfs'],
    ['AMIT2', 'LA', 'Lake surface area', '50.75', 'kac'],
    ['AMIT2', 'LS', 'Lake storage', '2353.73', 'kaf'],
    ['DLRT2', 'HG', 'River stage', '2.41', 'ft'],
    ['DLRT2', 'HI', 'River trend indicator', '1', ''],
    ['EPPT2', 'HG', 'River stage', '3.70', 'ft'],
    ['EPPT2', 'QR', 'River discharge', '2.85', 'kcfs'],
  ]);
  for (const r of readings) {
    expect([r.date, r.time]).toEqual(['1985-03-05', '12:00']);
    expect(source.slice(r.start, r.end)).toBe(`${r.code} ${r.value}`);
  }
});

it('decodes §5.4.1 Example 2 without a zone or leading slash', () => {
  const { readings, findings } = analyzeShef('.A CSAT2 0309 DH12/HG 10.25', reference);
  expect(findings).toEqual([]);
  expect(readings).toMatchObject([{ station: 'CSAT2', date: '2026-03-09', time: '12:00', value: '10.25', unit: 'ft' }]);
});

// Every complete report in the manual, including non-numbered time-change and
// Table 22 examples. Each fixture is keyed to the printed section/example.
const printedErrors: Record<string, [string, string, number]> = {
  '7.1.2-3': ['O', '0', 22],
  '7.4.3-1': ['DD032701', 'DM032701', 11], // printed DD sets hour 27
  '7.4.6-1': ['A', '.A', 2], // missing dot in column one
};
it.each(manifest)('manual $id: decodes $count transmitted observations as printed', ({ id, count, sample }) => {
  const src = fixture(id);
  // The two DST examples use the pre-1987 last-Sunday dates (Oct 31/Apr 25, 1982).
  const ref = new Date(id.startsWith('5.2.6') ? '1982-07-01T12:00Z' : '1985-04-01T12:00Z');
  const { readings, findings } = analyzeShef(src, ref);
  const typo = printedErrors[id];
  if (typo) {
    expect(findings).toMatchObject([{ kind: 'error' }]);
    expect(src.slice(findings[0]!.start, findings[0]!.end)).toBe(id === '7.4.3-1' ? '27' : typo[0]);
  } else expect(findings).toEqual([]);
  expect(readings).toHaveLength(count);
  if (sample) expect(readings).toContainEqual(expect.objectContaining(sample));
  for (const r of readings) expect(src.slice(r.start, r.end).trim()).not.toBe('');
});
it.each(Object.keys(printedErrors))('decodes the corrected version of manual %s', id => {
  const [before, after, count] = printedErrors[id]!;
  const src = id === '7.1.2-3' ? fixture(id).replace(/\bO\b|(?<=DH)O/g, '0') : fixture(id).replace(before, after);
  const result = analyzeShef(src, reference);
  expect(result.findings).toEqual([]);
  expect(result.readings).toHaveLength(count);
});

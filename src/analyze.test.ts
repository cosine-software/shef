import { describe, expect, it } from 'vitest';
import { analyzeShef } from './analyze';
const line = (body: string) => `.A TEST1 20260715 Z ${body}`;

describe('SHEF observation profile', () => {
  it('tracks time and unit changes without modifying source', () => {
    const src = line('hg 3.42/DH1230/DUS/TA 22.0/DUE/DH13/TA 72');
    const { readings, findings } = analyzeShef(src);
    expect(findings).toEqual([]);
    expect(readings.map(r => [r.time, r.value, r.unit, src.slice(r.start, r.end)])).toEqual([
      ['12:00', '3.42', 'ft', 'hg 3.42'], ['12:30', '22.0', '°C', 'TA 22.0'], ['13:00', '72', '°F', 'TA 72'],
    ]);
  });
  it('maps minute diagnostics to the original line and columns across CRLF', () => {
    const src = line('HG 5') + '\r\n' + line('DH1260/HG 4');
    const { readings, findings: [f] } = analyzeShef(src);
    expect(readings).toHaveLength(1);
    expect(f).toMatchObject({ kind: 'error', line: 2, column: 25 });
    expect(src.slice(f!.start, f!.end)).toBe('60');
  });
  it.each(['.B TEST1 20260715 Z', '.A1 HG 5', line('HG 3/DQF/TA 72'), line('HG 3/DUS/HGIRZZZ 4'), line('HG 2 :note:')])('withholds preview for unsupported syntax: %s', src => {
    expect(analyzeShef(src)).toMatchObject({ readings: [], findings: [{ kind: 'scope' }] });
  });
  it.each(['M','mm','+','-','-9999.00'])('distinguishes missing code %s from a measurement', v => {
    expect(analyzeShef(line('HG ' + v)).readings[0]).toMatchObject({ value: 'Missing', unit: '' });
  });
  it('rejects an impossible date and accepts leap day', () => {
    expect(analyzeShef('.A R_1 20230229 Z HG 1').findings[0]?.kind).toBe('error');
    expect(analyzeShef('.a r_1 20240229 z hg 1').findings).toEqual([]);
  });
  it('does not silently resolve a short date or local time zone', () => {
    for (const src of ['.A TEST1 260715 Z HG 1', '.A TEST1 20260715 E HG 1']) expect(analyzeShef(src).findings[0]?.kind).toBe('scope');
  });
  it('requires at least one measurement and does not carry controls into the next report', () => {
    const src = [line('DH24'), line('DUS/TA M'), line('TA 0')].join('\n');
    const { findings, readings } = analyzeShef(src);
    expect(findings[0]?.kind).toBe('error'); expect(readings[1]).toMatchObject({ time: '12:00', unit: '°F', value: '0' });
  });
});

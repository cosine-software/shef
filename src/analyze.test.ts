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
  it.each(['M','mm','+','-','-9999.00'])('distinguishes missing code %s from a measurement', v => {
    expect(analyzeShef(line('HG ' + v)).readings[0]).toMatchObject({ value: 'Missing', unit: '' });
  });
  it('rejects an impossible date and accepts leap day', () => {
    expect(analyzeShef('.A R_1 20230229 Z HG 1').findings[0]?.kind).toBe('error');
    expect(analyzeShef('.a r_1 20240229 z hg 1').findings).toEqual([]);
  });
  it('requires at least one measurement and does not carry controls into the next report', () => {
    const src = [line('DH24'), line('DUS/TA M'), line('TA 0')].join('\n');
    const { findings, readings } = analyzeShef(src);
    expect(findings[0]?.kind).toBe('error'); expect(readings[1]).toMatchObject({ time: '12:00', unit: '°F', value: '0' });
  });
});

// §4.1.4: all date-window assertions use a fixed UTC reference date.
describe('positional dates', () => {
  it.each([
    ['1997-12-27', '351212', '1935-12-12'], // manual example
    ['2000-01-11', '1212', '1999-12-12'], // manual example
    ['2025-12-27', '0103', '2026-01-03'],
    ['2026-07-15', '360715', '2036-07-15'], // exactly ten years ahead
    ['2026-07-15', '360716', '1936-07-16'], // just outside the future window
    ['1997-12-27', '000229', '2000-02-29'], // forward across a century
    ['2023-12-31', '0229', '2024-02-29'],
    ['2026-07-15', '17000101', '1700-01-01'],
    ['2026-07-15', '21991231', '2199-12-31'],
  ])('at %s resolves %s to %s', (ref, token, date) => {
    const result = analyzeShef(`.A ABC ${token} HG 1`, new Date(ref + 'T00:00:00Z'));
    expect(result).toMatchObject({ findings: [], readings: [{ date, time: '12:00' }] });
  });
  it.each(['0230', '0229', '850431', '000000', '19000229', '20260010', '20261200', '20261301', '16991231', '22000101', '2026011', '85O305'])('rejects invalid date %s at the date token', token => {
    const src = `.A ABC ${token} /HG 3`;
    const { findings, readings } = analyzeShef(src, new Date('2026-01-11T12:00:00Z'));
    expect(readings).toEqual([]);
    expect(findings).toMatchObject([{ kind: 'error', line: 1, column: 8 }]);
    expect(src.slice(findings[0]!.start, findings[0]!.end)).toBe(token);
  });
});

describe('field and report boundaries', () => {
  it.each(['HG 2', '/HG 2', 'Z HG 2', 'Z / HG 2', 'z   /hg   2  '])('allows first field %s', body => {
    const src = `.a   t_1   19850305   ${body}`;
    const result = analyzeShef(src);
    expect(result).toMatchObject({ findings: [], readings: [{ station: 'T_1', code: 'HG', value: '2' }] });
    const [r] = result.readings;
    expect(src.slice(r!.start, r!.end)).toMatch(/^hg +2$/i);
  });
  it.each(['AB', 'ABCDEFGHI', 'BAD-ID'])('points to invalid station %s', id => {
    const src = `.A  ${id} 19850305 /HG 2`;
    expect(analyzeShef(src)).toMatchObject({ readings: [], findings: [{ kind: 'error', start: 4, end: 4 + id.length }] });
  });
  it.each(['.A', '.A ABC', '.A ABC 19850305', '.A ABC 19850305 Z /', ' .A ABC 19850305 HG 1'])('rejects incomplete or misplaced report: %s', src => {
    expect(analyzeShef(src)).toMatchObject({ readings: [], findings: [{ kind: 'error' }] });
  });
  it('isolates bad lines, preserves repeated readings, and counts blank lines in spans', () => {
    const src = [line('hg 3/hg 3'), '', line('/DUS/DH25/HI 1'), line('/TA +0')].join('\r\n');
    const { findings, readings } = analyzeShef(src);
    expect(findings).toMatchObject([{ kind: 'error', line: 3, column: 28 }]);
    expect(src.slice(findings[0]!.start, findings[0]!.end)).toBe('25');
    expect(readings.map(r => [r.value, r.unit, r.time])).toEqual([['3', 'ft', '12:00'], ['3', 'ft', '12:00'], ['+0', '°F', '12:00']]);
    expect(readings.map(r => r.start)).toEqual([src.indexOf('hg 3'), src.lastIndexOf('hg 3'), src.lastIndexOf('TA')]);
  });
});

describe('observation controls and values', () => {
  it.each(['DH00', 'DH2359', 'DH235959', 'DH24', 'DH240000'])('accepts valid boundary %s', dh => {
    const result = analyzeShef(line(`${dh}/HG 1`));
    const time = { DH00: '00:00', DH2359: '23:59', DH235959: '23:59:59', DH24: '24:00', DH240000: '24:00:00' }[dh];
    expect(result).toMatchObject({ findings: [], readings: [{ time }] });
  });
  it.each([
    ['DH2500', '25'], ['DH2360', '60'], ['DH123060', '60'], ['DH2401', 'DH2401'], ['DH240001', 'DH240001'],
    ['DH1', 'DH1'], ['DH123', 'DH123'], ['DUX', 'DUX'], ['HI 8', '8'], ['HI 1.5', '1.5'], ['TA 1.2.3', '1.2.3'],
  ])('rejects %s without leaking partial readings and selects %s', (field, selection) => {
    const src = line(`HG 2/${field}/TA 3`);
    const { readings, findings } = analyzeShef(src);
    expect(readings).toEqual([]);
    expect(findings).toMatchObject([{ kind: 'error' }]);
    expect(src.slice(findings[0]!.start, findings[0]!.end)).toBe(selection);
  });
  it('assigns Table 1 SI units without changing the encoded numbers', () => {
    const result = analyzeShef(line('dus/HP +.50/QS 1./LA 0/LS 002/HI 7/HG -1.2/TA -000.1/QR 5/due/QR 5'));
    expect(result.findings).toEqual([]);
    expect(result.readings.map(r => [r.value, r.unit])).toEqual([
      ['+.50', 'm'], ['1.', 'm³/s'], ['0', 'km²'], ['002', 'million m³'], ['7', ''], ['-1.2', 'm'], ['-000.1', '°C'], ['5', 'm³/s'], ['5', 'kcfs'],
    ]);
  });
  it('reports a missing value at its insertion point, rather than decoding Missing', () => {
    const src = line('HG 2/QR/TA 7');
    expect(analyzeShef(src)).toMatchObject({ readings: [], findings: [{ kind: 'error', start: src.indexOf('/TA'), end: src.indexOf('/TA') }] });
  });
});

import { describe, expect, it } from 'vitest';
import { analyzeShef } from './analyze';

const decode = (source: string) => analyzeShef(source, new Date('1985-04-01T12:00Z'));

describe('.B column alignment and metadata', () => {
  it('distinguishes null slots, omitted trailing slots, missing values and a row-local override', () => {
    const source = ['.BR SRC 850305 C DH08/HG', '.B1 DRH+12/HG/DUS/TA',
      'AAA 1/2E/MM, BBB DH0832//3.0/4', 'CCC /5, DDD -9999//', '.END'].join('\r\n');
    const { readings, findings } = decode(source);
    expect(findings).toEqual([]);
    expect(readings.map(r => [r.station, r.code, r.time, r.value, r.unit, r.qualifier, source.slice(r.start, r.end)])).toEqual([
      ['AAA', 'HG', '08:00', '1', 'ft', 'Z', '1'], ['AAA', 'HG', '20:00', '2', 'ft', 'E', '2E'],
      ['AAA', 'TA', '20:00', 'Missing', '', 'Z', 'MM'], ['BBB', 'HG', '20:32', '3.0', 'ft', 'Z', '3.0'],
      ['BBB', 'TA', '20:32', '4', '°C', 'Z', '4'], ['CCC', 'HG', '20:00', '5', 'ft', 'Z', '5'],
      ['DDD', 'HG', '08:00', 'Missing', '', 'Z', '-9999'],
    ]);
    expect(readings.every(r => r.revised && r.messageSource === 'SRC' && r.zone === 'C')).toBe(true);
  });
  it('decodes rows with internal and retained comments without splitting embedded punctuation', () => {
    const src = `.B TOP 0101 /HG/PP\n:Town: ABC :gauge: 2.3 'ice: /, "ok"'/T :note, DDD 70/50\n.END`;
    const { readings, findings } = decode(src);
    expect(findings).toEqual([]);
    expect(readings).toMatchObject([{ station: 'ABC', code: 'HG', value: '2.3', comment: 'ice: /, "ok"' },
      { station: 'ABC', code: 'PP', value: '0.001', unit: 'in' }]);
    expect(readings.map(r => src.slice(r.start, r.end))).toEqual(['2.3', 'T']);
  });
  it('does not post .B header values or fabricate missing readings for nulls', () => {
    expect(decode('.B TOP 0101 /HG/HI/TA\nSTA ///\n.END')).toEqual({ readings: [], findings: [] });
  });
});

describe('.E series and continuation boundaries', () => {
  it('advances across midnight and nulls, emits qualified missing readings, and preserves revision flags', () => {
    const src = '.ER STA 20240228 Z DH23/HG/DIH1/1/\n.E1 /ME/-/4';
    const { findings, readings } = decode(src);
    expect(findings).toEqual([]);
    expect(readings.map(r => [r.date, r.time, r.value, r.qualifier])).toEqual([
      ['2024-02-28','23:00','1','Z'], ['2024-02-29','01:00','Missing','E'],
      ['2024-02-29','02:00','Missing','Z'], ['2024-02-29','03:00','4','Z'],
    ]);
    expect(readings.every(r => r.revised && r.parameter === 'HGIRZZZ')).toBe(true);
  });
  it('uses calendar month ends rather than fixed 30-day intervals', () => {
    const result = decode('.E STA 20240131 Z DH12/PPM/DIE1/4./3./2./1.');
    expect(result.findings).toEqual([]);
    expect(result.readings.map(r => r.date)).toEqual(['2024-01-31','2024-02-29','2024-03-31','2024-04-30']);
  });
});

it.each([
  ['.B SRC 0101 /HG\nABC 11', '.B'], ['.B SRC 0101 /HG\nABC 1/2\n.END', '2'],
  ['.B SRC 0101 /HG\nAA 2\n.END','AA'], ['.B SRC 0101 /HG\nABC 2\n.B1 TA\n.END','.B1'],
  ['.B SRC 0101 /QQ\nABC 0\n.END','QQ'], ['.END','.END'], ['.A1 HG 7','.A1'],
  ['.E STA 0101 /HG/DIH1/2\n.E2 3','.E2'], ['.E STA 0101 /HG/6','6'], ['.E STA 0101 /HG/DIH1/2/TA','TA'],
  ['.E STA 0101 /HG/DIH0/1','DIH0'], ['.E STA 0101 /PPM/DIE1/2.','DIE1'], ['.A STA 0101 /DIH1/HG 1','DIH1'],
  ['.A STA 0101 /PPV 2','PPV 2'], ['.A STA 0101 /HY 2','HY 2'], ['.A STA 0101 /TA T','T'],
  ['.A STA 0101 /TA 5O','5O'], ['.A STA 0101 /HGIRZZO 1','HGIRZZO'], ['.A STA 0101 /HGBBZZZ 1','HGBBZZZ'],
  ['.A STA 0101 /DJ1985366/HG 0','DJ1985366'], ['.A STA 0101 /DC023112/HG 0','0231'],
])('diagnoses bad message %s, selects %s and resumes at the next header', (bad, selected) => {
  const src = bad + '\r\n.A GOOD 850305 Z TA 0';
  const { findings, readings } = decode(src);
  expect(readings).toMatchObject([{ station: 'GOOD', time: '12:00', value: '0', unit: '°F' }]);
  expect(findings).toHaveLength(1);
  const f = findings[0]!;
  expect(f.kind).toBe(selected === 'QQ' ? 'scope' : 'error');
  expect(src.slice(f.start, f.end)).toBe(selected);
  expect(src.split('\n')[f.line - 1]!.slice(f.column - 1, f.column - 1 + selected.length)).toBe(selected);
});

it('preserves creation, variable duration, qualifier and reported/UTC time on individual readings', () => {
  const src = '.A BASIN 19850301 ES /DH07/DC022818/DVH72/DQE/PPVF 20/PP MZ/DUS/PP 20/DUE/PP T';
  const { findings, readings } = decode(src);
  expect(findings).toEqual([]);
  expect(readings.map(r => [r.code, r.value, r.unit, r.qualifier, r.duration])).toEqual([
    ['PPVF','0.2','in','E','H72'], ['PP','Missing','','Z',undefined], ['PP','20','mm','E',undefined], ['PP','0.001','in','E',undefined],
  ]);
  expect(readings[0]).toMatchObject({ parameter: 'PPVFZZZ', zone: 'ES', time: '07:00', utc: '1985-03-01T12:00:00.000Z', created: '1985-02-28T23:00:00.000Z' });
});

it('does not consume an observation as a two-letter time zone', () => {
  expect(decode('.A STA 0101 LS 1.5/SD M')).toMatchObject({ findings: [], readings: [{ code: 'LS', zone: 'Z' }, { code: 'SD', value: 'Missing' }] });
  expect(decode('.A STA 0101 LS /HG 1')).toMatchObject({ findings: [], readings: [{ code: 'HG', zone: 'LS', time: '24:00' }] });
});

it('reports a missing forecast creation date without discarding the forecast (§4.4.2)', () => {
  const src = '.A STA 0101 /HGIF 5';
  const { readings, findings } = decode(src);
  expect(readings).toMatchObject([{ parameter: 'HGIFZZZ', value: '5' }]);
  expect(findings).toMatchObject([{ kind: 'warning', start: src.indexOf('HGIF') }]);
});

it('enforces the record length in bytes, including comments, and the consecutive blank limit', () => {
  const prefix = '.A STA 0101 /HG 1:';
  const src = prefix + 'a'.repeat(1000 - prefix.length);
  expect(decode(src).findings).toEqual([]);
  expect(decode(src.slice(0, -1) + 'é')).toMatchObject({ readings: [], findings: [{ kind: 'error' }] });
  expect(decode('.A STA' + ' '.repeat(50) + '0101 /HG 1').findings).toEqual([]);
  expect(decode('.A STA' + ' '.repeat(51) + '0101 /HG 1')).toMatchObject({ readings: [], findings: [{ kind: 'error', start: 6, end: 57 }] });
});

it('terminates retained comments at 15 blanks and warns on truncation at 80 characters', () => {
  const comment = 'x'.repeat(81);
  const src = `.A STA 0101 /HG 1 '${comment}${' '.repeat(15)}/TA 32`;
  expect(decode(src)).toMatchObject({ readings: [{ code: 'HG', comment: 'x'.repeat(80) }, { code: 'TA', value: '32' }], findings: [{ kind: 'warning' }] });
});

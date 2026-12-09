import { expect, it } from 'vitest';
import { analyzeShef } from './analyze';
import { measurement } from './measurement';
import { chartSeries, connected } from './series';
import { observationsCsv } from './observationsCsv';

it.each([
  ['HG 1', '0.3048', 'm'], ['HZ 1', '0.3048', 'km'], ['SL 1', '304.8', 'm'],
  ['TA 32', '0', '°C'], ['TX 68', '20', '°C'], ['TA -40', '-40', '°C'], ['TJ -18', '-10', '°C'], ['TH 18', '10', '°C'],
  ['PP 12', '3.048', 'mm'], ['PC T', '0.0254', 'mm'], ['SD 1', '2.54', 'cm'], ['ER 2', '50.8', 'mm/day'],
  ['QS 1', '28.316847', 'm³/s'], ['LA 1', '4.0468564', 'km²'], ['LS 1', '1.2334818', 'million m³'],
  ['QF 10', '16.09344', 'kph'], ['US 10', '4.4704', 'm/sec'], ['PA 1', '3.386389', 'kpa'], ['WG 1', '25.4', 'mm-hg'],
  ['SS .75', '.75', 'cm swe/cm snow'], ['DUS/HG 1.230', '1.230', 'm'], ['DUS/TA -3.5', '-3.5', '°C'],
  ['HG M', 'Missing', ''], ['HI 1', '1', ''], ['TB 6.065', '6.065', ''], ['AG 30', '30', '%'],
])('displays %s as %s %s without changing the reading', (field, value, unit) => {
  const { readings, findings } = analyzeShef(`.A ABC 20260101 Z ${field}`);
  expect(findings).toEqual([]);
  const original = Object.freeze(readings[0]!);
  expect(measurement(original, 'metric')).toMatchObject({ value, unit });
  expect(measurement(original, 'reported')).toMatchObject({ value: original.value, unit: original.unit });
});

it('combines compatible DUE and DUS measurements in metric with correct gaps and CSV units', () => {
  const src = '.E ABC 20260101 Z HG/DIH1/1/M/DUS/1.50/DUE/2';
  const { readings } = analyzeShef(src);
  const series = chartSeries(readings, 'metric');
  expect(series).toHaveLength(1);
  expect(series[0]!.unit).toBe('m');
  const samples = series[0]!.samples;
  expect(samples.map(s => s.value)).toEqual([0.3048,null,1.5,0.6096]);
  expect(samples.map((p, i) => connected(samples[i - 1], p))).toEqual([false,false,false,true]);
  expect(observationsCsv(readings, 'metric')).toContain(',0.3048,m,Z,');
  expect(observationsCsv(readings)).toContain(',1,ft,Z,');
  expect(src.slice(samples[0]!.reading.start, samples[0]!.reading.end)).toBe('1');
});

it.each([
  ['DUS/HG 1', '3.2808399', 'ft'], ['DUS/HG 0.3048', '1', 'ft'], ['DUS/TA 0', '32', '°F'],
  ['DUS/TX 20', '68', '°F'], ['DUS/TA -40', '-40', '°F'], ['DUS/TJ -10', '-18', '°F'], ['DUS/TH 10', '18', '°F'],
  ['DUS/PP 25.4', '1', 'in'], ['DUS/PC T', '0.001', 'in'], ['DUS/SD 2.54', '1', 'in'],
  ['DUS/QS 28.316846592', '1', 'kcfs'], ['DUS/LA 4.0468564224', '1', 'kac'], ['DUS/LS 1.23348183754752', '1', 'kaf'],
  ['DUS/SS .75', '.75', 'in swe/in snow'], ['HG 1.230', '1.230', 'ft'], ['DUS/HI 1', '1', ''], ['DUS/HG M', 'Missing', ''],
])('displays %s as %s %s in U.S. customary mode', (field, value, unit) => {
  const { readings, findings } = analyzeShef(`.A ABC 20260101 Z ${field}`);
  expect(findings).toEqual([]);
  expect(measurement(Object.freeze(readings[0]!), 'customary')).toMatchObject({ value, unit });
});

it('groups metric and customary stage readings and preserves the missing slot in customary mode', () => {
  const { readings } = analyzeShef('.E ABC 20260101 Z HG/DIH1/1.00/DUS/M/0.6096');
  const series = chartSeries(readings, 'customary');
  expect(series).toHaveLength(1);
  expect(series[0]!.unit).toBe('ft');
  expect(series[0]!.samples.map(s => s.value)).toEqual([1,null,2]);
  expect(observationsCsv(readings, 'customary')).toContain(',2,ft,Z,');
  expect(observationsCsv(readings)).toContain(',0.6096,m,Z,');
});

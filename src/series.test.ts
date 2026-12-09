import { expect, it } from 'vitest';
import { analyzeShef } from './analyze';
import { chartSeries, connected } from './series';
import { stationCoordinates } from './location';

it('groups by station, full parameter and reported unit, not just PE', () => {
  const src = ['.A STA 20260101 Z HG 1/HGIRG 2/DUS/HG 3/DH13/HG 4/DUE/HGIRG 5/HG 6', '.A STB 20260101 Z HG 7/DH13/HG 8'].join('\n');
  const { readings, findings } = analyzeShef(src);
  expect(findings).toEqual([]);
  expect(chartSeries(readings).map(s => [s.unit, s.samples.map(p => p.value)])).toEqual([
    ['ft', [1,6]], ['ft', [2,5]], ['m', [3,4]], ['ft', [7,8]],
  ]);
});
it('places descending series in chronological order without joining missing or null slots', () => {
  const src = '.E STA 20260101 Z DH05/DUS/HG/DIH-1/4//2/M/0/-1';
  const s = chartSeries(analyzeShef(src).readings)[0]!;
  expect(s.samples.map(p => p.value)).toEqual([-1,0,null,2,4]);
  expect(s.samples.map((p, i) => connected(s.samples[i-1], p))).toEqual([false,true,false,false,false]);
  expect(s.unit).toBe('m');
});
it.each(['.A STA 20260101 Z HG 1/HG 2', '.A STA 20260101 Z HI 1/DH13/HI 2', '.E STA 20260101 Z HG/DIH1/M/1/M'])('does not chart a non-series: %s', source => {
  expect(chartSeries(analyzeShef(source).readings)).toEqual([]);
});
it('uses UTC instants, not reported wall times, for mixed-zone observations', () => {
  const src = '.A STA 20260101 ES DH07/HG 2\n.A STA 20260101 Z DH10/HG 1';
  expect(chartSeries(analyzeShef(src).readings)[0]!.samples.map(p => p.value)).toEqual([1,2]);
});
it.each([['X3230986','32.3° N, 98.6° W'],['y0001800','0.0° N, 180.0° E'],['W9000000','90.0° S, 0.0° W'],['Z3080995','30.8° S, 99.5° E'], ['AMIT2',undefined], ['X9991810',undefined], ['X1234',undefined]])('interprets station %s as %s', (id, location) => expect(stationCoordinates(id!)).toBe(location));

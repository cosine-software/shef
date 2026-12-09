import { describe, expect, it } from 'vitest';
import { analyzeShef } from './analyze';
import { decodeCoordinates } from './location';
import { stationCoverage, stationBounds } from './stationMap';
import { chartSeries } from './series';
import starter from './examples/great-lakes.shef?raw';

describe('station map', () => {
  it('maps only coordinate IDs from decoded observations and groups repeated visits', () => {
    const { readings } = analyzeShef('.A X3230986 19850102 HG 4\n.A X3230986 19850101 HG 2\n.A AMIT2 19850102 TA 61\n.A W9999999 19850102 TA 70');
    expect(stationCoverage(readings)).toMatchObject({ total: 3, sites: [{ id: 'X3230986', latitude: 32.3, longitude: -98.6, count: 2, latest: { value: '4' } }] });
  });
  it.each([
    { ids: ['Y0051799', 'X0051799'], expected: [[179.9, 0.5], [180.1, 0.5]] },
    { ids: ['X4170835', 'X4290789'], expected: [[-83.5, 41.7], [-78.9, 42.9]] },
    { ids: ['W0000000'], expected: [[-0, -0], [-0, -0]] },
  ])('fits bounds to $ids using the shortest longitude arc', ({ ids, expected }) => {
    expect(stationBounds(ids.map(id => decodeCoordinates(id)!))).toEqual(expected);
  });
  it('opens a valid mixed-format demo with locations and complete hourly trends', () => {
    const { findings, readings } = analyzeShef(starter);
    expect(findings).toEqual([]);
    const { total, sites } = stationCoverage(readings);
    expect(total).toBe(4); expect(sites).toHaveLength(3);
    const trends = chartSeries(readings);
    expect(trends).toHaveLength(2);
    const western = trends.find(s => s.samples[0]!.reading.station === 'X4170835')!;
    expect(western.samples.map(s => s.value)).toEqual([1.98,2.01,2.04,2.08,2.14,2.36,2.51,2.62,2.49]);
    expect(western.samples.every((s, i) => s.instant === western.samples[0]!.instant + i * 3600000)).toBe(true);
  });
});

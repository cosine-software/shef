import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { analyzeShef } from './analyze';
import { StationMap } from './StationMap';
import { stationCoverage } from './stationMap';

// Exercise the actual asynchronous loading/error path, without requiring
// WebGL or contacting the tile provider in the offline test suite.
const attempted = vi.hoisted(() => vi.fn());
vi.mock('maplibre-gl', () => ({ Map: class { constructor() { attempted(); throw new Error('No WebGL context'); } } }));

it('starts the map automatically and preserves the inspector if the renderer fails', async () => {
  const coverage = stationCoverage(analyzeShef('.A X4170835 20260715 Z HG 2.14').readings);
  const select = vi.fn();
  render(<StationMap {...coverage} select={select}/>);
  const map = within(screen.getByRole('region', { name: 'Station map' }));
  expect(map.queryByRole('combobox', { name: 'Basemap' })).toBeNull();
  expect(await map.findByRole('alert')).toHaveTextContent('The station map could not load');
  expect(attempted).toHaveBeenCalledOnce();
  fireEvent.click(map.getByRole('button', { name: 'Retry map' }));
  await map.findByRole('alert');
  expect(attempted).toHaveBeenCalledTimes(2);
  fireEvent.click(map.getByRole('button', { name: 'Locate reading in source' }));
  expect(select).toHaveBeenCalledWith(coverage.sites[0]!.latest.start, coverage.sites[0]!.latest.end);
});

it('keeps polar station details without starting a map outside the tile range', () => {
  attempted.mockClear();
  const coverage = stationCoverage(analyzeShef('.A W9000000 20260715 Z TA -31').readings);
  render(<StationMap {...coverage} select={() => {}}/>);
  expect(screen.getByText('These coordinates are outside the map’s latitude range.')).toBeVisible();
  expect(screen.getByText('90.0° S, 0.0° W')).toBeVisible();
  expect(screen.queryByRole('button', { name: 'World' })).toBeNull();
  expect(attempted).not.toHaveBeenCalled();
});

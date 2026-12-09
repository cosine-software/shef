import type { Ref } from 'react';
import type { Reading } from './analyze';
import { decodeCoordinates, type Coordinates } from './location';

export type Site = Coordinates & { id: string; count: number; latest: Reading };
export type StationCanvasHandle = { reveal: (site: Site) => void };
export type StationCanvasProps = { sites: Site[]; selected: string; onSelect: (id: string) => void; ref: Ref<StationCanvasHandle> };
export function stationCoverage(readings: Reading[]) {
  const stations = new Map<string, Site | undefined>();
  for (const r of readings) {
    if (!stations.has(r.station)) {
      const coords = decodeCoordinates(r.station);
      stations.set(r.station, coords && { ...coords, id: r.station, latest: r, count: 0 });
    }
    const site = stations.get(r.station);
    if (site) {
      site.count++;
      if (r.utc >= site.latest.utc) site.latest = r;
    }
  }
  return { total: stations.size, sites: Array.from(stations.values()).filter((s): s is Site => s !== undefined) };
}

export function withinTileRange(site: Coordinates) { return Math.abs(site.latitude) <= 85.0511; }

/** Shortest longitude arc covering the sites, including reports that cross ±180°. */
export function stationBounds(sites: Coordinates[]): [[number, number], [number, number]] {
  const longitudes = sites.map(site => site.longitude).sort((a, b) => a - b);
  let gap = -1, west = -180, east = 180, south = 90, north = -90;
  for (let i = 0; i < sites.length; i++) {
    const current = longitudes[i]!, next = longitudes[(i + 1) % sites.length]!;
    const distance = next - current + (i === sites.length - 1 ? 360 : 0);
    if (distance > gap) {
      gap = distance; west = next; east = current < west ? current + 360 : current;
    }
    south = Math.min(south, sites[i]!.latitude); north = Math.max(north, sites[i]!.latitude);
  }
  return [[west, south], [east, north]];
}

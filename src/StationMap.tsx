import { useCallback, useMemo, useRef, useState } from 'react';
import { Icon } from './Icon';
import { DetailedStationMap } from './DetailedStationMap';
import { withinTileRange, type Site, type StationCanvasHandle } from './stationMap';

import { measurement, type UnitMode } from './measurement';

type Props = { mode?: UnitMode; sites: Site[]; total: number; select: (start: number, end: number) => void };
export function StationMap({ sites, total, select, mode = 'reported' }: Props) {
  const [selected, setSelected] = useState('');
  const [failed, setFailed] = useState(false);
  const canvas = useRef<StationCanvasHandle>(null);
  const unavailable = useCallback(() => setFailed(true), []);
  const mapped = useMemo(() => sites.filter(withinTileRange), [sites]);
  const site = sites.find(s => s.id === selected) ?? mapped[0] ?? sites[0];
  if (!site) return null;
  const reading = site.latest;
  const { value, unit } = measurement(reading, mode);
  return <section className="panel station-map" aria-labelledby="map-title">
    <div className="ledger-head"><h2 id="map-title"><Icon name="pin"/>Station map</h2>
    </div>
    <p className="tile-note">Map tiles load from OpenFreeMap for the area you view. Report text stays local.</p>
    <div className="map-layout"><figure>
      {!mapped.length ? <p>These coordinates are outside the map’s latitude range.</p>
        : failed ? <div><p role="alert">The station map could not load. Check your connection and WebGL support.</p>
          <button onClick={() => setFailed(false)}>Retry map</button></div>
        : <DetailedStationMap ref={canvas} sites={mapped} selected={site.id} onSelect={setSelected} onUnavailable={unavailable}/>}
    </figure><div className="map-details">
      <label className="series-select">Mapped station<select value={site.id} onChange={e => {
        const next = sites.find(s => s.id === e.target.value)!;
        setSelected(next.id);
        if (withinTileRange(next)) canvas.current?.reveal(next);
      }}>
        {mapped.map((s, i) => <option key={s.id} value={s.id}>{i + 1} · {s.id}</option>)}
        {sites.filter(s => !withinTileRange(s)).map(s => <option key={s.id} value={s.id}>{s.id} · outside map range</option>)}
      </select></label>
      <p className="coords">{site.label}</p>
      <div className="map-report"><div className="eyebrow">Latest reading</div><b>{reading.label} · {value} {unit}</b>
        <small>{reading.date} · {reading.time} {reading.zone === 'Z' ? 'UTC' : reading.zone} · {reading.code}</small>
        <button onClick={() => select(reading.start, reading.end)}><Icon name="code"/>Locate reading in source</button></div>
      <p className="map-coverage">{mapped.length} of {total} stations have encoded coordinates within the map’s latitude range.</p>
    </div></div>
  </section>;
}

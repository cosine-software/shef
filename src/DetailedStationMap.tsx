import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { Map as GLMap, Marker } from 'maplibre-gl';
import { Icon } from './Icon';
import { stationBounds, type Site, type StationCanvasProps } from './stationMap';

const style = 'https://tiles.openfreemap.org/styles/liberty';
type Engine = { map: GLMap; Marker: typeof Marker };
function fitStations(map: GLMap, sites: Site[]) {
  map.fitBounds(stationBounds(sites), { padding: 40, maxZoom: 11, duration: 0 });
}

export function DetailedStationMap({ sites, selected, onSelect, ref, onUnavailable }: StationCanvasProps & { onUnavailable: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [loaded, setLoaded] = useState(false);
  const lastGeometry = useRef('');
  const buttons = useRef(new Map<string, HTMLButtonElement>());

  // Load the GL renderer only for reports with plottable stations.
  useEffect(() => {
    let cancelled = false, map: GLMap | undefined;
    const fail = () => { if (!cancelled) onUnavailable(); };
    Promise.all([import('maplibre-gl'), import('maplibre-gl/dist/maplibre-gl.css')]).then(([gl]) => {
      if (cancelled) return;
      map = new gl.Map({ container: host.current!, style, center: [0, 0], zoom: 0, maxPitch: 0, dragRotate: false,
        pitchWithRotate: false, touchPitch: false, attributionControl: { compact: true } });
      map.touchZoomRotate.disableRotation();
      map.getCanvas().setAttribute('aria-label', 'Detailed station map');
      map.addControl(new gl.NavigationControl({ showCompass: false }), 'bottom-right');
      map.on('error', fail);
      map.once('load', () => { if (!cancelled) setLoaded(true); });
      setEngine({ map, Marker: gl.Marker });
    }).catch(fail);
    return () => { cancelled = true; map?.remove(); };
  }, [onUnavailable]);

  useEffect(() => {
    if (!engine) return;
    const markers = sites.map((site, i) => {
      const button = document.createElement('button');
      button.className = 'detailed-map-pin'; button.type = 'button'; button.textContent = String(i + 1);
      button.title = `Inspect ${site.id} at ${site.label}`; button.setAttribute('aria-label', button.title);
      button.onclick = () => onSelect(site.id);
      buttons.current.set(site.id, button);
      return new engine.Marker({ element: button }).setLngLat([site.longitude, site.latitude]).addTo(engine.map);
    });
    const geometry = sites.map(s => s.id).join(',');
    if (geometry !== lastGeometry.current) { fitStations(engine.map, sites); lastGeometry.current = geometry; }
    const goHome = (e: KeyboardEvent) => { if (e.key === 'Home') { e.preventDefault(); fitStations(engine.map, sites); } };
    const canvas = engine.map.getCanvas();
    canvas.addEventListener('keydown', goHome);
    return () => { canvas.removeEventListener('keydown', goHome); markers.forEach(m => m.remove()); buttons.current.clear(); };
  }, [engine, sites, onSelect]);
  useEffect(() => { buttons.current.forEach((b, id) => b.setAttribute('aria-pressed', String(id === selected))); }, [engine, sites, selected]);
  useImperativeHandle(ref, () => ({ reveal(site) {
    const point: [number, number] = [site.longitude, site.latitude];
    if (engine && !engine.map.getBounds().contains(point)) engine.map.jumpTo({ center: point });
  } }), [engine]);

  return <>
    <div className="map-canvas">
      <div className="detailed-map" ref={host}/>
      <div className="map-views" role="group" aria-label="Map extent">
        <button disabled={!engine} onClick={() => engine && fitStations(engine.map, sites)}><Icon name="fit"/>Station area</button>
        <button disabled={!engine} onClick={() => engine?.map.jumpTo({ center: [0, 0], zoom: 0 })}><Icon name="globe"/>World</button>
      </div>
    </div>
    <figcaption>{!loaded && <span role="status">Loading detailed map… </span>}MapLibre GL JS · Tiles: <a href="https://openfreemap.org/">OpenFreeMap</a> · <a href="https://openmaptiles.org/">OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a></figcaption>
  </>;
}

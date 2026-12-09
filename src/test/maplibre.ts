// jsdom has no WebGL. Stub only the GL boundary; the real station map still owns
// marker DOM, selection, event listeners, bounds, and source navigation in tests.
import { vi } from 'vitest';
export const fitBounds = vi.fn(), jumpTo = vi.fn();
export class Map {
  canvas = document.createElement('canvas');
  touchZoomRotate = { disableRotation() {} };
  constructor(readonly options: { container: HTMLElement }) { options.container.append(this.canvas); }
  getCanvas() { return this.canvas; }
  getBounds() { return { contains: () => true }; }
  fitBounds = fitBounds;
  jumpTo = jumpTo;
  on() {}
  once(_event: 'load', fn: () => void) { fn(); }
  addControl() {}
  remove() { this.canvas.remove(); }
}
export class NavigationControl {}
export class Marker {
  constructor(readonly options: { element: HTMLElement }) {}
  setLngLat() { return this; }
  addTo(map: Map) { map.options.container.append(this.options.element); return this; }
  remove() { this.options.element.remove(); }
}

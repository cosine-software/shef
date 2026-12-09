export type Coordinates = { latitude: number; longitude: number; label: string };

/** SHEF §4.1.2 stranger station, tenths of degrees. Ordinary IDs need a catalog. */
export function decodeCoordinates(station: string): Coordinates | undefined {
  const match = /^([WXYZ])(\d{3})(\d{4})$/i.exec(station);
  if (!match) return;
  const quadrant = match[1]!.toUpperCase(), lat = +match[2]! / 10, lon = +match[3]! / 10;
  if (lat > 90 || lon > 180) return;
  const north = 'XY'.includes(quadrant), west = 'WX'.includes(quadrant);
  return { latitude: north ? lat : -lat, longitude: west ? -lon : lon,
    label: `${lat.toFixed(1)}° ${north ? 'N' : 'S'}, ${lon.toFixed(1)}° ${west ? 'W' : 'E'}` };
}
export function stationCoordinates(station: string) { return decodeCoordinates(station)?.label; }

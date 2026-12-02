import { fetchStationByUuid } from '../catalog/radio-browser-station.mjs';

export async function resolveStationStream(id, signal) {
  const station = await fetchStationByUuid(id, signal);
  return station?.url_resolved || station?.url || null;
}

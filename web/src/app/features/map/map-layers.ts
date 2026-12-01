export const FOCUS_ZOOM = 11;
export const LOCATION_ZOOM = 12;
/** Web Mercator's latitude limit; beyond it Leaflet shows an empty grey band. */
const MERCATOR_LATITUDE = 85.0511;
/** Vertical limits only: longitude keeps wrapping between world copies. */
export const WORLD_BOUNDS: [[number, number], [number, number]] = [
  [-MERCATOR_LATITUDE, -1e6],
  [MERCATOR_LATITUDE, 1e6],
];
/** Smallest zoom at which one world copy covers the whole map, without repeats or grey edges. */
export function worldZoom(width: number, height: number) {
  return Math.max(1, Math.ceil(Math.log2(Math.max(width, height, 256) / 256)));
}
export const MAP_LAYERS = [
  {
    id: 'standard',
    label: 'მარტივი',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
  },
  {
    id: 'satellite',
    label: 'სატელიტური',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
  },
  {
    id: 'terrain',
    label: 'terrain',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
  },
];

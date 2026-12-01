export interface ClusterItem {
  x: number;
  y: number;
  latitude: number;
  longitude: number;
  count: number;
  located: number;
  countryCode: string;
}
export interface PointCluster {
  x: number;
  y: number;
  latitude: number;
  longitude: number;
  count: number;
  located: number;
  south: number;
  north: number;
  west: number;
  east: number;
  countries: string[];
}
export function clusterPoints(items: ClusterItem[], radius?: number): PointCluster[];

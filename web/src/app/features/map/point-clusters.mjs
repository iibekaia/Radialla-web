/**
 * Screen-space clustering for the world overview. The largest groups claim every
 * neighbour within `radius` pixels, so cluster markers never pile on top of each other.
 * Items carry projected `x`/`y`, a station `count` and how many of them are `located`.
 *
 * Stations without coordinates (`located: 0`, placed at a capital) join the nearest
 * located cluster without moving it, so a capital never pulls a region onto itself.
 */
export function clusterPoints(items, radius = 56) {
  const located = items.filter((item) => item.count > 0 && item.located > 0);
  const clusters = greedyClusters(located, radius);
  const leftovers = [];
  for (const item of items) {
    if (!(item.count > 0) || item.located > 0) continue;
    let nearest = null,
      best = radius ** 2;
    for (const cluster of clusters) {
      const distance = (cluster.x - item.x) ** 2 + (cluster.y - item.y) ** 2;
      if (distance <= best) [nearest, best] = [cluster, distance];
    }
    if (!nearest) {
      leftovers.push(item);
      continue;
    }
    nearest.count += item.count;
    if (!nearest.countries.includes(item.countryCode))
      nearest.countries = [...nearest.countries, item.countryCode].sort();
    nearest.south = Math.min(nearest.south, item.latitude);
    nearest.north = Math.max(nearest.north, item.latitude);
    nearest.west = Math.min(nearest.west, item.longitude);
    nearest.east = Math.max(nearest.east, item.longitude);
  }
  return [...clusters, ...greedyClusters(leftovers, radius)];
}

function greedyClusters(items, radius) {
  // Merge points that share a few pixels first; dense regions hold thousands of them.
  const cellSize = radius / 4;
  const cells = new Map();
  for (const item of items) {
    const key = `${Math.floor(item.x / cellSize)}:${Math.floor(item.y / cellSize)}`;
    const cell = cells.get(key) || emptyGroup();
    addToGroup(cell, item);
    cells.set(key, cell);
  }
  const seeds = [...cells.values()].map(finishGroup).sort((a, b) => b.count - a.count);
  const buckets = new Map();
  seeds.forEach((seed, index) => {
    const key = `${Math.floor(seed.x / radius)}:${Math.floor(seed.y / radius)}`;
    const bucket = buckets.get(key) || [];
    bucket.push(index);
    buckets.set(key, bucket);
  });
  const taken = new Uint8Array(seeds.length);
  const clusters = [];
  seeds.forEach((seed, index) => {
    if (taken[index]) return;
    const group = emptyGroup();
    const column = Math.floor(seed.x / radius),
      row = Math.floor(seed.y / radius);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (const other of buckets.get(`${column + dx}:${row + dy}`) || []) {
          const candidate = seeds[other];
          if (
            taken[other] ||
            (candidate.x - seed.x) ** 2 + (candidate.y - seed.y) ** 2 > radius ** 2
          )
            continue;
          taken[other] = 1;
          addToGroup(group, candidate);
        }
    clusters.push(finishGroup(group));
  });
  return clusters;
}

function emptyGroup() {
  return {
    count: 0,
    located: 0,
    x: 0,
    y: 0,
    latitude: 0,
    longitude: 0,
    south: Infinity,
    north: -Infinity,
    west: Infinity,
    east: -Infinity,
    countries: new Set(),
  };
}

function addToGroup(group, item) {
  const codes = item.countries || [item.countryCode];
  group.count += item.count;
  group.located += item.located;
  group.x += item.x * item.count;
  group.y += item.y * item.count;
  group.latitude += item.latitude * item.count;
  group.longitude += item.longitude * item.count;
  group.south = Math.min(group.south, item.south ?? item.latitude);
  group.north = Math.max(group.north, item.north ?? item.latitude);
  group.west = Math.min(group.west, item.west ?? item.longitude);
  group.east = Math.max(group.east, item.east ?? item.longitude);
  for (const code of codes) if (code) group.countries.add(code);
}

function finishGroup(group) {
  return {
    ...group,
    x: group.x / group.count,
    y: group.y / group.count,
    latitude: group.latitude / group.count,
    longitude: group.longitude / group.count,
    countries: [...group.countries].sort(),
  };
}

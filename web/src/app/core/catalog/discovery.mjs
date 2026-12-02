export function randomItem(items, random = Math.random) {
  return items.length
    ? items[Math.min(items.length - 1, Math.floor(random() * items.length))]
    : null;
}
export function discoveryStation(stations, recent = [], activeId = null, random = Math.random) {
  const playable = stations.filter((s) => s.streamUrl && s.id !== activeId);
  const fresh = playable.filter((s) => !recent.includes(s.id));
  return randomItem(fresh.length ? fresh : playable, random);
}

/** Radio Browser's one server, then all.api, which resolves to whichever servers it runs. */
const MIRRORS = ['de1.api.radio-browser.info', 'all.api.radio-browser.info'];

/** One Radio Browser station by UUID, trying the next mirror on failure; null when none has it. */
export async function fetchStationByUuid(id, signal, fetcher = fetch) {
  for (const host of MIRRORS) {
    try {
      const response = await fetcher(
        `https://${host}/json/stations/byuuid/${encodeURIComponent(id)}`,
        { signal, headers: { 'User-Agent': 'Radialla-Web/0.1' } },
      );
      if (!response.ok) continue;
      const rows = await response.json();
      const station = Array.isArray(rows) ? rows.find((s) => s?.stationuuid === id) : null;
      if (station) return station;
    } catch {
      signal?.throwIfAborted();
    }
  }
  return null;
}

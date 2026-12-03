import { radioStatus } from '@radialla/contracts';

function usable(value) {
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password
      ? value
      : null;
  } catch {
    // A missing or malformed link leaves the profile listed but not playable.
    return null;
  }
}

/**
 * A server-owned Studio record keeps only usable HTTP(S) links: its connected stream and, while
 * the owner is live from Studio, the broadcaster's stream. Its status follows from them.
 */
export function communityStation(station) {
  const streamUrl = usable(station.streamUrl);
  const liveUrl = usable(station.liveUrl);
  return { ...station, streamUrl, liveUrl, status: radioStatus({ streamUrl, liveUrl }) };
}

import { radioStatus } from '@radialla/contracts';

/** A server-owned Studio record keeps only a usable HTTP(S) stream; its status follows from it. */
export function communityStation(station) {
  let streamUrl = null;
  try {
    const url = new URL(station.streamUrl);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password)
      streamUrl = station.streamUrl;
  } catch {
    // A missing or malformed stream leaves the profile listed but not playable.
  }
  return { ...station, streamUrl, status: radioStatus({ streamUrl }) };
}

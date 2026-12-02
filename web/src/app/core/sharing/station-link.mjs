export function stationIdFromLink(href) {
  try {
    const id = new URL(href).searchParams.get('station');
    return id && id.trim() && id.length <= 200 ? id : null;
  } catch {
    return null;
  }
}

const MAX_SLUG_LENGTH = 60;

/** Readable station name for the end of a link ("Radio Fortuna 105.5" → "Radio-Fortuna-105-5"). */
export function stationSlug(name) {
  const words = (name || '')
    .normalize('NFKC')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  // Cut by code points so a non-Latin name never ends in half a character.
  return Array.from(words).slice(0, MAX_SLUG_LENGTH).join('').replace(/-+$/, '');
}

/** The ID opens the station; the trailing name only makes the link readable when shared. */
export function stationLink(href, id, name) {
  const url = new URL(href);
  url.searchParams.delete('station');
  url.searchParams.delete('name');
  url.searchParams.append('station', id);
  const slug = stationSlug(name);
  if (slug) url.searchParams.append('name', slug);
  return url.href;
}

/** The page address once the linked station is no longer current; other URL state is kept. */
export function linkWithoutStation(href) {
  const url = new URL(href);
  url.searchParams.delete('station');
  url.searchParams.delete('name');
  return url.href;
}

export function facebookShareLink(url) {
  const share = new URL('https://www.facebook.com/sharer/sharer.php');
  share.searchParams.set('u', url);
  return share.href;
}

/** X (Twitter) post composer with the station name as text and the station link attached. */
export function xShareLink(url, text) {
  const share = new URL('https://x.com/intent/tweet');
  if (text?.trim()) share.searchParams.set('text', text.trim());
  share.searchParams.set('url', url);
  return share.href;
}

export async function copyStationLink(url, browser = navigator) {
  try {
    await browser.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'manual';
  }
}

export async function shareStationLink(url, title, browser = navigator) {
  if (browser.share) {
    try {
      await browser.share({ title, url });
      return 'shared';
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled';
    }
  }
  return copyStationLink(url, browser);
}

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { RADIO_PREFIX } from '@radialla/contracts';

/**
 * Link previews for shared stations: /s/<language>/?station=<id>&name=<slug>.
 *
 * The site itself is static (GitHub Pages), so every station link there carries the same
 * generic title. Social links point here instead: crawlers, which do not run scripts, read
 * this page's tags with the verified station name and the language page's translated
 * description; visitors are sent on to the same station on the site by script.
 */
const ROUTE = /^\/s\/(?:([a-z]{2,3}(?:-[a-z]{2,8})?)\/)?$/;

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Tag values in a built language page are already HTML-escaped by its generator. */
function meta(html, attribute, name) {
  return new RegExp(`<meta\\s+${attribute}="${name}"\\s+content="([^"]*)"`).exec(html)?.[1];
}

async function languageHead(staticRoot, segment) {
  let html;
  try {
    html = await readFile(resolve(staticRoot, segment || '.', 'index.html'), 'utf8');
  } catch {
    return null;
  }
  return {
    lang: /<html\b[^>]*\slang="([^"]*)"/.exec(html)?.[1],
    title: meta(html, 'property', 'og:title'),
    description: meta(html, 'property', 'og:description'),
    locale: meta(html, 'property', 'og:locale'),
    image: meta(html, 'property', 'og:image'),
    imageWidth: meta(html, 'property', 'og:image:width'),
    imageHeight: meta(html, 'property', 'og:image:height'),
  };
}

export function sharePageHtml({ head, name, target }) {
  const title = name ? escapeHtml(`${name} · Radialla`) : head.title || 'Radialla';
  const tags = [
    `<title>${title}</title>`,
    '<meta name="robots" content="noindex, follow">',
    head.description && `<meta name="description" content="${head.description}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="Radialla">',
    `<meta property="og:title" content="${title}">`,
    head.description && `<meta property="og:description" content="${head.description}">`,
    head.locale && `<meta property="og:locale" content="${head.locale}">`,
    head.image && `<meta property="og:image" content="${head.image}">`,
    head.image &&
      head.imageWidth &&
      `<meta property="og:image:width" content="${head.imageWidth}">`,
    head.image &&
      head.imageHeight &&
      `<meta property="og:image:height" content="${head.imageHeight}">`,
    head.image && '<meta property="og:image:alt" content="Radialla">',
    `<meta name="twitter:card" content="${head.image ? 'summary_large_image' : 'summary'}">`,
    `<meta name="twitter:title" content="${title}">`,
    head.description && `<meta name="twitter:description" content="${head.description}">`,
    head.image && `<meta name="twitter:image" content="${head.image}">`,
  ].filter(Boolean);
  const script = JSON.stringify(target).replace(/</g, '\\u003c');
  return `<!doctype html>
<html lang="${escapeHtml(head.lang || 'en')}">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    ${tags.join('\n    ')}
    <script>location.replace(${script})</script>
  </head>
  <body>
    <p><a href="${escapeHtml(target)}">${title}</a></p>
  </body>
</html>
`;
}

/** Returns false when the request belongs to another handler. */
export function createSharePage({ staticRoot, siteUrl, stationName }) {
  return async (requestUrl, res) => {
    const match = ROUTE.exec(requestUrl.pathname);
    if (!match || !staticRoot || !siteUrl) return false;
    const segment = match[1] || '';
    const head = await languageHead(staticRoot, segment);
    if (!head) return false;
    const id = requestUrl.searchParams.get('station');
    const name = id ? await stationName(id) : null;
    const target = new URL(segment ? `/${segment}/` : '/', siteUrl);
    const shareStation = id && (name || !id.startsWith(RADIO_PREFIX));
    if (shareStation) target.searchParams.set('station', id);
    const slug = requestUrl.searchParams.get('name');
    if (shareStation && slug) target.searchParams.set('name', slug);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader(
      'Cache-Control',
      name && !id?.startsWith(RADIO_PREFIX) ? 'public, max-age=300' : 'no-store',
    );
    res.end(sharePageHtml({ head, name, target: target.href }));
    return true;
  };
}

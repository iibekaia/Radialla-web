/**
 * Build-time SEO pages. The Angular app has a single page, so the build writes one
 * indexable copy of index.html per interface language (/en/, /ka/, ...) plus the
 * language-neutral root, each with its own title, description, canonical URL,
 * hreflang alternates, structured data and a no-JavaScript text fallback.
 * Angular replaces the initial loading screen when it starts.
 */
import {
  DISPLAYED_LANGUAGE_KEY,
  LANGUAGE_KEY,
} from '../src/app/core/localization/language-storage.mjs';

export const SITE_URL = 'https://radialla.ge';
export const DEFAULT_CONTENT_LANGUAGE = 'ka';
const OG_LOCALES = {
  en: 'en_US',
  ka: 'ka_GE',
  ru: 'ru_RU',
  uk: 'uk_UA',
  'zh-Hans': 'zh_CN',
  ko: 'ko_KR',
  hy: 'hy_AM',
  tr: 'tr_TR',
};
const LOGO = '/android-chrome-512x512.png';
/** Link preview image (scripts/generate-web-images.ps1); square logos get cropped to 1.91:1. */
export const PREVIEW_IMAGE = { path: '/og-image.png', width: 1200, height: 630 };

export function languageSegment(id) {
  return String(id).toLowerCase();
}

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function text(dictionaries, language, key) {
  const value = dictionaries[language]?.[key] ?? dictionaries.en?.[key];
  if (typeof value !== 'string' || !value.trim()) throw Error(`Missing ${key} for ${language}`);
  return value;
}

/** Root (x-default, Georgian content) first, then one page per language. */
export function seoPages(languages, site = SITE_URL) {
  return [
    { path: '', url: `${site}/`, language: DEFAULT_CONTENT_LANGUAGE, hreflang: 'x-default' },
    ...languages.map(({ id }) => ({
      path: `${languageSegment(id)}/`,
      url: `${site}/${languageSegment(id)}/`,
      language: id,
      hreflang: id,
    })),
  ];
}

function structuredData(page, pages, dictionaries, site) {
  const title = text(dictionaries, page.language, 'seoTitle');
  const description = text(dictionaries, page.language, 'seoDescription');
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${site}/#website`,
        url: `${site}/`,
        name: 'Radialla',
        inLanguage: pages.filter((p) => p.hreflang !== 'x-default').map((p) => p.language),
        publisher: { '@id': `${site}/#organization` },
      },
      {
        '@type': 'Organization',
        '@id': `${site}/#organization`,
        name: 'Radialla',
        url: `${site}/`,
        logo: `${site}${LOGO}`,
      },
      {
        '@type': 'WebApplication',
        '@id': `${page.url}#app`,
        name: `Radialla · ${title}`,
        url: page.url,
        description,
        inLanguage: page.language,
        applicationCategory: 'MultimediaApplication',
        operatingSystem: 'Any',
        isPartOf: { '@id': `${site}/#website` },
      },
    ],
  };
}

export function seoHead(page, pages, dictionaries, site = SITE_URL) {
  const title = `Radialla · ${text(dictionaries, page.language, 'seoTitle')}`;
  const description = text(dictionaries, page.language, 'seoDescription');
  const locale = OG_LOCALES[page.language] || 'en_US';
  const json = JSON.stringify(structuredData(page, pages, dictionaries, site)).replace(
    /</g,
    '\\u003c',
  );
  const alternates = pages
    .map((p) => `<link rel="alternate" hreflang="${p.hreflang}" href="${p.url}">`)
    .join('\n    ');
  const localeAlternates = Object.values(OG_LOCALES)
    .filter((value) => value !== locale)
    .map((value) => `<meta property="og:locale:alternate" content="${value}">`)
    .join('\n    ');
  return `<title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}">
    <meta name="robots" content="index, follow, max-image-preview:large">
    <link rel="canonical" href="${page.url}">
    ${alternates}
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="Radialla">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">
    <meta property="og:url" content="${page.url}">
    <meta property="og:image" content="${site}${PREVIEW_IMAGE.path}">
    <meta property="og:image:type" content="image/png">
    <meta property="og:image:width" content="${PREVIEW_IMAGE.width}">
    <meta property="og:image:height" content="${PREVIEW_IMAGE.height}">
    <meta property="og:image:alt" content="Radialla">
    <meta property="og:locale" content="${locale}">
    ${localeAlternates}
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${escapeHtml(title)}">
    <meta name="twitter:description" content="${escapeHtml(description)}">
    <meta name="twitter:image" content="${site}${PREVIEW_IMAGE.path}">
    <meta name="twitter:image:alt" content="Radialla">
    <script type="application/ld+json">${json}</script>
    <style id="seo-shell-style">
      .app-loading{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:#f4f4f4;color:#171719;font:16px/1.55 system-ui,sans-serif}
      .app-loading img,.seo-shell img{object-fit:contain}
      .app-loading strong{font-size:22px}
      .app-loading p{margin:0}
      .app-loading-spinner{width:24px;height:24px;border:3px solid #f15a2233;border-top-color:#f15a22;border-radius:50%;animation:app-loading-spin 1s linear infinite}
      @keyframes app-loading-spin{to{transform:rotate(360deg)}}
      @media(prefers-reduced-motion:reduce){.app-loading-spinner{animation:none}}
      .seo-shell{max-width:36rem;margin:12vh auto;padding:0 1.5rem;font:16px/1.55 'Noto Sans Georgian',system-ui,sans-serif;color:#1d1d1f}
      .seo-shell h1{font-size:1.5rem;margin:.75rem 0 .25rem}
      .seo-shell ul{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:.5rem 1rem}
      .seo-shell a{color:#f15a22}
      @media(prefers-color-scheme:dark){.app-loading{background:#0d0e0f;color:#f6f6f7}.seo-shell{color:#f6f6f7}}
    </style>`;
}

const LOADING_KEY = 'ვამზადებთ რუკას';

/**
 * The language-neutral root is prebuilt in Georgian, but a returning visitor's saved language
 * (or the one the root page last showed them) is in localStorage. This swaps the loading text
 * before Angular starts; language pages need no script because their path language wins.
 */
function loadingLanguageScript(languages, dictionaries) {
  const messages = Object.fromEntries(
    languages.map(({ id }) => [id, text(dictionaries, id, LOADING_KEY)]),
  );
  const data = JSON.stringify([messages, LANGUAGE_KEY, DISPLAYED_LANGUAGE_KEY]).replace(
    /</g,
    '\\u003c',
  );
  return `<script>(function(d){try{var m=d[0],s=localStorage,l=s.getItem(d[1]);if(typeof m[l]!=="string")l=s.getItem(d[2]);var e=typeof m[l]==="string"&&document.querySelector(".app-loading p");if(e){e.textContent=m[l];e.lang=l}}catch(_){}})(${data})</script>`;
}

/** A loading screen for script-enabled browsers and real content when scripts are disabled. */
export function seoShell(page, languages, dictionaries) {
  const title = text(dictionaries, page.language, 'seoTitle');
  const links = languages
    .map(
      ({ id, name }) =>
        `<li><a href="${languageSegment(id)}/" hreflang="${id}" lang="${id}">${escapeHtml(name)}</a></li>`,
    )
    .join('');
  const loading = escapeHtml(text(dictionaries, page.language, LOADING_KEY));
  const script =
    page.hreflang === 'x-default' ? loadingLanguageScript(languages, dictionaries) : '';
  return `<main class="app-loading" role="status"><img src="radio-logo-128.png" alt="" width="56" height="56"><strong>Radialla</strong><span class="app-loading-spinner" aria-hidden="true"></span><p>${loading}</p></main>${script}<noscript><style>.app-loading{display:none}</style><main class="seo-shell"><img src="radio-logo-128.png" alt="" width="56" height="56"><h1>Radialla · ${escapeHtml(title)}</h1><p><strong>${escapeHtml(text(dictionaries, page.language, 'tagline'))}</strong></p><p>${escapeHtml(text(dictionaries, page.language, 'seoDescription'))}</p><nav aria-label="${escapeHtml(text(dictionaries, page.language, 'chooseLanguage'))}"><ul>${links}</ul></nav></main></noscript>`;
}

const SEO_TAGS = [
  /[ \t]*<title>[\s\S]*?<\/title>\s*/g,
  /[ \t]*<meta\s+name="(?:description|robots|twitter:[^"]+)"[^>]*>\s*/g,
  /[ \t]*<meta\s+property="og:[^"]+"[^>]*>\s*/g,
  /[ \t]*<link\s+rel="(?:canonical|alternate)"[^>]*>\s*/g,
  /[ \t]*<script\s+type="application\/ld\+json">[\s\S]*?<\/script>\s*/g,
  /[ \t]*<style\s+id="seo-shell-style">[\s\S]*?<\/style>\s*/g,
];

/** Replaces any earlier SEO tags, so it can run on its own output. */
export function applySeo(html, { language, head, shell }) {
  let output = html.replace(/<html\b[^>]*>/, (tag) =>
    /\slang="[^"]*"/.test(tag)
      ? tag.replace(/\slang="[^"]*"/, ` lang="${language}"`)
      : tag.replace('<html', `<html lang="${language}"`),
  );
  for (const pattern of SEO_TAGS) output = output.replace(pattern, '');
  const anchor = /<meta\s+name="theme-color"[^>]*>/;
  if (!anchor.test(output))
    throw Error('index.html has no theme-color meta tag to anchor SEO tags');
  output = output.replace(anchor, (tag) => `${tag}\n    ${head}\n    `);
  if (!/<app-root\b[^>]*>[\s\S]*?<\/app-root>/.test(output))
    throw Error('index.html has no <app-root> element');
  return output.replace(/<app-root\b[^>]*>[\s\S]*?<\/app-root>/, `<app-root>${shell}</app-root>`);
}

export function sitemapXml(pages, lastmod) {
  const alternates = pages
    .map((p) => `    <xhtml:link rel="alternate" hreflang="${p.hreflang}" href="${p.url}"/>`)
    .join('\n');
  const urls = pages
    .map(
      (p) =>
        `  <url>\n    <loc>${p.url}</loc>\n    <lastmod>${lastmod}</lastmod>\n${alternates}\n  </url>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`;
}

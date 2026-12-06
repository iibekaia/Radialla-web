/**
 * Build-time SEO pages. The Angular app has a single page, so the build writes one
 * indexable copy of index.html per interface language (/en/, /ka/, ...) plus the
 * language-neutral root, and one per language and country (/ka/radio/georgia/), each with
 * its own title, description, canonical URL, hreflang alternates, structured data and a
 * no-JavaScript text fallback. Angular replaces the initial loading screen when it starts.
 */
import {
  DISPLAYED_LANGUAGE_KEY,
  LANGUAGE_KEY,
} from '../src/app/core/localization/language-storage.mjs';
import { translateCountry } from '../src/app/core/localization/localization.mjs';
import { countryPagePath } from '../src/app/core/routing/country-page.mjs';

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

function text(dictionaries, language, key, ...args) {
  const value = dictionaries[language]?.[key] ?? dictionaries.en?.[key];
  if (typeof value !== 'string' || !value.trim()) throw Error(`Missing ${key} for ${language}`);
  let index = 0;
  return value.replace(/%@/g, () => String(args[index++] ?? ''));
}

function alternate({ hreflang, url, path, language }) {
  return { hreflang, url, path, language };
}

/**
 * Root (x-default, Georgian content) first, then one page per language, then one page per
 * language for every given country. Each page lists the versions of itself in other languages;
 * a country's English page is its x-default.
 */
export function seoPages(languages, site = SITE_URL, countries = [], countryNames = {}) {
  const homes = [
    {
      kind: 'home',
      path: '',
      url: `${site}/`,
      language: DEFAULT_CONTENT_LANGUAGE,
      hreflang: 'x-default',
    },
    ...languages.map(({ id }) => ({
      kind: 'home',
      path: `${languageSegment(id)}/`,
      url: `${site}/${languageSegment(id)}/`,
      language: id,
      hreflang: id,
    })),
  ];
  const homeAlternates = homes.map(alternate);
  for (const page of homes) page.alternates = homeAlternates;
  const countryPages = countries.flatMap((country) => {
    const group = languages.map(({ id }) => {
      const path = countryPagePath('/', id, country).slice(1);
      return {
        kind: 'country',
        path,
        url: `${site}/${path}`,
        language: id,
        hreflang: id,
        country: {
          code: country.code,
          name: translateCountry(countryNames, id, country.code, country.name),
        },
      };
    });
    const fallback = group.find((p) => p.language === 'en') || group[0];
    const alternates = [{ ...alternate(fallback), hreflang: 'x-default' }, ...group.map(alternate)];
    for (const page of group) page.alternates = alternates;
    return group;
  });
  return [...homes, ...countryPages];
}

/**
 * The countries that get pages: those with stations in Radio Browser's counts. Without counts
 * (Radio Browser unreachable during the build) every country gets one.
 */
export function pagesWithStations(countries, counts) {
  if (!Array.isArray(counts) || !counts.length) return countries;
  const listed = new Set(counts.filter((c) => c.count > 0).map((c) => c.code));
  return countries.filter((c) => listed.has(c.code));
}

/** The page's title and description in its language. */
export function pageText(page, dictionaries) {
  if (page.kind === 'country')
    return {
      title: `${text(dictionaries, page.language, 'seoCountryTitle', page.country.name)} · Radialla`,
      heading: text(dictionaries, page.language, 'seoCountryTitle', page.country.name),
      description: text(dictionaries, page.language, 'seoCountryDescription', page.country.name),
    };
  const title = `Radialla · ${text(dictionaries, page.language, 'seoTitle')}`;
  return {
    title,
    heading: title,
    description: text(dictionaries, page.language, 'seoDescription'),
  };
}

function languageHome(pages, language, site) {
  return (
    pages.find((p) => p.kind === 'home' && p.hreflang === language)?.url ||
    `${site}/${languageSegment(language)}/`
  );
}

function structuredData(page, pages, dictionaries, site) {
  const { title, description } = pageText(page, dictionaries);
  const shared = [
    {
      '@type': 'WebSite',
      '@id': `${site}/#website`,
      url: `${site}/`,
      name: 'Radialla',
      inLanguage: pages
        .filter((p) => p.kind === 'home' && p.hreflang !== 'x-default')
        .map((p) => p.language),
      publisher: { '@id': `${site}/#organization` },
    },
    {
      '@type': 'Organization',
      '@id': `${site}/#organization`,
      name: 'Radialla',
      url: `${site}/`,
      logo: `${site}${LOGO}`,
    },
  ];
  if (page.kind === 'country')
    return {
      '@context': 'https://schema.org',
      '@graph': [
        ...shared,
        {
          '@type': 'CollectionPage',
          '@id': `${page.url}#page`,
          url: page.url,
          name: title,
          description,
          inLanguage: page.language,
          about: { '@type': 'Country', name: page.country.name },
          isPartOf: { '@id': `${site}/#website` },
          breadcrumb: { '@id': `${page.url}#breadcrumb` },
        },
        {
          '@type': 'BreadcrumbList',
          '@id': `${page.url}#breadcrumb`,
          itemListElement: [
            {
              '@type': 'ListItem',
              position: 1,
              name: 'Radialla',
              item: languageHome(pages, page.language, site),
            },
            { '@type': 'ListItem', position: 2, name: page.country.name, item: page.url },
          ],
        },
      ],
    };
  return {
    '@context': 'https://schema.org',
    '@graph': [
      ...shared,
      {
        '@type': 'WebApplication',
        '@id': `${page.url}#app`,
        name: title,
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
  const { title, description } = pageText(page, dictionaries);
  const locale = OG_LOCALES[page.language] || 'en_US';
  const json = JSON.stringify(structuredData(page, pages, dictionaries, site)).replace(
    /</g,
    '\\u003c',
  );
  const alternates = (page.alternates || pages)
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
      .seo-shell h2{font-size:1.125rem;margin:1.5rem 0 .25rem}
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

/** Links to the same page in every language (a country's pages, or the language pages). */
function languageLinks(page, languages) {
  const paths = Object.fromEntries((page.alternates || []).map((p) => [p.hreflang, p.path]));
  return languages
    .map(({ id, name }) => {
      const path = page.kind === 'country' ? paths[id] : `${languageSegment(id)}/`;
      return path === undefined
        ? ''
        : `<li><a href="${path}" hreflang="${id}" lang="${id}">${escapeHtml(name)}</a></li>`;
    })
    .join('');
}

/** A home page links every country page in its language, so crawlers without scripts find them. */
function countryLinks(page, pages, dictionaries) {
  if (page.kind !== 'home') return '';
  const countries = pages
    .filter((p) => p.kind === 'country' && p.language === page.language)
    .sort((a, b) => a.country.name.localeCompare(b.country.name, page.language));
  if (!countries.length) return '';
  const label = escapeHtml(text(dictionaries, page.language, 'seoCountries'));
  const items = countries
    .map((p) => `<li><a href="${p.path}">${escapeHtml(p.country.name)}</a></li>`)
    .join('');
  return `<nav aria-labelledby="seo-countries"><h2 id="seo-countries">${label}</h2><ul>${items}</ul></nav>`;
}

/** A loading screen for script-enabled browsers and real content when scripts are disabled. */
export function seoShell(page, languages, dictionaries, pages = []) {
  const { heading, description } = pageText(page, dictionaries);
  const loading = escapeHtml(text(dictionaries, page.language, LOADING_KEY));
  const script =
    page.hreflang === 'x-default' ? loadingLanguageScript(languages, dictionaries) : '';
  const tagline = escapeHtml(text(dictionaries, page.language, 'tagline'));
  const intro =
    page.kind === 'country'
      ? `<p><a href="${languageSegment(page.language)}/">Radialla</a> · ${tagline}</p>`
      : `<p><strong>${tagline}</strong></p>`;
  return `<main class="app-loading" role="status"><img src="radio-logo-128.png" alt="" width="56" height="56"><strong>Radialla</strong><span class="app-loading-spinner" aria-hidden="true"></span><p>${loading}</p></main>${script}<noscript><style>.app-loading{display:none}</style><main class="seo-shell"><img src="radio-logo-128.png" alt="" width="56" height="56"><h1>${escapeHtml(heading)}</h1>${intro}<p>${escapeHtml(description)}</p><nav aria-label="${escapeHtml(text(dictionaries, page.language, 'chooseLanguage'))}"><ul>${languageLinks(page, languages)}</ul></nav>${countryLinks(page, pages, dictionaries)}</main></noscript>`;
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
  const alternates = (page) =>
    (page.alternates || pages)
      .map((p) => `    <xhtml:link rel="alternate" hreflang="${p.hreflang}" href="${p.url}"/>`)
      .join('\n');
  const urls = pages
    .map(
      (p) =>
        `  <url>\n    <loc>${p.url}</loc>\n    <lastmod>${lastmod}</lastmod>\n${alternates(p)}\n  </url>`,
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`;
}

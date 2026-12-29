/**
 * Build-time SEO pages. The Angular app has a single page, so the build writes one
 * indexable copy of index.html per interface language (/en/, /ka/, ...) plus the
 * language-neutral root, one per language and country (/ka/radio/georgia/) and one per
 * popular station (/ka/radio/georgia/hereti-fm-9616a5b2/), each with its own title,
 * description, canonical URL, hreflang alternates, structured data and text.
 *
 * Search engines index what is left once the app has started, and may not fetch what the app
 * loads from elsewhere (Radio Browser's robots.txt turns every crawler away). So a page's text
 * and links are in a guide next to <app-root>, which the app shows at the end of its station
 * list (features/stations/page-guide.component.ts). Only the main heading and the country list,
 * which the app has of its own, are a no-JavaScript fallback inside the loading screen Angular
 * replaces when it starts.
 */
import {
  DISPLAYED_LANGUAGE_KEY,
  LANGUAGE_KEY,
} from '../src/app/core/localization/language-storage.mjs';
import {
  languageCountry,
  resolveLanguage,
  translateCountry,
} from '../src/app/core/localization/localization.mjs';
import {
  ROOT_LANGUAGE,
  countryPagePath,
  countryTitleKey,
  stationPagePath,
} from '../src/app/core/routing/country-page.mjs';

export const SITE_URL = 'https://radialla.ge';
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

/** A group of language versions of one page lists them all, with English as x-default. */
function linkVersions(group) {
  const fallback = group.find((p) => p.language === 'en') || group[0];
  const alternates = [{ ...alternate(fallback), hreflang: 'x-default' }, ...group.map(alternate)];
  for (const page of group) page.alternates = alternates;
  return group;
}

/**
 * The languages a station gets a page in: English, plus its country's language where the app
 * has one (Georgian for Georgia, Armenian for Armenia, ...). Pages in every language for every
 * station would not fit the static host.
 */
export function stationLanguages(languages, countryCode) {
  const local = resolveLanguage('auto', countryCode);
  return languages.filter(({ id }) => id === 'en' || id === local).map(({ id }) => id);
}

/**
 * Root first, then one page per language, then one page per language for every given country,
 * then the given stations' pages (see stationLanguages) for stations whose country has pages.
 * Each page lists the versions of itself in other languages, with English as its x-default.
 * The root repeats the Georgian page, so that page is its canonical address: two addresses for
 * the same text would compete with each other in search results.
 */
export function seoPages(
  languages,
  site = SITE_URL,
  countries = [],
  countryNames = {},
  stations = [],
) {
  const root = {
    kind: 'home',
    path: '',
    url: `${site}/`,
    canonical: `${site}/${languageSegment(ROOT_LANGUAGE)}/`,
    language: ROOT_LANGUAGE,
    hreflang: null,
    alternates: [],
  };
  const homes = linkVersions(
    languages.map(({ id }) => ({
      kind: 'home',
      path: `${languageSegment(id)}/`,
      url: `${site}/${languageSegment(id)}/`,
      language: id,
      hreflang: id,
    })),
  );
  const countryIn = (country, id) => ({
    code: country.code,
    name: translateCountry(countryNames, id, country.code, country.name),
    path: countryPagePath('/', id, country).slice(1),
  });
  const countryPages = countries.flatMap((country) =>
    linkVersions(
      languages.map(({ id }) => {
        const path = countryPagePath('/', id, country).slice(1);
        return {
          kind: 'country',
          path,
          url: `${site}/${path}`,
          language: id,
          hreflang: id,
          country: countryIn(country, id),
        };
      }),
    ),
  );
  const byCode = new Map(countries.map((country) => [country.code, country]));
  const stationPages = stations.flatMap((station) => {
    const country = byCode.get(station.countryCode);
    if (!country) return [];
    return linkVersions(
      stationLanguages(languages, station.countryCode).map((id) => {
        const path = stationPagePath('/', id, country, station.slug).slice(1);
        return {
          kind: 'station',
          path,
          url: `${site}/${encodeURI(path)}`,
          language: id,
          hreflang: id,
          country: countryIn(country, id),
          station,
        };
      }),
    );
  });
  return [root, ...homes, ...countryPages, ...stationPages];
}

/**
 * Station pages by country and station, each with its language versions, and the sorted link
 * lists made from them. Built once per page list.
 */
const stationIndexes = new WeakMap();
function stationIndex(pages) {
  let index = stationIndexes.get(pages);
  if (index) return index;
  index = { countries: new Map(), lists: new Map() };
  for (const page of pages) {
    if (page.kind !== 'station') continue;
    const byStation = index.countries.get(page.country.code) || new Map();
    index.countries.set(page.country.code, byStation);
    const versions = byStation.get(page.station.id) || {};
    versions[page.language] = page;
    byStation.set(page.station.id, versions);
  }
  stationIndexes.set(pages, index);
  return index;
}

/**
 * A country's station pages in a language, or in English where a station has none, by name:
 * links that follow popularity would change the pages, and their lastmod, at every build.
 */
function countryStations(pages, code, language) {
  const { countries, lists } = stationIndex(pages);
  const key = `${code}/${language}`;
  if (!lists.has(key)) {
    const collator = new Intl.Collator(language);
    const links = [...(countries.get(code)?.values() || [])].map(
      (versions) => versions[language] || versions.en || Object.values(versions)[0],
    );
    links.sort(
      (a, b) =>
        collator.compare(a.station.name, b.station.name) || (a.station.id < b.station.id ? -1 : 1),
    );
    lists.set(key, links);
  }
  return lists.get(key);
}

/**
 * The stations a station page links: the ones after it by name, wrapping round, so every
 * station page is linked from as many others however popular it is.
 */
function neighbourStations(links, id, count) {
  const at = links.findIndex((p) => p.station.id === id);
  const chosen = new Set([...links.slice(at + 1), ...links.slice(0, at)].slice(0, count));
  return links.filter((p) => chosen.has(p));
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

/**
 * The page GitHub Pages and the Node server answer unknown addresses with (HTTP 404). It is in
 * English and not indexed; it links every language and country page, and its app opens the
 * country an old station address names and moves the address to a page that exists.
 */
export function notFoundPage() {
  return {
    kind: 'notfound',
    path: '404.html',
    url: null,
    language: 'en',
    hreflang: null,
    alternates: [],
  };
}

/**
 * The page's title, main heading and description in its language, and its topic: the title
 * without the site's name.
 */
export function pageText(page, dictionaries) {
  const t = (key, ...args) => text(dictionaries, page.language, key, ...args);
  const named = (topic, description, heading = topic) => ({
    title: `${topic} · Radialla`,
    topic,
    heading,
    description,
  });
  if (page.kind === 'privacy') return named(t('privacyTitle'), t('privacyDescription'));
  if (page.kind === 'notfound') return named(t('seoNotFoundTitle'), t('seoNotFoundDescription'));
  if (page.kind === 'station') {
    const names = [page.station.name, page.country.name];
    return named(
      t('seoStationTitle', ...names),
      t('seoStationDescription', ...names),
      page.station.name,
    );
  }
  if (page.kind === 'country')
    return named(
      t(countryTitleKey(page.language, page.country.code), page.country.name),
      t('seoCountryDescription', page.country.name),
    );
  return named(t('seoTitle'), t('seoDescription'));
}

function languageHome(pages, language, site) {
  return (
    pages.find((p) => p.kind === 'home' && p.hreflang === language)?.url ||
    `${site}/${languageSegment(language)}/`
  );
}

/** The site's languages: those of its language pages. Built once per page list. */
const siteLanguageLists = new WeakMap();
function siteLanguages(pages) {
  if (!siteLanguageLists.has(pages))
    siteLanguageLists.set(
      pages,
      pages.filter((p) => p.kind === 'home' && p.hreflang).map((p) => p.language),
    );
  return siteLanguageLists.get(pages);
}

function breadcrumb(page, pages, site, trail) {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${page.url}#breadcrumb`,
    itemListElement: [
      { name: 'Radialla', item: languageHome(pages, page.language, site) },
      ...trail,
    ].map((item, index) => ({ '@type': 'ListItem', position: index + 1, ...item })),
  };
}

/** The station as a radio broadcast service, with only the facts the catalog gives. */
function stationData(page) {
  const { station } = page;
  return {
    '@type': 'RadioBroadcastService',
    '@id': `${page.url}#station`,
    name: station.name,
    broadcastDisplayName: station.name,
    url: page.url,
    areaServed: { '@type': 'Country', name: page.country.name },
    ...(station.frequency ? { broadcastFrequency: `${station.frequency} FM` } : {}),
    ...(station.languageCodes?.length ? { inLanguage: station.languageCodes } : {}),
    ...(station.tags?.length ? { category: station.tags } : {}),
    ...(station.logo ? { logo: station.logo } : {}),
    ...(station.homepage ? { sameAs: station.homepage } : {}),
  };
}

/** The address search engines should show the page's text under: its own, except for the root. */
export function canonicalUrl(page) {
  return page.canonical || page.url;
}

function structuredData(page, pages, dictionaries, site) {
  const { title, description } = pageText(page, dictionaries);
  const shared = [
    {
      '@type': 'WebSite',
      '@id': `${site}/#website`,
      url: `${site}/`,
      name: 'Radialla',
      alternateName: ['Radialla Radio', new URL(site).host],
      inLanguage: siteLanguages(pages),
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
  if (page.kind === 'privacy')
    return {
      '@context': 'https://schema.org',
      '@graph': [
        ...shared,
        {
          '@type': 'WebPage',
          '@id': `${page.url}#page`,
          name: title,
          url: page.url,
          description,
          inLanguage: page.language,
          isPartOf: { '@id': `${site}/#website` },
        },
      ],
    };
  if (page.kind === 'station')
    return {
      '@context': 'https://schema.org',
      '@graph': [
        ...shared,
        {
          '@type': 'ItemPage',
          '@id': `${page.url}#page`,
          url: page.url,
          name: title,
          description,
          inLanguage: page.language,
          about: { '@id': `${page.url}#station` },
          isPartOf: { '@id': `${site}/#website` },
          breadcrumb: { '@id': `${page.url}#breadcrumb` },
        },
        stationData(page),
        breadcrumb(page, pages, site, [
          { name: page.country.name, item: `${site}/${page.country.path}` },
          { name: page.station.name, item: page.url },
        ]),
      ],
    };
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
        breadcrumb(page, pages, site, [{ name: page.country.name, item: page.url }]),
      ],
    };
  const address = canonicalUrl(page);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      ...shared,
      {
        '@type': 'WebApplication',
        '@id': `${address}#app`,
        name: 'Radialla',
        url: address,
        description,
        inLanguage: page.language,
        applicationCategory: 'MultimediaApplication',
        operatingSystem: 'Any',
        isAccessibleForFree: true,
        isPartOf: { '@id': `${site}/#website` },
      },
    ],
  };
}

export function seoHead(page, pages, dictionaries, site = SITE_URL) {
  const { title, description } = pageText(page, dictionaries);
  const locale = OG_LOCALES[page.language] || 'en_US';
  // The 404 page has no address of its own: no canonical URL, alternates or structured data.
  const indexable = page.kind !== 'notfound';
  const json =
    indexable &&
    JSON.stringify(structuredData(page, pages, dictionaries, site)).replace(/</g, '\\u003c');
  const alternates = (page.alternates || pages)
    .map((p) => `<link rel="alternate" hreflang="${p.hreflang}" href="${p.url}">`)
    .join('\n    ');
  const address = indexable
    ? `\n    <link rel="canonical" href="${canonicalUrl(page)}">\n    ${alternates}`
    : '';
  const localeAlternates = Object.values(OG_LOCALES)
    .filter((value) => value !== locale)
    .map((value) => `<meta property="og:locale:alternate" content="${value}">`)
    .join('\n    ');
  // A station page tells the app which station it is about; its address shows only part of the ID.
  const station =
    page.kind === 'station'
      ? `\n    <meta name="radialla-station" content="${escapeHtml(page.station.id)}">`
      : '';
  const robots = indexable ? 'index, follow, max-image-preview:large' : 'noindex, follow';
  return `<title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}">
    <meta name="robots" content="${robots}">${station}${address}
    <meta property="og:type" content="${page.kind === 'station' ? 'music.radio_station' : 'website'}">
    <meta property="og:site_name" content="Radialla">
    <meta property="og:title" content="${escapeHtml(title)}">
    <meta property="og:description" content="${escapeHtml(description)}">${indexable ? `\n    <meta property="og:url" content="${canonicalUrl(page)}">` : ''}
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
    <meta name="twitter:image:alt" content="Radialla">${json ? `\n    <script type="application/ld+json">${json}</script>` : ''}
    <style id="seo-shell-style">
      .app-loading{min-height:100vh;min-height:100dvh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:#f4f4f4;color:#171719;font:16px/1.55 system-ui,sans-serif}
      .app-loading img,.seo-shell img{object-fit:contain}
      .app-loading strong{font:22px 'Dachi The Lynx',system-ui,sans-serif}
      .app-loading p{margin:0}
      .app-loading-spinner{width:24px;height:24px;border:3px solid #f15a2233;border-top-color:#f15a22;border-radius:50%;animation:app-loading-spin 1s linear infinite}
      @keyframes app-loading-spin{to{transform:rotate(360deg)}}
      @media(prefers-reduced-motion:reduce){.app-loading-spinner{animation:none}}
      .seo-shell,body>#page-guide{max-width:36rem;margin:12vh auto 0;padding:0 1.5rem;font:16px/1.55 'Noto Sans Georgian',system-ui,sans-serif;color:#1d1d1f}
      .seo-shell h1{font-size:1.5rem;margin:.75rem 0 .25rem}
      :is(.seo-shell,body>#page-guide) h2{font-size:1.125rem;margin:1.5rem 0 .25rem}
      :is(.seo-shell,body>#page-guide) ul{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:.5rem 1rem}
      :is(.seo-shell,body>#page-guide) a{color:#f15a22}
      body>#page-guide{margin:0 auto 12vh}
      @media(scripting:enabled){body>#page-guide{display:none}}
      @media(prefers-color-scheme:dark){.app-loading{background:#0d0e0f;color:#f6f6f7}.seo-shell,body>#page-guide{color:#f6f6f7}}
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

/** Links to the same page in every language it has (or every language page from a home or 404 page). */
function languageLinks(page, languages) {
  const paths = Object.fromEntries((page.alternates || []).map((p) => [p.hreflang, p.path]));
  const homes = page.kind === 'home' || page.kind === 'notfound';
  return languages
    .map(({ id, name }) => {
      const path = homes ? `${languageSegment(id)}/` : paths[id];
      return path === undefined
        ? ''
        : `<li><a href="${path}" hreflang="${id}" lang="${id}">${escapeHtml(name)}</a></li>`;
    })
    .join('');
}

/**
 * A home page (and the 404 page) links every country page in its language, so crawlers without
 * scripts find them.
 */
function countryLinks(page, pages, dictionaries) {
  if (page.kind !== 'home' && page.kind !== 'notfound') return '';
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

/** How many of its country's other stations a station page links. */
const RELATED_STATIONS = 20;

/** How many stations a home page links. */
const HOME_STATIONS = 40;

/** The country whose stations a page links: a home page's is the one its language is from. */
function linkedCountry(page, pages) {
  if (page.kind !== 'home') return page.country;
  const code = languageCountry(page.language);
  return pages.find(
    (p) => p.kind === 'country' && p.language === page.language && p.country.code === code,
  )?.country;
}

/**
 * A country page links all its station pages, a station page some of the others, and a home
 * page the country its language is from and some of its stations.
 */
function stationLinks(page, pages, dictionaries) {
  const country = linkedCountry(page, pages);
  if (!country) return '';
  const all = countryStations(pages, country.code, page.language);
  const links =
    page.kind === 'station'
      ? neighbourStations(all, page.station.id, RELATED_STATIONS)
      : page.kind === 'home'
        ? all.slice(0, HOME_STATIONS)
        : all;
  if (!links.length) return '';
  const name = escapeHtml(text(dictionaries, page.language, 'seoStationsIn', country.name));
  const label = page.kind === 'home' ? `<a href="${escapeHtml(country.path)}">${name}</a>` : name;
  const items = links
    .map((p) => {
      const language = p.language === page.language ? '' : ` hreflang="${p.language}"`;
      return `<li><a href="${escapeHtml(p.path)}"${language}>${escapeHtml(p.station.name)}</a></li>`;
    })
    .join('');
  return `<nav aria-labelledby="seo-stations"><h2 id="seo-stations">${label}</h2><ul>${items}</ul></nav>`;
}

/** Where a station is, its frequency and genres, and its own website. */
function stationFacts(page, dictionaries) {
  if (page.kind !== 'station') return '';
  const { station } = page;
  const country = `<a href="${escapeHtml(page.country.path)}">${escapeHtml(page.country.name)}</a>`;
  const facts = [
    [station.state && escapeHtml(station.state), country].filter(Boolean).join(', '),
    station.frequency && `${escapeHtml(station.frequency)} FM`,
    station.tags?.length && escapeHtml(station.tags.join(', ')),
  ]
    .filter(Boolean)
    .join(' · ');
  const website = station.homepage
    ? `<p><a href="${escapeHtml(station.homepage)}" rel="nofollow noopener">${escapeHtml(text(dictionaries, page.language, 'seoStationWebsite'))}</a></p>`
    : '';
  return `<p>${facts}</p>${website}`;
}

/** The pages whose text the app shows: a policy page has its own, the 404 page none. */
const hasGuide = (page) => page.kind !== 'privacy' && page.kind !== 'notfound';

/** Links to the page in its other languages. */
function languageNav(page, languages, dictionaries) {
  const label = escapeHtml(text(dictionaries, page.language, 'chooseLanguage'));
  return `<nav aria-label="${label}"><ul>${languageLinks(page, languages)}</ul></nav>`;
}

/**
 * What the page is about, for readers and search engines alike: its description, a station's
 * facts, and links to stations and to its other languages. It is next to <app-root>, so
 * starting the app does not remove it; the app shows it at the end of its station list, headed
 * by the page's topic (its label). Until then, or without scripts, it follows the loading
 * screen's fallback.
 */
export function seoGuide(page, languages, dictionaries, pages = []) {
  if (!hasGuide(page)) return '';
  const { topic, description } = pageText(page, dictionaries);
  const about =
    page.kind === 'home'
      ? `<p>${escapeHtml(text(dictionaries, page.language, 'seoAbout'))}</p>`
      : '';
  return `<section id="page-guide" lang="${page.language}" aria-label="${escapeHtml(topic)}"><p>${escapeHtml(description)}</p>${about}${stationFacts(page, dictionaries)}${stationLinks(page, pages, dictionaries)}${languageNav(page, languages, dictionaries)}</section>`;
}

/**
 * A loading screen for script-enabled browsers and, when scripts are disabled, what the app
 * itself would show: the page's main heading and the countries. Pages without a guide have all
 * their text here.
 */
export function seoShell(page, languages, dictionaries, pages = []) {
  const { heading, description } = pageText(page, dictionaries);
  const loading = escapeHtml(
    text(dictionaries, page.language, page.kind === 'privacy' ? 'loading' : LOADING_KEY),
  );
  const root = page.kind === 'home' && !page.path;
  const script =
    root || page.kind === 'notfound' ? loadingLanguageScript(languages, dictionaries) : '';
  const tagline = escapeHtml(text(dictionaries, page.language, 'tagline'));
  const intro =
    page.kind === 'home'
      ? `<p><strong>${tagline}</strong></p>`
      : `<p><a href="${languageSegment(page.language)}/">Radialla</a> · ${tagline}</p>`;
  const rest = hasGuide(page)
    ? ''
    : `<p>${escapeHtml(description)}</p>${languageNav(page, languages, dictionaries)}`;
  return `<main class="app-loading" role="status"><img src="radio-logo-128.png" alt="" width="56" height="56"><strong>Radialla</strong><span class="app-loading-spinner" aria-hidden="true"></span><p>${loading}</p></main>${script}<noscript><style>.app-loading{display:none}</style><main class="seo-shell"><img src="radio-logo-128.png" alt="" width="56" height="56"><h1>${escapeHtml(heading)}</h1>${intro}${rest}${countryLinks(page, pages, dictionaries)}</main></noscript>`;
}

const SEO_TAGS = [
  /[ \t]*<title>[\s\S]*?<\/title>\s*/g,
  /[ \t]*<meta\s+name="(?:description|robots|radialla-station|twitter:[^"]+)"[^>]*>\s*/g,
  /[ \t]*<meta\s+property="og:[^"]+"[^>]*>\s*/g,
  /[ \t]*<link\s+rel="(?:canonical|alternate)"[^>]*>\s*/g,
  /[ \t]*<script\s+type="application\/ld\+json">[\s\S]*?<\/script>\s*/g,
  /[ \t]*<style\s+id="seo-shell-style">[\s\S]*?<\/style>\s*/g,
  /\s*<section\s+id="page-guide"[\s\S]*?<\/section>/g,
];

/** Replaces any earlier SEO tags, so it can run on its own output. */
export function applySeo(html, { language, head, shell, guide = '' }) {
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
  const after = guide && `\n    ${guide}`;
  // A function, because station names may contain replacement patterns such as "$&".
  return output.replace(
    /<app-root\b[^>]*>[\s\S]*?<\/app-root>/,
    () => `<app-root>${shell}</app-root>${after}`,
  );
}

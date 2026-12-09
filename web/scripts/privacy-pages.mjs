/** Angular entry pages for direct links on static hosts, using the normal SEO pipeline. */
export function privacyPages(languages, site) {
  const pages = [
    { kind: 'privacy', path: 'privacy/', language: 'ka', hreflang: 'x-default' },
    ...languages.map(({ id }) => ({
      kind: 'privacy',
      path: `${id.toLowerCase()}/privacy/`,
      language: id,
      hreflang: id,
    })),
  ].map((page) => ({ ...page, url: `${site}/${page.path}` }));
  const alternates = pages.map(({ hreflang, path, url }) => ({ hreflang, path, url }));
  return pages.map((page) => ({ ...page, alternates }));
}

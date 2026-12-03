/** App routes (/radios/new, /login) have no file extension; built assets always do. */
const isAppRoute = (path) => !/\.[^/]*$/.test(path);

/** Selects the creator application by its configured host; API URLs are never redirected. */
export function createStudioSite({ studioOrigin, listenerOrigin, legacyOrigin, serveStudio }) {
  const studioHost = studioOrigin ? new URL(studioOrigin).host.toLowerCase() : null;
  const legacyHost = legacyOrigin ? new URL(legacyOrigin).host.toLowerCase() : null;
  const listener = listenerOrigin ? new URL(listenerOrigin) : null;
  const serveIndex = (url, res) => serveStudio(new URL('/', url), res);
  return async (req, res, url) => {
    const host = (req.headers.host || '').toLowerCase();
    const path = url.pathname;
    if (path === '/api' || path.startsWith('/api/')) return false;
    if (path === '/studio/config.json') {
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify({ apiBaseUrl: '', listenerBaseUrl: listener?.origin || '/' }));
      return true;
    }
    const redirect = (target) => {
      res.writeHead(302, { Location: target, 'Cache-Control': 'no-store' });
      res.end();
      return true;
    };
    const legacy =
      host === legacyHost && listener && host !== listener.host.toLowerCase() ? legacyHost : null;
    if (path === '/studio' || path.startsWith('/studio/')) {
      // A single leading slash keeps redirects on this site (never //other.example).
      const route = '/' + path.slice('/studio'.length).replace(/^\/+/, '');
      if (isAppRoute(route)) {
        if (host === studioHost) return redirect(route + url.search);
        if (legacy && studioOrigin)
          return redirect(new URL(studioOrigin).origin + route + url.search);
      }
      if (path === '/studio') return redirect('/studio/' + url.search);
      const asset = new URL(url);
      asset.pathname = route;
      if (await serveStudio(asset, res)) return true;
      return isAppRoute(route) ? serveIndex(url, res) : false;
    }
    if (host === studioHost && isAppRoute(path)) {
      // Old station links created on the Studio origin still open the listening app.
      if (path === '/' && listener && url.searchParams.has('station'))
        return redirect(listener.origin + '/' + url.search);
      return serveIndex(url, res);
    }
    if (legacy && /^\/(?:en\/|ka\/|ru\/|uk\/|zh-hans\/|ko\/|hy\/|tr\/)?$/.test(path))
      return redirect(listener.origin + path + url.search);
    return false;
  };
}

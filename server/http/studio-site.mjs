/** Selects the creator application by its configured host; API URLs are never redirected. */
export function createStudioSite({ studioOrigin, listenerOrigin, legacyOrigin, serveStudio }) {
  const studioHost = studioOrigin ? new URL(studioOrigin).host.toLowerCase() : null;
  const legacyHost = legacyOrigin ? new URL(legacyOrigin).host.toLowerCase() : null;
  const listener = listenerOrigin ? new URL(listenerOrigin) : null;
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
    if (host === studioHost) {
      if (path === '/studio' || path === '/studio/') return redirect('/' + url.search);
      if (path === '/') {
        // Old station links created on the Studio origin still open the listening app.
        if (listener && url.searchParams.has('station'))
          return redirect(listener.origin + '/' + url.search);
        return serveStudio(new URL('/', url), res);
      }
    }
    if (host === legacyHost && listener && host !== listener.host.toLowerCase()) {
      if (path === '/studio' || path === '/studio/') {
        if (studioOrigin) return redirect(new URL(studioOrigin).origin + '/' + url.search);
      }
      if (/^\/(?:en\/|ka\/|ru\/|uk\/|zh-hans\/|ko\/|hy\/|tr\/)?$/.test(path))
        return redirect(listener.origin + path + url.search);
    }
    return false;
  };
}

// Explicit opt-in for local frontends backed by the real, public Railway API.
// The Angular dev servers remain bound to loopback; production keeps HTTPS/Secure cookies.
const origin = 'https://radialla-web-production.up.railway.app';
const remoteCookie = 'radialla_railway_studio';
const upstreamCookie = 'radialla_studio';

module.exports = {
  '/api/**': {
    target: origin,
    secure: true,
    changeOrigin: true,
    ws: true,
    headers: { Origin: origin },
    cookieDomainRewrite: '',
    bypass(req) {
      const host = req.headers.host || '';
      // Only same-origin loopback clients may use this development bridge.
      if (!/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(host)) return false;
      if (req.headers.origin && req.headers.origin !== `http://${host}`) return false;
    },
    configure(proxy) {
      proxy.on('proxyReq', (proxyReq, req) => {
        // Never send local-development session cookies or unrelated cookies to production.
        const cookie = (req.headers.cookie || '')
          .split(';')
          .map((part) => part.trim())
          .find((part) => part.startsWith(remoteCookie + '='));
        if (cookie)
          proxyReq.setHeader('Cookie', upstreamCookie + cookie.slice(remoteCookie.length));
        else proxyReq.removeHeader('Cookie');
      });
      proxy.on('proxyRes', (response) => {
        const cookies = response.headers['set-cookie'];
        if (!cookies) return;
        // Re-scope this session to HTTP loopback only, preserving HttpOnly/SameSite/expiry.
        // A distinct name prevents mixing Railway accounts with the local SQLite accounts.
        response.headers['set-cookie'] = cookies
          .filter((cookie) => cookie.startsWith(upstreamCookie + '='))
          .map((cookie) =>
            (remoteCookie + cookie.slice(upstreamCookie.length)).replace(/;\s*Secure\b/gi, ''),
          );
      });
    },
  },
};

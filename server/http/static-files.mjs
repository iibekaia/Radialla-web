import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';

const CONTENT_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.otf': 'font/otf',
  '.webmanifest': 'application/manifest+json',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

/** Static-host adapter. Returns false when the request belongs to another handler. */
export function createStaticFiles(staticRoot) {
  const root = staticRoot ? resolve(staticRoot) : null;
  return async (requestUrl, res) => {
    const path = requestUrl.pathname;
    if (!root || path === '/api' || path.startsWith('/api/')) return false;
    let file;
    try {
      file = resolve(root, '.' + decodeURIComponent(path));
    } catch {
      res.writeHead(400);
      res.end('{}');
      return true;
    }
    if (file !== root && !file.startsWith(root + sep)) {
      res.writeHead(403);
      res.end('{}');
      return true;
    }
    const target = path.endsWith('/') ? resolve(file, 'index.html') : file;
    try {
      const body = await readFile(target);
      res.setHeader('Content-Type', CONTENT_TYPES[extname(target)] || 'application/octet-stream');
      res.end(body);
      return true;
    } catch (error) {
      // Match static hosts: /ru redirects to /ru/ and preserves station share parameters.
      if (error?.code === 'EISDIR' && /^\/(?!\/)/.test(path)) {
        res.writeHead(301, { Location: path + '/' + requestUrl.search });
        res.end();
        return true;
      }
      return notFound(res);
    }
  };

  /** Like GitHub Pages, a site with a 404.html answers unknown addresses with it. */
  async function notFound(res) {
    try {
      const body = await readFile(resolve(root, '404.html'));
      res.writeHead(404, { 'Content-Type': CONTENT_TYPES['.html'] });
      res.end(body);
      return true;
    } catch {
      return false;
    }
  }
}

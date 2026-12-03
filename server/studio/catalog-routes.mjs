/** Public catalog and bounded server-sent events. Accounts/contacts never enter this route. */
export function createCommunityRoutes(service) {
  let clients = 0;
  return (req, res, path) => {
    if (path === '/api/community-stations') {
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(service.publicStations()));
      return true;
    }
    if (path !== '/api/community-events') return false;
    if (clients >= 128) {
      res.writeHead(503);
      res.end('{}');
      return true;
    }
    clients++;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    });
    const changed = () => {
      if (!res.destroyed && !res.write('data: {}\n\n')) res.destroy();
    };
    changed();
    const unsubscribe = service.subscribe(changed);
    const heartbeat = setInterval(() => {
      if (!res.write(': keepalive\n\n')) res.destroy();
    }, 25000);
    res.once('close', () => {
      clients--;
      clearInterval(heartbeat);
      unsubscribe();
    });
    return true;
  };
}

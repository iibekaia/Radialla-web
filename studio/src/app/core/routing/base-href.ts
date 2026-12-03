/**
 * Studio runs at the root of its own domain and under /studio/ on the shared host. Its assets
 * always live under /studio/ (the document's <base>), so only the router base changes.
 */
export function studioBaseHref(pathname: string) {
  return pathname === '/studio' || pathname.startsWith('/studio/') ? '/studio/' : '/';
}

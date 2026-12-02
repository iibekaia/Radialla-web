/**
 * The qrcode package is CommonJS: a lazy import() in the production bundle exposes its API
 * only as the default export, while other loaders may give named exports. The default is
 * checked first because mocked modules throw when a missing named export is read.
 */
export function qrCodeApi(module) {
  const api = typeof module?.default?.toDataURL === 'function' ? module.default : module;
  if (typeof api?.toDataURL !== 'function') throw new Error('QR code library unavailable');
  return api;
}

// In-app scanner payload. No durable device credential is included in the QR.
export function pairingPayload(base, origin, code, expiresAt) {
  const url = new URL(base, origin);
  const local = ['localhost', '127.0.0.1'].includes(url.hostname);
  if (
    (url.protocol !== 'https:' && !(local && url.protocol === 'http:')) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error('Invalid pairing server');
  if (!/^[0-9]{8}$/.test(code) || !Number.isFinite(expiresAt) || expiresAt <= Date.now())
    throw new Error('Invalid pairing code');
  return JSON.stringify({
    type: 'radialla-pairing',
    version: 1,
    apiBaseUrl: url.href.replace(/\/$/, ''),
    code,
    expiresAt,
  });
}

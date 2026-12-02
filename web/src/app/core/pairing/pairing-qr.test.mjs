import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { qrCodeApi } from './pairing-qr.mjs';

test('the QR library is found as a default-only bundle export or as named exports', async () => {
  const toDataURL = async () => 'data:image/png;base64,QR';
  // Production: Angular's bundle exposes the CommonJS package only as `default`.
  assert.equal(qrCodeApi({ default: { toDataURL } }).toDataURL, toDataURL);
  // Named exports (tests, other bundlers) keep working.
  assert.equal(qrCodeApi({ toDataURL, default: {} }).toDataURL, toDataURL);
  for (const broken of [undefined, null, {}, { default: {} }, { toDataURL: 'x' }])
    assert.throws(() => qrCodeApi(broken), /QR code library unavailable/);
});

test('the installed qrcode package renders a data URL through either shape', async () => {
  const require = createRequire(new URL('../../../../package.json', import.meta.url));
  const qrcode = require('qrcode');
  for (const module of [qrcode, { default: qrcode }]) {
    const image = await qrCodeApi(module).toDataURL('{"type":"radialla-pairing"}', {
      width: 280,
      margin: 4,
      errorCorrectionLevel: 'M',
    });
    assert.match(image, /^data:image\/png;base64,/);
  }
});

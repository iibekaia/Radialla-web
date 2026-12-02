import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../../server/app.mjs';
import {
  stationIdFromLink,
  stationLink,
  stationPreviewLink,
} from '../../web/src/app/core/sharing/station-link.mjs';
import { LANGUAGES, localizedHref } from '../../web/src/app/core/localization/localization.mjs';

test('client preview links open the same station and language on the site', async () => {
  const site = 'https://radialla.example';
  const root = await mkdtemp(join(tmpdir(), 'radialla-preview-'));
  for (const { id } of LANGUAGES) {
    await mkdir(join(root, id.toLowerCase()));
    await writeFile(
      join(root, id.toLowerCase(), 'index.html'),
      `<html lang="${id}"><meta property="og:title" content="Radialla"></html>`,
    );
  }
  const station = '0d742e8f-5ff8-11e9-a622-52543be04c81';
  const server = createApp([], {
    staticRoot: root,
    webOrigin: site,
    stationNames: async (value) => (value === station ? 'Hereti FM' : null),
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    for (const { id: language } of LANGUAGES) {
      const preview = stationPreviewLink(base, language, station, 'Hereti FM', `${site}/`);
      const html = await (await fetch(preview)).text();
      assert.ok(html.includes('content="Hereti FM · Radialla"'), language);
      const target = JSON.parse(/location\.replace\(("[^"]*")\)/.exec(html)[1]);
      // The visitor lands where a direct share from that language page would have gone.
      assert.equal(
        target,
        stationLink(localizedHref(`${site}/`, '/', language), station, 'Hereti FM'),
      );
      assert.equal(stationIdFromLink(target), station);
    }
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
});

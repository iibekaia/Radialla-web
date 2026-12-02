import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../app.mjs';
import { createStationNames } from '../catalog/station-names.mjs';

const id = '0d742e8f-5ff8-11e9-a622-52543be04c81';

function languagePage(lang, title, description) {
  return `<!doctype html><html lang="${lang}"><head>
    <title>${title}</title>
    <meta property="og:title" content="${title}">
    <meta property="og:description" content="${description}">
    <meta property="og:image" content="https://radialla.example/og-image.png">
    <meta property="og:image:width" content="1200">
    <meta property="og:image:height" content="630">
    <meta property="og:locale" content="${lang === 'ka' ? 'ka_GE' : 'ru_RU'}">
  </head><body><app-root></app-root></body></html>`;
}

async function withServer(names, run, config = {}) {
  const root = await mkdtemp(join(tmpdir(), 'radialla-share-'));
  await mkdir(join(root, 'ru'));
  await writeFile(join(root, 'index.html'), languagePage('ka', 'Radialla · რადიო', 'აღწერა'));
  await writeFile(
    join(root, 'ru', 'index.html'),
    languagePage('ru', 'Radialla · Онлайн-радио', 'Слушайте радио &amp; музыку'),
  );
  const server = createApp([], {
    staticRoot: root,
    webOrigin: 'https://radialla.example',
    stationNames: async (value) => names[value] ?? null,
    ...config,
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
}

const tag = (html, attribute, name) =>
  new RegExp(`<meta ${attribute}="${name}" content="([^"]*)">`).exec(html)?.[1];
const redirect = (html) => JSON.parse(/location\.replace\(("[^"]*")\)/.exec(html)[1]);

test('a shared station gets its verified name, the translated description and a redirect', async () => {
  await withServer({ [id]: 'Hereti FM' }, async (base) => {
    const response = await fetch(`${base}/s/ru/?station=${id}&name=Hereti-FM&utm=x`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(response.headers.get('cache-control'), 'public, max-age=300');
    const html = await response.text();
    assert.match(html, /<html lang="ru">/);
    assert.equal(tag(html, 'property', 'og:title'), 'Hereti FM · Radialla');
    assert.equal(tag(html, 'name', 'twitter:title'), 'Hereti FM · Radialla');
    assert.equal(tag(html, 'property', 'og:description'), 'Слушайте радио &amp; музыку');
    assert.equal(tag(html, 'property', 'og:locale'), 'ru_RU');
    assert.equal(tag(html, 'property', 'og:image'), 'https://radialla.example/og-image.png');
    assert.equal(tag(html, 'property', 'og:image:width'), '1200');
    assert.equal(tag(html, 'name', 'twitter:card'), 'summary_large_image');
    assert.equal(tag(html, 'name', 'robots'), 'noindex, follow');
    // No og:url: crawlers would otherwise fetch that address and its generic title instead.
    assert.equal(tag(html, 'property', 'og:url'), undefined);
    assert.equal(redirect(html), `https://radialla.example/ru/?station=${id}&name=Hereti-FM`);
  });
});

test('names are escaped and links cannot put their own text in the preview', async () => {
  const evil = '</title><script>alert(1)</script> "FM"';
  await withServer({ [id]: evil }, async (base) => {
    const html = await (
      await fetch(`${base}/s/ru/?station=${id}&name=%3C%2Fscript%3E%3Cscript%3Ealert(2)`)
    ).text();
    assert.ok(!html.includes('<script>alert'));
    assert.equal(
      tag(html, 'property', 'og:title'),
      '&lt;/title&gt;&lt;script&gt;alert(1)&lt;/script&gt; &quot;FM&quot; · Radialla',
    );
    assert.equal(html.match(/<script>/g).length, 1);
    assert.ok(redirect(html).endsWith('&name=%3C%2Fscript%3E%3Cscript%3Ealert%282%29'));
  });
  // An unknown station keeps the page's generic title; the name in the URL is never shown.
  await withServer({}, async (base) => {
    const response = await fetch(`${base}/s/ru/?station=${id}&name=Free-Phone-Click-Here`);
    const html = await response.text();
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(tag(html, 'property', 'og:title'), 'Radialla · Онлайн-радио');
    assert.ok(!html.includes('Free Phone'));
    assert.equal(
      redirect(html),
      `https://radialla.example/ru/?station=${id}&name=Free-Phone-Click-Here`,
    );
  });
});

test('the root share page uses the x-default page and unknown routes fall through', async () => {
  await withServer({ demo: 'თბილისის ტალღა' }, async (base) => {
    const html = await (await fetch(`${base}/s/?station=demo`)).text();
    assert.match(html, /<html lang="ka">/);
    assert.equal(tag(html, 'property', 'og:title'), 'თბილისის ტალღა · Radialla');
    assert.equal(redirect(html), 'https://radialla.example/?station=demo');
    const plain = await (await fetch(`${base}/s/ru/`)).text();
    assert.equal(tag(plain, 'property', 'og:title'), 'Radialla · Онлайн-радио');
    assert.equal(redirect(plain), 'https://radialla.example/ru/');
    // Only plain lowercase language segments match; anything else is left to static hosting.
    for (const path of ['/s/de/', '/s/ru', '/s/ru/x/', '/s/r%75/', '/s/RU/'])
      assert.equal((await fetch(base + path)).status, 404, path);
    const encoded = await (await fetch(`${base}/s/%2E%2E%2Fru/?station=demo`)).text();
    assert.ok(!encoded.includes('location.replace'));
  });
  await withServer(
    { [id]: 'Radio' },
    async (base) => {
      assert.equal((await fetch(`${base}/s/ru/?station=${id}`)).status, 404);
    },
    { webOrigin: undefined },
  );
});

test('station names come from the catalog or a cached Radio Browser lookup', async () => {
  const calls = [];
  const names = createStationNames(
    [{ id: 'demo', name: '  Demo\n Radio ' }, { id: 'nameless' }, null],
    {
      find: async (value, signal) => {
        calls.push(value);
        assert.ok(signal instanceof AbortSignal);
        if (value.startsWith('f')) throw Error('offline');
        return { stationuuid: value, name: 'Radio '.repeat(40) };
      },
      maxCached: 1,
    },
  );
  assert.equal(await names('demo'), 'Demo Radio');
  assert.equal(await names('nameless'), null);
  for (const invalid of ['../../etc', 'http://127.0.0.1', '', undefined])
    assert.equal(await names(invalid), null);
  assert.deepEqual(calls, []);
  const long = await names(id);
  // Cut to 120 characters ("Radio " × 20) without the trailing space.
  assert.equal(long, 'Radio '.repeat(20).trimEnd());
  await names(id);
  assert.deepEqual(calls, [id]);
  const failing = 'f0000000-0000-0000-0000-000000000000';
  assert.equal(await names(failing), null);
  assert.equal(await names(failing), null);
  assert.deepEqual(calls, [id, failing, failing]);
  // The cache is bounded: a new name evicts the oldest.
  await names('a0000000-0000-0000-0000-000000000000');
  await names(id);
  assert.equal(calls.filter((value) => value === id).length, 2);
});

test('a slow lookup times out and the next request tries again', async () => {
  let attempts = 0;
  const names = createStationNames([], {
    timeoutMs: 20,
    find: (value, signal) =>
      new Promise((resolve, reject) => {
        attempts++;
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      }),
  });
  assert.equal(await names(id), null);
  assert.equal(await names(id), null);
  assert.equal(attempts, 2);
});

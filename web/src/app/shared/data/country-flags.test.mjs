import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
test('every supported country has a local illustrated SVG flag without active or remote content', async () => {
  const countries = JSON.parse(
    await readFile(new URL('./countries.json', import.meta.url), 'utf8'),
  );
  for (const { code } of countries) {
    const svg = await readFile(
      new URL('../../../../public/flags/' + code.toLowerCase() + '.svg', import.meta.url),
      'utf8',
    );
    assert.match(svg, /<svg/, code);
    assert.doesNotMatch(
      svg,
      /<script|<foreignObject|\bon[a-z]+\s*=|(?:href|src)\s*=\s*["'](?:https?:|javascript:|data:)/i,
      code,
    );
  }
});

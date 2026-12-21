import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { previewServer } from '../scripts/serve.mjs';

test('share cards and icons use the Pages project path and load from the preview', async t => {
  const server = previewServer().listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const preview = 'http://127.0.0.1:' + server.address().port + '/';
  const published = 'https://niteshkumarxyz.github.io/patna-air-quality/';
  const html = await (await fetch(preview)).text();
  const meta = Object.fromEntries(Array.from(
    html.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]+)"/g),
    match => [match[1], match[2]],
  ));
  assert.ok(html.includes('<link rel="canonical" href="' + published + '">'));
  assert.match(meta.description, /Patna/);
  assert.equal(meta['og:url'], published);
  assert.equal(meta['twitter:card'], 'summary_large_image');
  for (const prefix of ['og', 'twitter']) {
    assert.equal(meta[prefix + ':image'], published + 'og-image.png');
    assert.match(meta[prefix + ':image:alt'], /Patna/);
  }
  for (const [file, width, height] of [['og-image.png', 1200, 630], ['apple-touch-icon.png', 180, 180]]) {
    const response = await fetch(preview + file);
    assert.equal(response.headers.get('content-type'), 'image/png');
    const png = Buffer.from(await response.arrayBuffer());
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(png.readUInt32BE(20), height);
  }
  for (const file of ['favicon.svg', 'apple-touch-icon.png', 'site.webmanifest']) {
    assert.ok(html.includes('href="./' + file + '"'));
  }
  const icon = await fetch(preview + 'favicon.svg');
  assert.match(icon.headers.get('content-type'), /^image\/svg\+xml/);
  const response = await fetch(preview + 'site.webmanifest');
  assert.match(response.headers.get('content-type'), /^application\/manifest\+json/);
  const manifest = await response.json();
  assert.equal(manifest.theme_color, meta['theme-color']);
  assert.equal(new URL(manifest.start_url, published).href, published);
});

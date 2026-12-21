import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { get } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { previewServer } from '../scripts/serve.mjs';

test('preview serves only static files under the site directory', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'patna-preview-'));
  const site = join(directory, 'site');
  await mkdir(site);
  await writeFile(join(site, 'index.html'), 'preview');
  await writeFile(join(directory, 'private.json'), '{}');
  const server = previewServer(site);
  t.after(async () => {
    server.close();
    await rm(directory, { recursive: true, force: true });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/`;
  assert.equal(await (await fetch(url)).text(), 'preview');
  const script = 'export const sample = 1;\n'.repeat(64);
  await writeFile(join(site, 'sample.js'), script);
  for (const encoding of ['gzip', 'identity', 'gzip;q=0']) {
    const response = await fetch(url + 'sample.js', { headers: { 'Accept-Encoding': encoding } });
    assert.equal(response.headers.get('content-encoding'), encoding === 'gzip' ? 'gzip' : null);
    assert.equal(response.headers.get('vary'), 'Accept-Encoding');
    assert.equal(response.headers.get('cache-control'), 'no-cache');
    assert.equal(await response.text(), script);
  }
  assert.equal((await fetch(url, { method: 'POST' })).status, 405);
  // Send the original request target without fetch normalizing dot segments.
  for (const path of [
    '/../private.json', '/%2e%2e/private.json', '/%2e%2e%2fprivate.json', '/..%5Cprivate.json',
    '/%252e%252e%252fprivate.json', '//private.json', '/%', '/missing.js',
    '/index.html%00.js',
  ]) {
    const [response] = await once(get(url, { path }), 'response');
    response.resume();
    assert.equal(response.statusCode, 404, path);
  }

  await t.test('rejects links outside the site and a linked site root', async t => {
    const outside = join(site, 'outside');
    try {
      await symlink(directory, outside, 'junction');
    } catch (error) {
      if (error.code === 'EPERM') return t.skip('Filesystem forbids links');
      throw error;
    }
    for (const path of ['outside/private.json', 'outside%2Fprivate.json']) {
      assert.equal((await fetch(url + path)).status, 404);
    }
    const linked = previewServer(outside + '/');
    t.after(() => linked.close());
    linked.listen(0, '127.0.0.1');
    await once(linked, 'listening');
    const response = await fetch(`http://127.0.0.1:${linked.address().port}/private.json`);
    assert.equal(response.status, 404);
  });
});

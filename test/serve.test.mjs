import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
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
  assert.equal((await fetch(url, { method: 'POST' })).status, 405);
  for (const path of ['%2e%2e%2fprivate.json', '..%5Cprivate.json', '%', 'missing.js']) {
    assert.equal((await fetch(url + path)).status, 404);
  }
});

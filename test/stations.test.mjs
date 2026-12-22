import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { now } from '../fixtures/patna.mjs';
import { stationResponse, fakeRequest } from '../fixtures/stations.mjs';
import { refresh } from '../scripts/refresh.mjs';
import { readStations } from '../scripts/openaq.mjs';
import { validateSnapshot } from '../site/js/snapshot.js';

const marker = 'synthetic-echo-marker';
async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), 'patna-stations-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return { path: join(dir, 'data.json'), clock: () => now * 1000, env: { OPENAQ_API_KEY: marker } };
}

test('send the key only to OpenAQ and exclude it from all files, even temporary writes', async t => {
  const options = await setup(t);
  const requests = [];
  const data = await refresh({
    ...options,
    request: async (url, init) => {
      requests.push({ url, init });
      if (!url.includes('openaq.org')) return fakeRequest(url);
      const body = stationResponse(url);
      body.echo = marker;
      body.results[0].extra = marker;
      return Response.json(body);
    },
    write: async (path, content, flags) => {
      assert.ok(!content.includes(marker));
      await writeFile(path, content, flags);
    },
  });
  assert.equal(requests.length, 19);
  for (const { url, init } of requests) {
    assert.ok(!url.includes(marker));
    assert.equal(init.redirect, 'error');
    if (new URL(url).origin === 'https://api.openaq.org') {
      assert.equal(init.headers['X-API-Key'], marker);
    } else assert.equal(init.headers, undefined);
  }
  assert.equal(data.stations.length, 6);
  assert.equal(data.stations[0].latest.pm10, null);
  assert.equal(data.stations[3].id, 10670);
  assert.equal(data.stations[3].latest.pm10.time, now - 900);
  assert.equal(data.stations[3].rows.at(-1).time, now);
  const saved = await readFile(options.path, 'utf8');
  assert.ok(!saved.includes(marker));
  assert.deepEqual(validateSnapshot(JSON.parse(saved)), data);
  data.stations[3].rows[20].time++;
  assert.throws(() => validateSnapshot(data), /station/);
});

test('even a key matching an allowed output value stops the write before creating a file', async t => {
  const options = await setup(t);
  options.env.OPENAQ_API_KEY = 'cams_global';
  await assert.rejects(refresh({ ...options, request: fakeRequest }), /Unsafe snapshot/);
  assert.deepEqual(await readdir(join(options.path, '..')), []);
});

test('missing key, errors and throttling publish models only and allow recovery', async t => {
  const options = await setup(t);
  for (const status of [0, 401, 429, 500]) {
    let calls = 0;
    const data = await refresh({
      ...options, env: status ? options.env : {},
      request: async url => {
        if (!url.includes('openaq.org')) return fakeRequest(url);
        calls++;
        return new Response(marker, { status });
      },
    });
    assert.equal(calls, status === 500 ? 6 : status ? 1 : 0);
    assert.deepEqual(data.stations, []);
    assert.ok(data.bihta.rows.length);
    assert.ok(!(await readFile(options.path, 'utf8')).includes(marker));
  }
  assert.equal((await refresh({ ...options, request: fakeRequest })).stations.length, 6);
});

test('reject mismatched, duplicate, malformed or oversized records without losing other locations', async () => {
  const records = await readStations(async url => {
    const { results } = stationResponse(url);
    if (url.includes('12235337')) results[0].parameter.units = 'ppm';
    if (url.includes('12236102')) results.push(results[0]);
    if (url.includes('10697/latest')) results[0].locationsId = 1;
    if (url.includes('12236182')) return new Response(' '.repeat(512 * 1024 + 1));
    if (url.includes('12236191')) results[0].period.datetimeTo.utc = 'bad';
    if (url.includes('12236093')) {
      results.at(-1).value = null;
      results.at(-2).value = -1;
      results.at(-3).flagInfo = { hasFlags: true };
      results.splice(-4, 1);
    }
    return Response.json({ results });
  }, marker, now, 20000);
  assert.deepEqual(records.map(item => item.id), [10670]);
  assert.ok(records[0].rows.slice(-4).every(row => row.pm2_5 === null && row.pm10 === 70));
});

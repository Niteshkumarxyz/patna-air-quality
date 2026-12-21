import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { refresh } from '../scripts/refresh.mjs';
import { validateSnapshot } from '../site/js/snapshot.js';
import { responseData, now, fetchedAt } from './fixtures/patna.mjs';

async function setup(t) {
  const directory = await mkdtemp(join(tmpdir(), 'patna-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, 'patna.json');
  const options = { path, clock: () => now * 1000, request: async () => Response.json(responseData()) };
  await refresh(options);
  const original = await readFile(path);
  const { mtimeMs } = await stat(path);
  async function checkFailure(overrides) {
    await assert.rejects(refresh({ ...options, ...overrides }));
    assert.deepEqual(await readFile(path), original);
    assert.equal((await stat(path)).mtimeMs, mtimeMs);
    assert.deepEqual(await readdir(directory), ['patna.json']);
  }
  return { options, checkFailure, original };
}

test('seed, validate on read, refuse a rollback, then replace with newer data', async t => {
  const { options, checkFailure, original } = await setup(t);
  const first = validateSnapshot(JSON.parse(original));
  assert.equal(first.fetchedAt, fetchedAt);
  assert.equal(first.rows.length, 120);
  assert.equal(first.rows[36].time, now);
  assert.throws(() => validateSnapshot({ ...first, version: 2 }));
  assert.throws(() => validateSnapshot({ ...first, sources: {} }));
  assert.throws(() => validateSnapshot({ ...first, fetchedAt: 'invalid' }));
  await checkFailure({ clock: () => (now - 1) * 1000 });
  await checkFailure({ replace: async () => { throw new Error('rename failed'); } });
  const result = await refresh({
    ...options,
    clock: () => (now + 1) * 1000,
    request: async url => {
      assert.equal(url, 'https://air-quality-api.open-meteo.com/v1/air-quality'
        + '?latitude=25.5941&longitude=85.1376&hourly=pm2_5,pm10&domains=cams_global'
        + '&past_days=1&forecast_days=4&timezone=GMT&timeformat=unixtime');
      return Response.json(responseData());
    },
  });
  assert.ok(result.fetchedAt > first.fetchedAt);
  assert.deepEqual(JSON.parse(await readFile(options.path)), result);
});

test('HTTP, JSON and timeout failures preserve bytes and timestamps', async t => {
  const { checkFailure } = await setup(t);
  for (const status of [429, 500]) {
    await checkFailure({ request: async () => Response.json(responseData(), { status }) });
  }
  await checkFailure({ request: async () => new Response('{') });
  await checkFailure({
    timeout: 5,
    request: (_, { signal }) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(Response.json(responseData())), 500);
      signal.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(signal.reason);
      });
    }),
  });
});

test('malformed or misplaced data never replace the saved forecast', async t => {
  const { checkFailure } = await setup(t);
  for (const damage of [
    data => { data.timezone = 'IST'; },
    data => { data.utc_offset_seconds = 19800; },
    data => { data.latitude = 28; },
    data => { data.longitude = null; },
    data => { data.hourly_units.pm10 = 'ppm'; },
    data => { data.hourly_units.time = 'iso8601'; },
    data => { data.hourly.pm2_5.pop(); },
    data => { for (const values of Object.values(data.hourly)) values.pop(); },
    data => { data.hourly.pm10[4] = null; },
    data => { data.hourly.pm2_5[8] = -1; },
    data => { data.hourly.pm10[15] = Infinity; },
    data => { data.hourly.time[8] += 60; },
    data => { data.hourly.time[3] = data.hourly.time[2]; },
    data => { data.hourly.time = data.hourly.time.map(time => time - 86400); },
  ]) {
    const data = responseData();
    damage(data);
    await checkFailure({ request: async () => ({ ok: true, json: async () => data }) });
  }
});

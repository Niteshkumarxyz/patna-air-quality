import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { refresh } from '../scripts/refresh.mjs';
import { normalize, validateSnapshot } from '../site/js/snapshot.js';
import { responseData, bihtaData, now, fetchedAt } from '../fixtures/patna.mjs';

async function setup(t) {
  const directory = await mkdtemp(join(tmpdir(), 'patna-test-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const path = join(directory, 'patna.json');
  const options = { path, env: {}, clock: () => now * 1000, request: async url => Response.json(responseData(url)) };
  await refresh(options);
  const original = await readFile(path);
  const { mtimeMs } = await stat(path);
  async function checkFailure(overrides, expected) {
    const attempt = { ...options, clock: () => (now + 1) * 1000, ...overrides };
    await assert.rejects(refresh(attempt), expected);
    const saved = await readFile(path);
    assert.deepEqual(saved, original);
    assert.equal(JSON.parse(saved).fetchedAt, fetchedAt);
    assert.equal((await stat(path)).mtimeMs, mtimeMs);
    assert.deepEqual(await readdir(directory), ['patna.json']);
  }
  return { options, checkFailure, original };
}

test('seed, validate on read, refuse a rollback, then replace with newer data', async t => {
  const { options, checkFailure, original } = await setup(t);
  const first = validateSnapshot(JSON.parse(original));
  assert.equal(first.fetchedAt, fetchedAt);
  assert.equal(first.rows.length, 505);
  assert.equal(first.rows[396].time, now);
  assert.throws(() => validateSnapshot({ ...first, version: 3 }));
  assert.throws(() => validateSnapshot({ ...first, sources: {} }));
  assert.throws(() => validateSnapshot({ ...first, fetchedAt: 'invalid' }));
  await checkFailure({ clock: () => (now - 1) * 1000 }, /older download/);
  const result = await refresh({
    ...options,
    clock: () => (now + 1) * 1000,
    request: async (url, options) => {
      assert.equal(options.redirect, 'error');
      const point = url.includes('84.87') ? '25.56194&longitude=84.87' : '25.5941&longitude=85.1376';
      assert.equal(url, 'https://air-quality-api.open-meteo.com/v1/air-quality'
        + '?latitude=' + point + '&hourly=pm2_5,pm10&domains=cams_global'
        + '&past_days=16&forecast_days=7&timezone=GMT&timeformat=unixtime');
      return Response.json(responseData(url));
    },
  });
  assert.ok(result.fetchedAt > first.fetchedAt);
  assert.deepEqual(JSON.parse(await readFile(options.path)), result);
});

for (const status of [206, 429, 500]) {
  test(`HTTP ${status} preserves the saved file and timestamps`, async t => {
    const { checkFailure } = await setup(t);
    await checkFailure({ request: async () => Response.json(responseData(), { status }) },
      { message: `Open-Meteo HTTP ${status}` });
  });
}

test('invalid JSON preserves the saved file and timestamps', async t => {
  const { checkFailure } = await setup(t);
  await checkFailure({ request: async () => new Response('{') }, SyntaxError);
});

test('oversized JSON without a content length preserves the last download', async t => {
  const { checkFailure } = await setup(t);
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(JSON.stringify(responseData())));
      controller.enqueue(new TextEncoder().encode(' '.repeat(65536)));
      controller.close();
    },
  });
  await checkFailure({ request: async () => new Response(stream) }, /too large/);
});

test('timeout aborts the request and preserves the saved file and timestamps', async t => {
  const { checkFailure } = await setup(t);
  await checkFailure({
    timeout: 5,
    request: (_, { signal }) => new Promise((resolve, reject) => {
      const timer = setTimeout(() => resolve(Response.json(responseData())), 500);
      signal.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(signal.reason);
      });
    }),
  }, { name: 'TimeoutError' });
});

test('partial write failure removes the temporary file and preserves the old download', async t => {
  const { checkFailure } = await setup(t);
  await checkFailure({
    write: async (path, content, options) => {
      await writeFile(path, content.slice(0, 32), options);
      throw new Error('disk full');
    },
  }, /disk full/);
});

test('rename failure removes the temporary file and preserves the old download', async t => {
  const { checkFailure } = await setup(t);
  await checkFailure({ replace: async () => { throw new Error('rename failed'); } }, /rename failed/);
});

for (const [problem, damage, expected] of [
  ['explicit API error', data => { data.error = true; }, /forecast response/],
  ['conflicting domain', data => { data.domain = 'cams_europe'; }, /forecast response/],
  ['conflicting domains', data => { data.domains = 'auto'; }, /forecast response/],
  ['markup in PM', data => { data.hourly.pm10[4] = '<b>10</b>'; }, /row 4/],
  ['wrong timezone', data => { data.timezone = 'IST'; }, /timezone/],
  ['wrong UTC offset', data => { data.utc_offset_seconds = 19800; }, /timezone/],
  ['wrong latitude', data => { data.latitude = 28; }, /outside Patna/],
  ['wrong longitude', data => { data.longitude = 80; }, /outside Patna/],
  ['missing longitude', data => { data.longitude = null; }, /outside Patna/],
  ['wrong time unit', data => { data.hourly_units.time = 'iso8601'; }, /units/],
  ['mismatched arrays', data => { data.hourly.pm2_5.pop(); }, /Incomplete series/],
  ['truncated response', data => {
    for (const values of Object.values(data.hourly)) values.pop();
  }, /Incomplete series/],
  ['misaligned time', data => { data.hourly.time[8] += 60; }, /row 8/],
  ['missing hour', data => {
    data.hourly.time = data.hourly.time.map((time, i) => i < 40 ? time : time + 3600);
  }, /row 40/],
  ['duplicate hour', data => { data.hourly.time[3] = data.hourly.time[2]; }, /row 3/],
  ['previous day', data => {
    data.hourly.time = data.hourly.time.map(time => time - 86400);
  }, /row 0/],
]) {
  test(`${problem} preserves the saved file and timestamps`, async t => {
    const { checkFailure } = await setup(t);
    const data = responseData();
    damage(data);
    await checkFailure({ request: async () => Response.json(data) }, expected);
  });
}

for (const key of ['pm2_5', 'pm10']) {
  test(`wrong ${key} units preserve the saved file and timestamps`, async t => {
    const { checkFailure } = await setup(t);
    const data = responseData();
    data.hourly_units[key] = 'ppm';
    await checkFailure({ request: async () => Response.json(data) }, /units/);
  });

  for (const value of [null, -1, 1e308, Infinity, NaN]) {
    test(`${key} of ${value} preserves the saved file and timestamps`, async t => {
      const { checkFailure } = await setup(t);
      const data = responseData();
      data.hourly[key][15] = value;
      // Check non-finite inputs directly as well, before JSON turns them into null.
      assert.throws(() => normalize(data, fetchedAt, bihtaData()), /row 15/);
      await checkFailure({ request: async () => Response.json(data) }, /row 15/);
    });
  }
}

test('both points trim only trailing empty hours and require full model history', async t => {
  const { checkFailure } = await setup(t);
  const data = bihtaData();
  const snapshot = normalize(responseData(), fetchedAt, data);
  assert.equal(snapshot.bihta.rows.length, 505);
  assert.equal(snapshot.bihta.rows.at(-1).time, now + 108 * 3600);
  for (const key of ['pm2_5', 'pm10']) data.hourly[key].fill(null, 420);
  await checkFailure({ request: async url => Response.json(url.includes('84.87') ? data : responseData()) },
    /Insufficient coverage/);
  data.hourly.pm10[500] = 50;
  assert.throws(() => normalize(responseData(), fetchedAt, data), /row 420/);
});

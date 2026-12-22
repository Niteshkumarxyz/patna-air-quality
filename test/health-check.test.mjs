import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fetchedAt, now, responseData, bihtaData } from '../fixtures/patna.mjs';
import { fakeRequest } from '../fixtures/stations.mjs';
import { healthCheck } from '../scripts/health-check.mjs';
import { readStations } from '../scripts/openaq.mjs';
import { normalize } from '../site/js/snapshot.js';

async function setup(t) {
  const directory = await mkdtemp(join(tmpdir(), 'patna-probe-'));
  const sample = join(directory, 'sample.json');
  const data = normalize(responseData(), fetchedAt, bihtaData());
  const original = JSON.stringify(data);
  await writeFile(sample, original);
  t.after(async () => {
    try {
      assert.deepEqual(await readdir(directory), ['sample.json']);
      assert.equal(await readFile(sample, 'utf8'), original);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
  const request = async (url, init) => {
    if (new URL(url).hostname !== 'niteshkumarxyz.github.io') return fakeRequest(url);
    assert.equal(init.headers, undefined);
    assert.equal(init.redirect, 'error');
    return Response.json(data);
  };
  return { data, options: { directory, sample, request, clock: () => now * 1000, env: {} } };
}

test('a temporary keyless refresh and live station coverage are independent', async t => {
  const { data, options } = await setup(t);
  data.stations = await readStations(fakeRequest, 'fixture', now, 20000);
  const report = await healthCheck(options);
  assert.equal(report.stationAccess, 'keyless');
  assert.equal(report.local.stations, 0);
  assert.equal(report.live.stations, 6);
  assert.equal(report.live.bihtaHours, 505);
  assert.equal(report.live.fetchedAt, fetchedAt);
  for (const [seconds, state] of [[-1, 'future'], [43200, 'current'], [43201, 'stale']]) {
    const { live } = await healthCheck({ ...options, clock: () => (now + seconds) * 1000 });
    assert.equal(live.ageSeconds, seconds);
    assert.equal(live.freshness, state);
  }
});

test('report each failure separately, omit secrets and recover on the next check', async t => {
  const { data, options } = await setup(t);
  const marker = 'synthetic-echo-marker';
  options.env.OPENAQ_API_KEY = marker;
  const failed = await healthCheck({
    ...options,
    request: (url, init) => {
      if (url.includes('open-meteo.com')) throw new Error(marker);
      return options.request(url, init);
    },
  });
  assert.ok(failed.localError);
  assert.equal(failed.live.freshness, 'current');
  assert.ok(!JSON.stringify(failed).includes(marker));
  data.stations = [null];
  const invalid = await healthCheck(options);
  assert.ok(invalid.liveError);
  assert.equal(invalid.local.stations, 6);
  assert.ok(!JSON.stringify(invalid).includes(marker));
  data.stations = [];
  assert.equal((await healthCheck(options)).live.stations, 0);
});

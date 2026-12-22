import { copyFile, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stations } from '../site/js/places.js';
import { validateSnapshot } from '../site/js/snapshot.js';
import { checkAqi } from './check-aqi.mjs';
import { readJson } from './read-json.mjs';
import { refresh } from './refresh.mjs';

const published = 'https://niteshkumarxyz.github.io/patna-air-quality/data/patna.json';

function summary(data, now) {
  const { rows, bihta, fetchedAt, stations: records } = validateSnapshot(data);
  if (!bihta) throw new Error('Missing Bihta grid');
  checkAqi(rows);
  checkAqi(bihta.rows);
  const age = now - Date.parse(fetchedAt);
  return {
    fetchedAt,
    ageSeconds: Math.floor(age / 1000),
    freshness: age < 0 ? 'future' : age > 12 * 3600000 ? 'stale' : 'current',
    patnaHours: rows.length,
    bihtaHours: bihta.rows.length,
    stations: records.length,
    expectedStations: stations.length,
  };
}

export async function healthCheck({
  sample = new URL('../site/data/patna.json', import.meta.url),
  directory = tmpdir(),
  request = fetch,
  clock = Date.now,
  env = process.env,
} = {}) {
  const report = { stationAccess: env.OPENAQ_API_KEY?.trim() ? 'configured' : 'keyless' };
  // Keep provider failures independent of the public site check. Never log
  // exceptions, which may contain request details or untrusted response text.
  try {
    const folder = await mkdtemp(join(directory, 'patna-health-'));
    try {
      const path = join(folder, 'patna.json');
      await copyFile(sample, path);
      await refresh({ path, request, clock, env });
      report.local = summary(JSON.parse(await readFile(path, 'utf8')), clock());
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  } catch {
    report.localError = 'Temporary refresh, validation or cleanup failed';
  }
  try {
    const response = await request(published, {
      cache: 'no-cache', redirect: 'error', signal: AbortSignal.timeout(20000),
    });
    const data = await readJson(response, 'Pages', 512);
    const now = clock();
    report.checkedAt = new Date(now).toISOString();
    report.live = summary(data, now);
  } catch {
    report.liveError = 'Pages download or validation failed';
  }
  return report;
}

if (import.meta.main) {
  const report = await healthCheck();
  console.log(JSON.stringify(report, null, 2));
  if (report.localError || report.liveError || report.live.freshness !== 'current') process.exitCode = 1;
}

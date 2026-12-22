import { randomUUID } from 'node:crypto';
import { readJson } from './read-json.mjs';
import { readStations } from './openaq.mjs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { domain, normalize, validateSnapshot } from '../site/js/snapshot.js';
import { patna, bihta } from '../site/js/places.js';

const destination = fileURLToPath(new URL('../site/data/patna.json', import.meta.url));
const endpoint = point => 'https://air-quality-api.open-meteo.com/v1/air-quality'
  + `?latitude=${point.latitude}&longitude=${point.longitude}&hourly=pm2_5,pm10`
  + `&domains=${domain}&past_days=16&forecast_days=7&timezone=GMT&timeformat=unixtime`;

async function readPrevious(path) {
  try {
    return validateSnapshot(JSON.parse(await readFile(path, 'utf8')));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

export async function refresh({
  path = destination,
  request = fetch,
  env = process.env,
  clock = Date.now,
  timeout = 20000,
  write = writeFile,
  replace = rename,
} = {}) {
  const previous = await readPrevious(path);
  const data = [];
  for (const point of [patna, bihta]) {
    const response = await request(endpoint(point), {
      signal: AbortSignal.timeout(timeout),
      redirect: 'error',
    });
    data.push(await readJson(response, 'Open-Meteo', 64));
  }
  const fetchedAt = new Date(clock()).toISOString();
  const snapshot = normalize(data[0], fetchedAt, data[1], previous);

  const key = env.OPENAQ_API_KEY?.trim();
  snapshot.stations = await readStations(request, key, Math.floor(Date.parse(fetchedAt) / 1000), timeout);
  validateSnapshot(snapshot, previous);
  const content = JSON.stringify(snapshot) + '\n';
  if (key && content.includes(key)) throw new Error('Unsafe snapshot');

  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await write(temporary, content, { flag: 'wx' });
    await replace(temporary, path);
  } catch (error) {
    await rm(temporary, { force: true });
    throw error;
  }
  return snapshot;
}

if (import.meta.main) {
  try {
    const snapshot = await refresh();
    if (snapshot.stations.length < 6) console.warn('Some or all stations unavailable');
    console.log(`Saved ${snapshot.rows.length} hours for Patna at ${snapshot.fetchedAt}`);
  } catch (error) {
    const message = error instanceof SyntaxError ? 'Invalid JSON' : error.message;
    const key = process.env.OPENAQ_API_KEY?.trim();
    console.error('Refresh failed:', key && message.includes(key) ? 'Download rejected' : message);
    process.exitCode = 1;
  }
}

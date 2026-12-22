import { randomUUID } from 'node:crypto';
import { Buffer } from 'node:buffer';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { domain, normalize, validateSnapshot } from '../site/js/snapshot.js';
import { patna, bihta } from '../site/js/places.js';

const destination = fileURLToPath(new URL('../site/data/patna.json', import.meta.url));
const endpoint = point => 'https://air-quality-api.open-meteo.com/v1/air-quality'
  + `?latitude=${point.latitude}&longitude=${point.longitude}&hourly=pm2_5,pm10`
  + `&domains=${domain}&past_days=16&forecast_days=7&timezone=GMT&timeformat=unixtime`;

async function readForecast(response) {
  if (response.status !== 200) throw new Error(`Open-Meteo HTTP ${response.status}`);
  // Bound decoded bytes even without Content-Length.
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.byteLength;
    if (size > 64 * 1024) throw new Error('Forecast response too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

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
    data.push(await readForecast(response));
  }
  const fetchedAt = new Date(clock()).toISOString();
  const snapshot = normalize(data[0], fetchedAt, data[1], previous);

  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await write(temporary, JSON.stringify(snapshot) + '\n', { flag: 'wx' });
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
    console.log(`Saved ${snapshot.rows.length} hours for Patna at ${snapshot.fetchedAt}`);
  } catch (error) {
    console.error('Refresh failed:', error instanceof SyntaxError ? 'Invalid JSON' : error.message,
      error.cause?.code ?? '');
    process.exitCode = 1;
  }
}

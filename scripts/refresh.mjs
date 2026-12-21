import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { domain, normalize, patna, validateSnapshot } from '../site/js/snapshot.js';

const destination = fileURLToPath(new URL('../site/data/patna.json', import.meta.url));
const endpoint = 'https://air-quality-api.open-meteo.com/v1/air-quality'
  + `?latitude=${patna.latitude}&longitude=${patna.longitude}&hourly=pm2_5,pm10`
  + `&domains=${domain}&past_days=1&forecast_days=4&timezone=GMT&timeformat=unixtime`;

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
  const response = await request(endpoint, {
    signal: AbortSignal.timeout(timeout),
    redirect: 'error',
  });
  if (!response.ok) throw new Error(`Open-Meteo HTTP ${response.status}`);
  const data = await response.json();
  const fetchedAt = new Date(clock()).toISOString();
  const snapshot = normalize(data, fetchedAt, await readPrevious(path));

  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    await write(temporary, JSON.stringify(snapshot, null, 2) + '\n', { flag: 'wx' });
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

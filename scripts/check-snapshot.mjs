import { readFile } from 'node:fs/promises';
import { checkAqi } from './check-aqi.mjs';
import { validateSnapshot } from '../site/js/snapshot.js';

const path = new URL('../site/data/patna.json', import.meta.url);
const data = validateSnapshot(JSON.parse(await readFile(path, 'utf8')));
for (const { rows } of [data, data.bihta].filter(Boolean)) {
  checkAqi(rows);
  const first = new Date(rows[0].time * 1000).toISOString();
  const last = new Date(rows.at(-1).time * 1000).toISOString();
  console.log(data.fetchedAt, rows.length, 'hours', first, 'to', last);
}
console.log(data.stations?.length ?? 0, 'of 6 stations available');

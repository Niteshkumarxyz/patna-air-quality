import { readFile } from 'node:fs/promises';
import { validateSnapshot } from '../site/js/snapshot.js';

const path = new URL('../site/data/patna.json', import.meta.url);
const { fetchedAt, rows } = validateSnapshot(JSON.parse(await readFile(path, 'utf8')));
const first = new Date(rows[0].time * 1000).toISOString();
const last = new Date(rows.at(-1).time * 1000).toISOString();
console.log(fetchedAt, rows.length, 'hours', first, 'to', last);

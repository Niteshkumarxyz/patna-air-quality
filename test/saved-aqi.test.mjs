import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { estimateAt } from '../site/js/aqi.js';

// Independent piecewise formulas from docs/UNDERSTAND.md. A value of 401
// marks the open band for comparison only, never a precise Severe score.
function fineIndex(c) {
  if (c <= 30) return c * 50 / 30;
  if (c <= 60) return 51 + (c - 31) * 49 / 29;
  if (c <= 90) return 101 + (c - 61) * 99 / 29;
  if (c <= 120) return 201 + (c - 91) * 99 / 29;
  if (c <= 250) return 301 + (c - 121) * 99 / 129;
  return 401;
}

function coarseIndex(c) {
  if (c <= 100) return c;
  if (c <= 250) return 101 + (c - 101) * 99 / 149;
  if (c <= 350) return c - 50;
  if (c <= 430) return 301 + (c - 351) * 99 / 79;
  return 401;
}

function roundedMean(window, key) {
  // Sum as integers at the precision of the saved decimals to preserve exact halves.
  const values = window.map(row => row[key]);
  const places = Math.max(...values.map(value => String(value).split('.')[1]?.length ?? 0));
  const scale = 10 ** places;
  const total = values.reduce((sum, value) => sum + Math.round(value * scale), 0);
  return Math.round(total / (24 * scale));
}

test('every saved hour agrees with an independent 24-hour AQI calculation', async () => {
  const path = new URL('../site/data/patna.json', import.meta.url);
  const { rows } = JSON.parse(await readFile(path, 'utf8'));
  assert.equal(rows.length, 120);
  for (const [i, row] of rows.entries()) {
    const label = new Date(row.time * 1000).toISOString();
    if (i > 0) assert.equal(row.time - rows[i - 1].time, 3600, label);
    const actual = estimateAt(rows, i);
    if (i < 23) {
      assert.equal(actual, null, label);
      continue;
    }
    const window = rows.slice(i - 23, i + 1);
    const fine = Math.round(fineIndex(roundedMean(window, 'pm2_5')));
    const coarse = Math.round(coarseIndex(roundedMean(window, 'pm10')));
    const score = Math.max(fine, coarse);
    assert.equal(actual?.aqi, score > 400 ? '401-500' : score, label);
  }
});

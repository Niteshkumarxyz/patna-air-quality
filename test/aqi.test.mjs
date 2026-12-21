import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateAt, subIndex } from '../site/js/aqi.js';

function series(pm2_5, pm10) {
  return Array.from({ length: 25 }, (_, i) => ({ time: i * 3600, pm2_5, pm10 }));
}

for (const [pollutant, edges] of [
  ['pm2_5', [0, 30, 31, 60, 61, 90, 91, 120, 121, 250, 251, 1e9]],
  ['pm10', [0, 50, 51, 100, 101, 250, 251, 350, 351, 430, 431, 1e9]],
]) {
  test(`${pollutant} sets the rolling AQI and category at every band edge`, () => {
    const scores = [0, 50, 51, 100, 101, 200, 201, 300, 301, 400, '401-500', '401-500'];
    const categories = ['good', 'satisfactory', 'moderate', 'poor', 'veryPoor', 'severe'];
    for (const [i, value] of edges.entries()) {
      const rows = series(0, 0);
      for (const row of rows) row[pollutant] = value;
      const result = estimateAt(rows, 23);
      assert.equal(subIndex(pollutant, value), scores[i], String(value));
      assert.equal(result.aqi, scores[i], String(value));
      assert.equal(result.category, categories[Math.floor(i / 2)], String(value));
    }
  });

  test(`${pollutant} rounds half units up at every category change`, () => {
    for (const [i, score] of [50, 100, 200, 300, 400].entries()) {
      const limit = edges[2 * i + 1];
      assert.equal(subIndex(pollutant, limit + 0.499), score);
      assert.equal(subIndex(pollutant, limit + 0.5), score === 400 ? '401-500' : score + 1);
    }
  });
}

test('CPCB PM2.5 interpolation example', () => {
  assert.equal(subIndex('pm2_5', 45), 75);
});

test('synthetic window reproducing the worked means gives 309, Very Poor', () => {
  const rows = series(132, 136.5);
  rows[23].pm2_5 = 141.1;
  const result = estimateAt(rows, 23);
  assert.equal(result.means.pm2_5.toFixed(3), '132.379');
  assert.equal(subIndex('pm10', result.means.pm10), 125);
  assert.equal(result.aqi, 309);
  assert.equal(result.category, 'veryPoor');
});

test('larger index, ties and either Severe pollutant', () => {
  assert.equal(estimateAt(series(30, 50), 23).aqi, 50);
  assert.equal(estimateAt(series(30, 350), 23).aqi, 300);
  assert.equal(estimateAt(series(251, 50), 23).aqi, '401-500');
  assert.equal(estimateAt(series(30, 431), 23).aqi, '401-500');
});

test('the first estimate needs 24 samples and a spike drops out after 24 hours', () => {
  const rows = series(0, 0);
  rows[0].pm2_5 = 720;
  assert.equal(estimateAt(rows.slice(0, 23), 22), null);
  assert.equal(estimateAt(rows.slice(0, 24), 23).aqi, 50);
  assert.equal(estimateAt(rows, 24).aqi, 0);
});

test('later samples cannot complete or change an earlier average', () => {
  const rows = series(30, 50);
  rows[24].pm2_5 = 1e6;
  rows[24].pm10 = 1e6;
  assert.equal(estimateAt(rows, 22), null);
  assert.deepEqual(estimateAt(rows, 23).means, { pm2_5: 30, pm10: 50 });
});

test('a missing middle hour invalidates even a window with 24 rows', () => {
  const rows = series(0, 0);
  rows.splice(12, 1);
  assert.equal(estimateAt(rows, 23), null);
});

test('invalid readings cannot stand in for zero', () => {
  const rows = series(0, 0);
  for (const value of [null, undefined, NaN, Infinity, -1, '0']) {
    rows[12].pm10 = value;
    assert.equal(estimateAt(rows, 23), null);
  }
});

test('average before rounding', () => {
  const rows = series(30.49, 0);
  rows[0].pm2_5 = 30.97;
  assert.equal(estimateAt(rows, 23).aqi, 51);
});

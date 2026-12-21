import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateAt, subIndex } from '../site/js/aqi.js';

function series(pm2_5, pm10) {
  return Array.from({ length: 25 }, (_, i) => ({ time: i * 3600, pm2_5, pm10 }));
}

test('both ends of all bounded CPCB bands and the open Severe band', () => {
  const expected = [0, 50, 51, 100, 101, 200, 201, 300, 301, 400, '401–500', '401–500'];
  const fine = [0, 30, 31, 60, 61, 90, 91, 120, 121, 250, 251, 1e9];
  const coarse = [0, 50, 51, 100, 101, 250, 251, 350, 351, 430, 431, 1e9];
  assert.deepEqual(fine.map(value => subIndex('pm2_5', value)), expected);
  assert.deepEqual(coarse.map(value => subIndex('pm10', value)), expected);
  assert.equal(subIndex('pm2_5', 45), 75);
  assert.equal(subIndex('pm2_5', 30.5), 51);
  assert.equal(subIndex('pm10', 430.5), '401–500');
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
  assert.equal(estimateAt(series(251, 50), 23).aqi, '401–500');
  assert.equal(estimateAt(series(30, 431), 23).aqi, '401–500');
});

test('24 consecutive valid hours required, without future leakage', () => {
  const rows = series(0, 0);
  rows[0].pm2_5 = 720;
  assert.equal(estimateAt(rows, 22), null);
  assert.equal(estimateAt(rows, 23).aqi, 50);
  assert.equal(estimateAt(rows, 24).aqi, 0);
  rows[24].pm10 = 1e6;
  assert.equal(estimateAt(rows, 23).aqi, 50);
  for (const value of [null, undefined, NaN, Infinity, -1, '0']) {
    rows[12].pm10 = value;
    assert.equal(estimateAt(rows, 23), null);
  }
  rows.splice(12, 1);
  assert.equal(estimateAt(rows, 23), null);
});

test('average before rounding', () => {
  const rows = series(30.49, 0);
  rows[0].pm2_5 = 30.97;
  assert.equal(estimateAt(rows, 23).aqi, 51);
});

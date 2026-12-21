import test from 'node:test';
import assert from 'node:assert/strict';
import { forecast, istFormatter } from '../site/js/forecast.js';
import { normalize } from '../site/js/snapshot.js';
import { now, fetchedAt, responseData } from './fixtures/patna.mjs';

const snapshot = () => normalize(responseData(), fetchedAt);

test('T through T+48 with IST half hours and midnight', () => {
  const { latest, hours } = forecast(snapshot(), now);
  assert.equal(forecast(snapshot(), now - 1).latest.time, now - 3600);
  assert.equal(latest.time, now);
  assert.equal(hours.length, 48);
  assert.equal(hours[0].time, now + 3600);
  assert.equal(hours.at(-1).time, now + 48 * 3600);
  for (const lang of ['en', 'hi']) {
    const format = istFormatter(lang);
    assert.match(format.format(hours[5].time * 1000), /21.*23:30/);
    assert.match(format.format(hours[6].time * 1000), /22.*00:30/);
  }
});

test('strict 12-hour limit, failed reread, clock rollback, gaps and expiry', () => {
  const data = snapshot();
  assert.equal(forecast(data, now + 43200).stale, false);
  assert.equal(forecast(data, now + 43201).stale, true);
  for (const view of [forecast(data, now + 43201), forecast(data, now, true), forecast(data, now - 1)]) {
    assert.equal(view.suggestions, null);
    assert.equal(view.hours.length, 48);
  }
  const last = data.rows.at(-1).time;
  const partial = forecast(data, last - 3600);
  assert.equal(partial.hours[0].time, last);
  assert.equal(partial.hours[1].aqi, null);
  assert.equal(partial.suggestions, null);
  for (const outside of [last + 3600, data.rows[0].time]) {
    const view = forecast(data, outside);
    assert.equal(view.latest.time, last);
    assert.equal(view.outside, true);
    assert.deepEqual(view.hours, []);
  }
});

test('rank separately by fine particles, coarse particles and then time', () => {
  const data = snapshot();
  const future = data.rows.slice(37);
  [15, 15, 11, 15, 1, 15].forEach((pm, i) => { future[i].pm2_5 = pm; });
  future[1].pm10 = 40;
  future[4].pm10 = 52;
  for (const row of future.slice(24)) row.pm2_5 = 70;
  future[30].pm2_5 = 60;
  const [first, second] = forecast(data, now).suggestions;
  assert.deepEqual(first.map(row => row.time), [2, 1, 0].map(i => future[i].time));
  assert.deepEqual(second.map(row => row.time), [future[30].time]);
});

test('flat, Poor and Severe blocks have no suggestions', () => {
  const data = snapshot();
  assert.deepEqual(forecast(data, now).suggestions, [[], []]);
  for (const value of [105, 350]) {
    for (const row of data.rows) row.pm2_5 = value;
    data.rows[38].pm2_5 = 10;
    assert.deepEqual(forecast(data, now).suggestions, [[], []]);
  }
});

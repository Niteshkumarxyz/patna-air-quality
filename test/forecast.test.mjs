import test from 'node:test';
import assert from 'node:assert/strict';
import { forecast, istFormatter } from '../site/js/forecast.js';
import { normalize } from '../site/js/snapshot.js';
import { now, fetchedAt, bihtaData, responseData } from '../fixtures/patna.mjs';

const snapshot = () => normalize(responseData(), fetchedAt, bihtaData());

test('T changes on the hour, with T+48 included and T+49 excluded', () => {
  const data = snapshot();
  const { latest, hours } = forecast(data, now);
  assert.equal(forecast(data, now - 1).latest.time, now - 3600);
  assert.equal(latest.time, now);
  assert.deepEqual(hours.map(row => row.time),
    Array.from({ length: 48 }, (_, i) => now + (i + 1) * 3600));
  const beyond = data.rows.find(row => row.time === now + 49 * 3600);
  beyond.pm2_5 = 0;
  beyond.pm10 = 0;
  assert.deepEqual(forecast(data, now).suggestions, [[], []]);
});

for (const zone of ['America/Los_Angeles', 'Pacific/Auckland']) {
  test(`English and Hindi keep IST half hours across New Year with device zone ${zone}`, t => {
    const original = process.env.TZ;
    t.after(() => {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    });
    process.env.TZ = zone;
    assert.equal(new Intl.DateTimeFormat().resolvedOptions().timeZone, zone);
    for (const lang of ['en', 'hi']) {
      const format = istFormatter(lang, { day: '2-digit', month: '2-digit', year: 'numeric' });
      function parts(hour) {
        const date = Date.UTC(2026, 11, 31, hour);
        const fields = Object.fromEntries(format.formatToParts(date).map(p => [p.type, p.value]));
        return [fields.year, fields.month, fields.day, fields.hour, fields.minute];
      }
      assert.deepEqual(parts(18), ['2026', '12', '31', '23', '30']);
      assert.deepEqual(parts(19), ['2027', '01', '01', '00', '30']);
    }
  });
}

test('a future download suppresses comparisons until the clock catches up', () => {
  const data = normalize(responseData(), new Date((now + 1) * 1000).toISOString(), bihtaData());
  const view = forecast(data, now);
  assert.equal(view.age, -1);
  assert.equal(view.clockBehind, true);
  assert.equal(view.stale, false);
  assert.equal(view.suggestions, null);
  assert.equal(view.hours.length, 48);
  assert.equal(forecast(data, now + 1).clockBehind, false);
  assert.deepEqual(forecast(data, now + 1).suggestions, [[], []]);
});

test('comparisons remain available at 12 hours and stop when stale or a reread fails', () => {
  const data = snapshot();
  const boundary = forecast(data, now + 43200);
  assert.equal(boundary.stale, false);
  assert.deepEqual(boundary.suggestions, [[], []]);
  assert.equal(forecast(data, now + 43201).stale, true);
  for (const view of [forecast(data, now + 43201), forecast(data, now, true)]) {
    assert.equal(view.suggestions, null);
    assert.equal(view.hours.length, 48);
  }
});

test('gaps and expiry keep only supported estimates', () => {
  const data = snapshot();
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
  const future = data.rows.slice(397);
  [15, 15, 11, 15, 1, 15].forEach((pm, i) => { future[i].pm2_5 = pm; });
  future[1].pm10 = 40;
  future[4].pm10 = 52;
  for (const row of future.slice(24)) row.pm2_5 = 70;
  future[30].pm2_5 = 60;
  const [first, second] = forecast(data, now).suggestions;
  assert.deepEqual(first.map(row => row.time), [2, 1, 0].map(i => future[i].time));
  assert.deepEqual(second.map(row => row.time), [future[30].time]);
});

test('a lower hour at the PM10 median qualifies at AQI 200 but not 201', () => {
  const data = snapshot();
  for (const row of data.rows) row.pm2_5 = 90;
  const candidate = data.rows[397];
  candidate.pm2_5 = 89;
  const moderate = forecast(data, now);
  assert.equal(moderate.hours[0].aqi, 200);
  assert.deepEqual(moderate.suggestions, [[moderate.hours[0]], []]);
  data.rows[396].pm2_5 += 13;
  const poor = forecast(data, now);
  assert.equal(poor.hours[0].aqi, 201);
  assert.deepEqual(poor.suggestions, [[], []]);
});

test('flat, Poor and Severe blocks have no suggestions', () => {
  const data = snapshot();
  assert.deepEqual(forecast(data, now).suggestions, [[], []]);
  for (const value of [105, 350]) {
    for (const row of data.rows) row.pm2_5 = value;
    data.rows[398].pm2_5 = 10;
    assert.deepEqual(forecast(data, now).suggestions, [[], []]);
  }
});

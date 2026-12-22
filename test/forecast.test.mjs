import test from 'node:test';
import assert from 'node:assert/strict';
import { HOUR } from '../site/js/aqi.js';
import { forecast, istFormatter, placeView } from '../site/js/forecast.js';
import { places } from '../site/js/places.js';
import { readStations } from '../scripts/openaq.mjs';
import { fakeRequest } from '../fixtures/stations.mjs';
import { normalize } from '../site/js/snapshot.js';
import { now, fetchedAt, bihtaData, responseData } from '../fixtures/patna.mjs';

const snapshot = () => normalize(responseData(), fetchedAt, bihtaData());

test('15 complete IST dates use daily concentrations, including the right side of midnight', async () => {
  const data = snapshot();
  const lastMidnight = Date.UTC(2026, 11, 20, 18, 30) / 1000;
  const yesterday = lastMidnight - 86400;
  const first = data.rows.findIndex(row => row.time > yesterday);
  data.rows[first - 1].pm2_5 = 999;
  data.rows[first + 24].pm2_5 = 999;
  const history = placeView(data, places[0], now).days;
  assert.equal(history.filter(item => item.daily).length, 15);
  assert.equal(history[14].date, yesterday);
  assert.equal(history[14].daily.means.pm2_5, 35);
  assert.equal(history[15].daily, null);
  assert.equal(history[14].hours[0].time, yesterday + 1800);

  data.stations = await readStations(fakeRequest, 'fixture', now, 20000);
  const muradpur = data.stations.find(record => record.id === 10670);
  for (const row of muradpur.rows) row.time -= 1800;
  const measured = placeView(data, places[0], now);
  assert.ok(measured.measured);
  assert.equal(measured.days[14].hours.at(-1).time, lastMidnight);
  assert.equal(measured.days[14].hours.length, 24);
  assert.equal(measured.days[14].daily.means.pm10, 70);
  for (const row of muradpur.rows.slice(-24)) row.pm2_5 = row.pm10 = null;
  const gap = placeView(data, places[0], now);
  assert.equal(gap.measured, false);
  assert.equal(gap.current.aqi, gap.latest.aqi);
  assert.ok(gap.record);
  assert.equal(gap.hours[0].time, now + 3600);
});

test('a lone reading after a ten-hour gap keeps the latest qualifying station estimate', async () => {
  const data = snapshot();
  data.stations = await readStations(fakeRequest, 'fixture', now, 20000);
  const { rows } = data.stations.find(record => record.id === 10670);
  // Reports at T-10 and T leave nine empty slots and only 15 readings at T.
  for (const row of rows.slice(-10, -1)) row.pm2_5 = row.pm10 = null;

  const view = placeView(data, places[0], now);
  assert.equal(view.measured, true);
  assert.equal(view.current.time, now - 10 * HOUR);
  assert.equal(view.current.aqi, 242);
  assert.equal(view.current.category, 'poor');
  assert.equal(view.latest.category, 'satisfactory');

  assert.equal(placeView(data, places[0], now + 2 * HOUR).measured, true);
  const expired = placeView(data, places[0], now + 2 * HOUR + 1);
  assert.equal(expired.measured, false);
  assert.equal(expired.current, expired.latest);
});

test('Bihta uses its own model grid, and no forecast exceeds five days', () => {
  const data = snapshot();
  for (const row of data.bihta.rows) row.pm10 = 400;
  const view = placeView(data, places.find(place => place.isBihta), now);
  assert.equal(view.nearby, false);
  assert.equal(view.current.pm10, 400);
  assert.equal(view.days[0].daily.means.pm10, 400);
  assert.equal(view.hours[0].pm10, 400);
  assert.equal(forecast(data, now - 86400).hours.length, 120);
});

test('T changes on the hour, all supported hours appear and only 48 affect suggestions', () => {
  const data = snapshot();
  const { latest, hours } = forecast(data, now);
  assert.equal(forecast(data, now - 1).latest.time, now - 3600);
  assert.equal(latest.time, now);
  assert.deepEqual(hours.map(row => row.time),
    Array.from({ length: 108 }, (_, i) => now + (i + 1) * 3600));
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
  assert.equal(view.hours.length, 108);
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
    assert.ok(view.hours.length >= 48);
  }
});

test('gaps and expiry keep only supported estimates', () => {
  const data = snapshot();
  const last = data.rows.at(-1).time;
  const partial = forecast(data, last - 3600);
  assert.equal(partial.hours[0].time, last);
  assert.equal(partial.hours.length, 1);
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

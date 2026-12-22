import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateAt } from '../site/js/aqi.js';
import { nearest, places, stations } from '../site/js/places.js';

test('all twelve bilingual reference points use the nearest station within 8 km', () => {
  assert.deepEqual(places.map(place => nearest(place).station.id),
    [10670, 10670, 5652, 10599, 7495, 7495, 10630, 10697, 5652, 10599, 10670, 10697]);
  for (const place of places) {
    const { station, km, nearby } = nearest(place);
    assert.ok(place.hi && place.en && station.en && station.hi);
    assert.equal(nearby, !place.isBihta);
    if (place.isBihta) assert.ok(km > 17 && km < 18);
  }
  assert.equal(nearest(stations[0]).km, 0);
});

test('station coverage counts each pollutant separately in a fixed 24-hour window', () => {
  const rows = Array.from({ length: 25 }, (_, i) => ({
    time: i * 3600, pm2_5: i < 16 ? 45 : null, pm10: i >= 8 ? 300 : null,
  }));
  assert.equal(estimateAt(rows, 23), null);
  assert.equal(estimateAt(rows, 23, true).aqi, 250);
  assert.deepEqual(estimateAt(rows, 24, true).means, { pm2_5: null, pm10: 300 });
  rows[8].pm10 = null;
  assert.equal(estimateAt(rows, 23, true).aqi, 75);
  rows[0].pm2_5 = null;
  assert.equal(estimateAt(rows, 23, true), null);
  rows[0].pm2_5 = 0;
  assert.equal(estimateAt(rows, 23, true).means.pm2_5, 675 / 16);
  rows[9].time += 60;
  assert.equal(estimateAt(rows, 23, true), null);
});

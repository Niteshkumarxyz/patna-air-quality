import test from 'node:test';
import { checkAqi } from '../scripts/check-aqi.mjs';
import { normalize } from '../site/js/snapshot.js';
import { responseData, fetchedAt, bihtaData } from '../fixtures/patna.mjs';

test('hourly AQI agrees with independent formulas across both model grids', () => {
  const data = responseData();
  const second = bihtaData();
  for (let i = 0; i < 505; i++) {
    data.hourly.pm2_5[i] = i * 0.6;
    second.hourly.pm10[i] = i + 0.5;
  }
  const snapshot = normalize(data, fetchedAt, second);
  checkAqi(snapshot.rows);
  checkAqi(snapshot.bihta.rows);
});

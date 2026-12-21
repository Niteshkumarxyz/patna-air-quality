import { HOUR, validPM } from './aqi.js';

export const patna = Object.freeze({ latitude: 25.5941, longitude: 85.1376 });
export const sources = Object.freeze({
  cams: 'https://atmosphere.copernicus.eu/',
  openMeteo: 'https://open-meteo.com/',
  licence: 'https://creativecommons.org/licenses/by/4.0/',
});
export const domain = 'cams_global';
const units = { time: 'unixtime', pm2_5: 'μg/m³', pm10: 'μg/m³' };
const rowCount = 120;

function matches(value, expected) {
  return Object.entries(expected).every(([key, item]) => value?.[key] === item);
}

export function validateSnapshot(snapshot, previous) {
  if (snapshot?.version !== 1 || snapshot.domain !== domain || snapshot.timezone !== 'GMT'
    || !matches(snapshot.requested, patna) || !matches(snapshot.sources, sources)
    || !matches(snapshot.units, units)) throw new Error('Unexpected forecast metadata');

  const { fetchedAt, returned, rows } = snapshot;
  for (const key of Object.keys(patna)) {
    // Allow the model to select a neighbouring grid centre.
    if (!Number.isFinite(returned?.[key]) || Math.abs(returned[key] - patna[key]) > 0.25) {
      throw new Error('Grid point outside Patna');
    }
  }
  const retrieved = Date.parse(fetchedAt);
  if (!Number.isFinite(retrieved) || new Date(retrieved).toISOString() !== fetchedAt
    || (previous && fetchedAt < previous.fetchedAt)) throw new Error('Invalid or older download');

  if (!Array.isArray(rows) || rows.length !== rowCount) throw new Error('Incomplete forecast');
  const hour = Math.floor(retrieved / 1000 / HOUR) * HOUR;
  const yesterday = (Math.floor(hour / (24 * HOUR)) - 1) * 24 * HOUR;
  for (const [i, row] of rows.entries()) {
    if (row?.time !== yesterday + i * HOUR || !validPM(row.pm2_5) || !validPM(row.pm10)) {
      throw new Error(`Invalid forecast row ${i}`);
    }
  }
  if (rows[0].time > hour - 23 * HOUR || rows.at(-1).time < hour + 48 * HOUR) {
    throw new Error('Insufficient coverage');
  }
  return snapshot;
}

export function normalize(response, fetchedAt, previous) {
  if (response?.error || (response?.domain !== undefined && response.domain !== domain)
    || (response?.domains !== undefined && response.domains !== domain)) {
    throw new Error('Unexpected forecast response');
  }
  if (response?.timezone !== 'GMT' || response.utc_offset_seconds !== 0
    || !matches(response.hourly_units, units)) throw new Error('Unexpected timezone or units');
  const { latitude, longitude, hourly } = response;
  for (const key of Object.keys(units)) {
    if (!Array.isArray(hourly?.[key]) || hourly[key].length !== rowCount) {
      throw new Error(`Incomplete series: ${key}`);
    }
  }
  return validateSnapshot({
    version: 1,
    fetchedAt,
    requested: patna,
    returned: { latitude, longitude },
    domain,
    sources,
    timezone: 'GMT',
    units,
    rows: hourly.time.map((time, i) => ({ time, pm2_5: hourly.pm2_5[i], pm10: hourly.pm10[i] })),
  }, previous);
}

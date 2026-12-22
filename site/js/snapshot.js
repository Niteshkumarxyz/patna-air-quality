import { HOUR, validPM } from './aqi.js';
import { validateStations } from './stations.js';
import { patna, bihta } from './places.js';

export const sources = Object.freeze({
  cams: 'https://atmosphere.copernicus.eu/',
  openMeteo: 'https://open-meteo.com/',
  licence: 'https://creativecommons.org/licenses/by/4.0/',
});
export const domain = 'cams_global';
const units = { time: 'unixtime', pm2_5: 'μg/m³', pm10: 'μg/m³' };
const rowCount = 23 * 24;

function matches(value, expected) {
  return Object.entries(expected).every(([key, item]) => value?.[key] === item);
}

export function validateSnapshot(snapshot, previous) {
  if (![1, 2].includes(snapshot?.version) || snapshot.domain !== domain || snapshot.timezone !== 'GMT'
    || !matches(snapshot.requested, patna) || !matches(snapshot.sources, sources)
    || !matches(snapshot.units, units)) throw new Error('Unexpected forecast metadata');

  const { fetchedAt } = snapshot;
  const retrieved = Date.parse(fetchedAt);
  if (!Number.isFinite(retrieved) || new Date(retrieved).toISOString() !== fetchedAt
    || (previous && fetchedAt < previous.fetchedAt)) throw new Error('Invalid or older download');

  const hour = Math.floor(retrieved / 1000 / HOUR) * HOUR;
  checkModel(snapshot, patna, hour, snapshot.version === 1);
  if (snapshot.version === 2) {
    checkModel(snapshot.bihta, bihta, hour, false);
    validateStations(snapshot.stations, retrieved / 1000);
  } else if (snapshot.stations || snapshot.bihta) {
    throw new Error('Unexpected legacy metadata');
  }
  return snapshot;
}

function checkModel(data, point, hour, legacy) {
  if (!matches(data?.requested, point)) throw new Error('Unexpected model point');
  const { returned, rows } = data;
  for (const key of Object.keys(point)) {
    if (!Number.isFinite(returned?.[key]) || Math.abs(returned[key] - point[key]) > 0.25) {
      throw new Error('Grid point outside Patna');
    }
  }
  if (!Array.isArray(rows) || !rows.length || rows.length > rowCount || (legacy && rows.length !== 120)) {
    throw new Error('Incomplete forecast');
  }
  const start = (Math.floor(hour / (24 * HOUR)) - (legacy ? 1 : 16)) * 24 * HOUR;
  for (const [i, row] of rows.entries()) {
    if (row?.time !== start + i * HOUR || !validPM(row.pm2_5) || !validPM(row.pm10)) {
      throw new Error(`Invalid forecast row ${i}`);
    }
  }
  if (rows[0].time > hour - 23 * HOUR || rows.at(-1).time < hour + 48 * HOUR) {
    throw new Error('Insufficient coverage');
  }
}

function model(response, requested) {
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
  const rows = hourly.time.map((time, i) => ({ time, pm2_5: hourly.pm2_5[i], pm10: hourly.pm10[i] }));
  for (const [i, row] of rows.entries()) {
    if (row.time !== rows[0].time + i * HOUR) throw new Error(`Invalid forecast row ${i}`);
  }
  // Only a contiguous, correctly timed null tail is outside the model horizon.
  while (rows.length && rows.at(-1).pm2_5 === null && rows.at(-1).pm10 === null) {
    rows.pop();
  }
  return { requested, returned: { latitude, longitude }, rows };
}

export function normalize(response, fetchedAt, second, previous) {
  return validateSnapshot({
    version: 2,
    stations: [],
    fetchedAt,
    ...model(response, patna),
    bihta: model(second, bihta),
    domain,
    sources,
    timezone: 'GMT',
    units,
  }, previous);
}

import { HOUR, validPM } from '../site/js/aqi.js';
import { stations } from '../site/js/places.js';
import { pollutants, stationStart, validateStation } from '../site/js/stations.js';
import { readJson } from './read-json.mjs';

const iso = seconds => new Date(seconds * 1000).toISOString();

function utc(value) {
  const seconds = Date.parse(value) / 1000;
  if (typeof value !== 'string' || !Number.isSafeInteger(seconds)
    || value.replace(/(?:\.0+)?(?:Z|\+00:00)$/, '.000Z') !== iso(seconds)) {
    throw new Error('Invalid station time');
  }
  return seconds;
}

function mergeHours(map, results, key, start, now) {
  const seen = new Set();
  for (const item of results) {
    const { parameter, period, value } = item;
    const end = utc(period.datetimeTo.utc);
    if (parameter.name !== (key === 'pm2_5' ? 'pm25' : 'pm10')
      || !['µg/m³', 'μg/m³'].includes(parameter.units)
      || end - utc(period.datetimeFrom.utc) !== HOUR || seen.has(end)
      || end < start || end > now || end % (HOUR / 2)) throw new Error('Invalid hourly record');
    seen.add(end);
    if (end === start || value === null || item.flagInfo?.hasFlags || value < 0) continue;
    if (!validPM(value)) throw new Error('Invalid measurement');
    if (!map.has(end)) map.set(end, { time: end, pm2_5: null, pm10: null });
    map.get(end)[key] = value;
  }
}

async function stationData(station, get, now) {
  const start = stationStart(now);
  const query = new URLSearchParams({ datetime_from: iso(start), datetime_to: iso(now), limit: 500 });
  const map = new Map();
  for (const key of pollutants) {
    const sensor = station[key];
    if (sensor) mergeHours(map, await get(`sensors/${sensor}/hours?${query}`, 512, 409), key, start, now);
  }
  if (!map.size) throw new Error('No hourly data');
  const first = Math.min(...map.keys());
  const rows = [];
  // Preserve gaps, including missing hours at the end of a day.
  for (let time = start + (first - start) % HOUR; time <= now; time += HOUR) {
    if (time === start) continue;
    rows.push(map.get(time) ?? { time, pm2_5: null, pm10: null });
    map.delete(time);
  }
  if (map.size) throw new Error('Inconsistent station hours');

  const latest = { pm2_5: null, pm10: null };
  for (const item of await get(`locations/${station.id}/latest`, 16, 100)) {
    if (item.locationsId !== station.id) throw new Error('Wrong location');
    const key = pollutants.find(name => station[name] && station[name] === item.sensorsId);
    if (!key) continue;
    const time = utc(item.datetime.utc);
    if (time <= start || time > now || item.value === null || item.value < 0) continue;
    if (latest[key]) throw new Error('Duplicate sensor');
    latest[key] = { time, value: item.value };
  }
  return validateStation({ id: station.id, rows, latest }, now);
}

export async function readStations(request, apiKey, now, timeout) {
  const records = [];
  if (!apiKey) return records;
  let stop = false;
  async function get(path, kib, limit) {
    const response = await request('https://api.openaq.org/v3/' + path, {
      headers: { 'X-API-Key': apiKey },
      redirect: 'error',
      signal: AbortSignal.timeout(timeout),
    });
    stop = [401, 403, 429].includes(response.status);
    const { results, meta } = await readJson(response, 'OpenAQ', kib);
    if (!Array.isArray(results) || results.length > limit || meta?.found > results.length) {
      throw new Error('Incomplete station response');
    }
    return results;
  }
  // At most 11 hourly and 6 latest requests per scheduled run, no retries.
  for (const station of stations) {
    try {
      records.push(await stationData(station, get, now));
    } catch {
      // Never forward exception text, headers or response bodies.
      if (stop) break;
    }
  }
  return records;
}

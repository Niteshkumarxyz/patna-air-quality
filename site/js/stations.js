import { HOUR, validPM } from './aqi.js';
import { stations } from './places.js';

export const pollutants = ['pm2_5', 'pm10'];
export const day = 24 * HOUR;
const offset = 5.5 * HOUR;
export const midnightIST = time => Math.floor((time + offset) / day) * day - offset;

// One lead-in day lets the earliest historical hours have rolling estimates.
export const stationStart = time => midnightIST(time) - 16 * day;

function invalid() {
  throw new Error('Invalid station data');
}

export function validateStation(record, now) {
  const station = stations.find(item => item.id === record?.id);
  if (!station || !Array.isArray(record.rows) || record.rows.length > 408
    || !record.rows.length || !record.latest) invalid();
  const start = stationStart(now);
  let previous;
  for (const row of record.rows) {
    if (!Number.isSafeInteger(row?.time) || row.time <= start || row.time > now
      || row.time % (HOUR / 2) || (previous && row.time !== previous + HOUR)) invalid();
    for (const key of pollutants) {
      if (row[key] !== null && (!station[key] || !validPM(row[key]))) invalid();
    }
    previous = row.time;
  }
  if (!record.rows.some(row => pollutants.some(key => row[key] !== null))) invalid();
  for (const key of pollutants) {
    const reading = record.latest[key];
    if (reading !== null && (!station[key] || !validPM(reading?.value)
      || !Number.isSafeInteger(reading.time) || reading.time <= start || reading.time > now)) invalid();
  }
  return record;
}

export function validateStations(records, now) {
  if (!Array.isArray(records) || records.length > stations.length
    || new Set(records.map(item => item?.id)).size !== records.length) invalid();
  for (const record of records) validateStation(record, now);
}

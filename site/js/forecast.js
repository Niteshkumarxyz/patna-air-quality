import { estimateAt, HOUR } from './aqi.js';
import { nearest } from './places.js';
import { day, midnightIST } from './stations.js';

export function istFormatter(language, options) {
  return new Intl.DateTimeFormat(`${language}-IN`, {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
    hourCycle: 'h23', ...options, timeZone: 'Asia/Kolkata',
  });
}

function median(block, key) {
  const values = block.map(row => row[key]).sort((a, b) => a - b);
  return (values[11] + values[12]) / 2;
}

function lowerHours(block) {
  const fine = median(block, 'pm2_5');
  const coarse = median(block, 'pm10');
  return block.filter(row => row.pm2_5 < fine && row.pm10 <= coarse
      && typeof row.aqi === 'number' && row.aqi <= 200)
    .sort((a, b) => a.pm2_5 - b.pm2_5 || a.pm10 - b.pm10 || a.time - b.time)
    .slice(0, 3);
}

export function forecast(snapshot, now, readFailed = false) {
  const { rows, fetchedAt } = snapshot;
  const age = now - Date.parse(fetchedAt) / 1000;
  const stale = age > 12 * HOUR;
  const clockBehind = age < 0;
  const current = rows.findLastIndex(row => row.time <= now);
  const outside = current < 23 || now >= rows.at(-1).time + HOUR;

  function point(index) {
    const estimate = estimateAt(rows, index);
    return estimate ? { ...rows[index], ...estimate } : null;
  }

  const latest = point(outside ? rows.length - 1 : current);
  const count = Math.min(120, rows.length - current - 1);
  const hours = outside ? [] : Array.from({ length: count }, (_, i) => point(current + i + 1));
  const complete = hours.length >= 48;
  const suggestions = complete && !stale && !clockBehind && !readFailed
    ? [lowerHours(hours.slice(0, 24)), lowerHours(hours.slice(24, 48))]
    : null;
  return { age, stale, clockBehind, readFailed, outside, latest, hours, complete, suggestions };
}

function history(rows, until, station) {
  const today = midnightIST(until);
  // The tab can cross IST midnight between downloads. Count only reported
  // samples, even if the saved series ends before the final slot of the day.
  if (station && rows.at(-1).time < today) {
    rows = [...rows];
    for (let time = rows.at(-1).time + HOUR; time <= today; time += HOUR) {
      rows.push({ time, pm2_5: null, pm10: null });
    }
  }
  const start = today - 15 * day;
  const groups = Array.from({ length: 16 }, () => []);
  for (const [i, row] of rows.entries()) {
    if (row.time > until) break;
    // OpenAQ times end an interval. A midnight ending belongs to the prior day.
    const sample = station ? row.time - 1 : row.time;
    if (sample >= start) groups[Math.floor((sample - start) / day)].push(i);
  }
  return groups.map((indices, index) => {
    // Compute rolling estimates only for the day opened in hourly history.
    return {
      date: start + index * day,
      daily: index < 15 && indices.length === 24 ? estimateAt(rows, indices.at(-1), station) : null,
      get hours() {
        return indices.map(i => ({ ...rows[i], ...estimateAt(rows, i, station) }));
      },
    };
  });
}

function latestStationEstimate(rows, until) {
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i];
    if (row.time < until - 12 * HOUR) break;
    if (row.time > until || (row.pm2_5 === null && row.pm10 === null)) continue;
    const estimate = estimateAt(rows, i, true);
    if (estimate) return { ...row, ...estimate };
  }
  return null;
}

export function placeView(snapshot, place, now, failed) {
  const { station, nearby, km } = nearest(place);
  const record = nearby && snapshot.stations?.find(item => item.id === station.id);
  const model = place.isBihta ? snapshot.bihta : snapshot;
  const view = forecast({ rows: model.rows, fetchedAt: snapshot.fetchedAt }, now, failed);
  const saved = Date.parse(snapshot.fetchedAt) / 1000;
  const until = view.outside || view.clockBehind || view.stale ? saved : now;
  const days = history(record ? record.rows : model.rows, until, Boolean(record));
  const estimate = record ? latestStationEstimate(record.rows, until) : null;
  const current = estimate ?? view.latest;
  return { ...view, days, station, nearby, km, record, current, measured: Boolean(estimate) };
}

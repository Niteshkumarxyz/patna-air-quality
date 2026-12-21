import { estimateAt, HOUR } from './aqi.js';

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
  const hours = outside ? [] : Array.from({ length: 48 }, (_, i) => {
    const time = latest.time + (i + 1) * HOUR;
    return point(current + i + 1) ?? { time, aqi: null };
  });
  const complete = !outside && hours.every(row => row.aqi !== null);
  const suggestions = complete && !stale && !clockBehind && !readFailed
    ? [lowerHours(hours.slice(0, 24)), lowerHours(hours.slice(24))]
    : null;
  return { age, stale, clockBehind, readFailed, outside, latest, hours, complete, suggestions };
}

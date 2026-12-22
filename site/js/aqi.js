export const bands = [
  { category: 'good', index: [0, 50], pm2_5: [0, 30], pm10: [0, 50] },
  { category: 'satisfactory', index: [51, 100], pm2_5: [31, 60], pm10: [51, 100] },
  { category: 'moderate', index: [101, 200], pm2_5: [61, 90], pm10: [101, 250] },
  { category: 'poor', index: [201, 300], pm2_5: [91, 120], pm10: [251, 350] },
  { category: 'veryPoor', index: [301, 400], pm2_5: [121, 250], pm10: [351, 430] },
  { category: 'severe', index: [401, 500], pm2_5: [251, Infinity], pm10: [431, Infinity] },
];

export const HOUR = 3600;
export const severeRange = '401-500';

export function validPM(value) {
  // Preserve whole-unit precision and leave headroom for sums and chart scaling.
  return Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
}

export function subIndex(pollutant, mean) {
  if (!validPM(mean) || !['pm2_5', 'pm10'].includes(pollutant)) return null;
  const concentration = Math.round(mean);
  const band = bands.find(item => concentration <= item[pollutant][1]);
  const [low, high] = band[pollutant];
  if (high === Infinity) return severeRange;
  const [start, end] = band.index;
  return Math.round(start + (concentration - low) * (end - start) / (high - low));
}

function mean(samples, pollutant) {
  // Compensate for floating point error near half-unit boundaries.
  let total = 0;
  let error = 0;
  for (const sample of samples) {
    const adjusted = sample[pollutant] - error;
    const next = total + adjusted;
    error = (next - total) - adjusted;
    total = next;
  }
  return total / samples.length;
}

export function estimateAt(rows, end, station = false) {
  if (!Number.isInteger(end) || end < 23 || end >= rows.length) return null;
  const samples = rows.slice(end - 23, end + 1);
  for (const [i, row] of samples.entries()) {
    if (!Number.isSafeInteger(row?.time)
      || ![row.pm2_5, row.pm10].every(value => validPM(value) || (station && value === null))
      || (i > 0 && row.time !== samples[i - 1].time + HOUR)) return null;
  }

  const means = {};
  const indices = [];
  for (const key of ['pm2_5', 'pm10']) {
    const valid = samples.filter(row => row[key] !== null);
    means[key] = valid.length >= (station ? 16 : 24) ? mean(valid, key) : null;
    const index = subIndex(key, means[key]);
    if (index !== null) indices.push(index);
  }
  if (!indices.length) return null;
  if (indices.includes(severeRange)) {
    return { means, aqi: severeRange, category: 'severe' };
  }
  const aqi = Math.max(...indices);
  return { means, aqi, category: bands.find(band => aqi <= band.index[1]).category };
}

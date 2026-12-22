export const now = Date.UTC(2026, 11, 21, 12) / 1000;
export const fetchedAt = new Date(now * 1000).toISOString();

export function responseData(url = '') {
  return {
    latitude: 25.6,
    longitude: url.includes('84.87') ? 84.7 : 85.1,
    timezone: 'GMT',
    utc_offset_seconds: 0,
    hourly_units: { time: 'unixtime', pm2_5: 'μg/m³', pm10: 'μg/m³' },
    hourly: {
      time: Array.from({ length: 552 }, (_, i) => now + (i - 396) * 3600),
      pm2_5: Array(552).fill(35).fill(null, 505),
      pm10: Array(552).fill(51).fill(null, 505),
    },
  };
}

export const bihtaData = () => responseData('84.87');

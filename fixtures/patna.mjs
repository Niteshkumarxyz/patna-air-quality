export const now = Date.UTC(2026, 11, 21, 12) / 1000;
export const fetchedAt = new Date(now * 1000).toISOString();

export function responseData() {
  return {
    latitude: 25.6,
    longitude: 85.1,
    timezone: 'GMT',
    utc_offset_seconds: 0,
    hourly_units: { time: 'unixtime', pm2_5: 'μg/m³', pm10: 'μg/m³' },
    hourly: {
      time: Array.from({ length: 120 }, (_, i) => now + (i - 36) * 3600),
      pm2_5: Array(120).fill(35),
      pm10: Array(120).fill(51),
    },
  };
}

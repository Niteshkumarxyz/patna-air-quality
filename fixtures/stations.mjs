import { now, responseData } from './patna.mjs';
import { stations } from '../site/js/places.js';
import { pollutants } from '../site/js/stations.js';

const stamp = seconds => ({ utc: new Date(seconds * 1000).toISOString().replace('.000Z', '+00:00') });

export function stationResponse(url, end = now) {
  const [, type, number] = new URL(url).pathname.split('/').slice(1);
  const id = Number(number);
  if (type === 'locations') {
    const station = stations.find(item => item.id === id);
    return { results: pollutants.filter(key => station[key]).map(key => ({
      locationsId: id, sensorsId: station[key], datetime: stamp(end - 900), value: 92,
    })) };
  }
  const fine = stations.some(station => station.pm2_5 === id);
  return { results: Array.from({ length: 384 }, (_, i) => {
    const time = end - (383 - i) * 3600;
    return {
      parameter: { name: fine ? 'pm25' : 'pm10', units: 'µg/m³' },
      period: { datetimeFrom: stamp(time - 3600), datetimeTo: stamp(time) },
      value: fine ? 30 + Math.floor(i / 24) * 5 : 70,
    };
  }) };
}

export function fakeRequest(url) {
  return Response.json(url.includes('openaq.org') ? stationResponse(url) : responseData(url));
}

// Fixed representative points and OpenAQ Explorer records, sourced in docs/PLACES.md.
export const stations = [
  [5652, 'IGSC Planetarium Complex', 'आईजीएससी तारामंडल परिसर', 25.5941, 85.1376, 12235337, null],
  [10599, 'Rajbansi Nagar', 'राजबंसी नगर', 25.599486, 85.113666, 12236102, 12236101],
  [10697, 'Samanpura', 'समनपुरा', 25.596727, 85.085624, 12236111, 12236110],
  [10670, 'Muradpur', 'मुरादपुर', 25.619651, 85.147382, 12236093, 12236092],
  [10630, 'Govt. High School Shikarpur', 'राजकीय उच्च विद्यालय शिकारपुर', 25.592539, 85.227158, 12236182, 12236181],
  [7495, 'DRM Office Danapur', 'डीआरएम कार्यालय दानापुर', 25.586562, 85.043586, 12236191, 12236190],
].map(([id, en, hi, latitude, longitude, pm2_5, pm10]) =>
  ({ id, en, hi, latitude, longitude, pm2_5, pm10 }));

export const patna = { latitude: 25.5941, longitude: 85.1376 };
export const bihta = { latitude: 25.56194, longitude: 84.87 };

export const places = [
  ['Gandhi Maidan', 'गांधी मैदान', 25.61731, 85.14507],
  ['Ganga riverfront - Gandhi Ghat', 'गंगा तट - गांधी घाट', 25.62167, 85.17222],
  ['Patna Junction', 'पटना जंक्शन', 25.60278, 85.1375],
  ['Patliputra', 'पाटलिपुत्र', 25.62944, 85.10833],
  ['Danapur', 'दानापुर', 25.6225, 85.04167],
  ['Bihta', 'बिहटा', bihta.latitude, bihta.longitude],
  ['Patna City', 'पटना सिटी', 25.58583, 85.23056],
  ['Patna Airport', 'पटना हवाई अड्डा', 25.59139, 85.08917],
  ['Kankarbagh', 'कंकड़बाग', 25.593819, 85.16053],
  ['Boring Road', 'बोरिंग रोड', 25.615, 85.11528],
  ['Rajendra Nagar', 'राजेंद्र नगर', 25.60306, 85.16222],
  ['Digha', 'दीघा', 25.64111, 85.09056],
].map(([en, hi, latitude, longitude]) => ({ en, hi, latitude, longitude, isBihta: en === 'Bihta' }));

function distanceKm(a, b) {
  const rad = Math.PI / 180;
  const h = Math.sin((b.latitude - a.latitude) * rad / 2) ** 2
    + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad)
    * Math.sin((b.longitude - a.longitude) * rad / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

export function nearest(place) {
  const [closest] = stations.map(station => ({ station, km: distanceKm(place, station) }))
    .sort((a, b) => a.km - b.km);
  return { ...closest, nearby: closest.km <= 8 };
}

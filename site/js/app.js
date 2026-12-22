import { bands, severeRange } from './aqi.js';
import { places } from './places.js';
import { placeView, istFormatter } from './forecast.js';
import { sources, validateSnapshot } from './snapshot.js';
import { labels } from './labels.js';

const byId = id => document.getElementById(id);
const text = (id, value) => { byId(id).textContent = value; };

function element(tag, content) {
  const node = document.createElement(tag);
  node.textContent = content;
  return node;
}

function link(url, title) {
  const anchor = element('a', title);
  anchor.href = url;
  return anchor;
}

let place = places[0];
let selectedDay = 14;
let language = 'en';
let copy = labels.en;
let date = istFormatter(language);
let metric = 'pm2_5';
let snapshot;
let view;
let failed = false;
let loading = false;
let timer;

const time = seconds => date.format(seconds * 1000);
const fullTime = seconds => istFormatter(language, { year: 'numeric' }).format(seconds * 1000) + ' IST';
const name = row => copy.categories[row.category][0];

function advice(category) {
  const [, general, sensitive] = copy.categories[category];
  const block = element('dl', '');
  block.append(element('dt', copy.general), element('dd', general),
    element('dt', copy.sensitive), element('dd', sensitive));
  return block;
}

function credits() {
  if (!snapshot) {
    byId('credits').replaceChildren(link(sources.cams, 'Copernicus Atmosphere Monitoring Service (CAMS)'),
      ' · ', link(sources.openMeteo, 'Open-Meteo'), ' · ', link(sources.licence, 'CC BY 4.0'));
    return;
  }
  const years = [...new Set(snapshot.rows.map(row =>
    new Date(row.time * 1000).getUTCFullYear()))].join('-');
  byId('credits').replaceChildren(copy.credit + ' ',
    link(sources.cams, 'Copernicus Atmosphere Monitoring Service (CAMS)'),
    copy.via(years), link(sources.openMeteo, 'Open-Meteo'), ', ',
    link(sources.licence, 'CC BY 4.0'), '. ' + copy.changes);
}

function basis(row) {
  if (row.means?.pm10 === null) return ' · ' + copy.only('PM2.5');
  if (row.means?.pm2_5 === null) return ' · ' + copy.only('PM10');
  return '';
}

function options(id, items, selected) {
  byId(id).replaceChildren(...items.map((title, index) => {
    const option = element('option', title);
    option.value = String(index);
    option.selected = index === selected;
    return option;
  }));
}

function renderPlace() {
  const { station, km, nearby, record, measured } = view;
  const available = places.filter(item => !item.isBihta || snapshot.bihta);
  options('place', available.map(item => item[language]), available.indexOf(place));
  text('nearest', copy.nearest(station[language], km.toFixed(1)));
  text('fallback', !nearby ? copy.far : !record ? copy.fallback : !measured ? copy.insufficient : '');
  text('source', (measured ? copy.station : copy.model) + basis(view.current));
  const readings = [];
  if (record) {
    for (const key of ['pm2_5', 'pm10']) {
      const reading = record.latest[key];
      if (reading) readings.push(`${key === 'pm10' ? 'PM10' : 'PM2.5'} ${reading.value} μg/m³ · ${fullTime(reading.time)}`);
    }
  }
  byId('observed').hidden = !record;
  text('observed', record ? `${copy.station} · ${copy.latest} · ${readings.join(' / ') || copy.missing}` : '');
  text('next', `${copy.next} · ${copy.model} · ${place.isBihta ? place[language] : copy.city}`);
}

function renderPastHours() {
  if (!view || !byId('past').open) return;
  const { hours } = view.days[selectedDay];
  text('pastCaption', `${view.record ? copy.station : copy.model} · ${copy.pastCaption}`);
  byId('pastRows').replaceChildren(...hours.map(row => {
    const tr = element('tr', '');
    const heading = element('th', time(row.time));
    heading.scope = 'row';
    const cell = element('td', row.aqi ?? copy.missing);
    if (row.category) {
      const category = element('span', name(row) + basis(row));
      category.dataset.level = row.category;
      cell.append(category);
    }
    tr.append(heading, element('td', row.pm2_5 ?? '-'), element('td', row.pm10 ?? '-'), cell);
    return tr;
  }));
  if (!hours.length) text('pastCaption', copy.missing);
}

function renderHistory() {
  const format = new Intl.DateTimeFormat(language + '-IN', {
    day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata',
  });
  const dates = view.days.map(item => format.format(item.date * 1000));
  text('historySource', view.record ? copy.station + ' · ' + view.station[language] : copy.model + ' · ' + place[language]);
  byId('days').replaceChildren(...view.days.slice(0, 15).map(({ daily }, i) => {
    const item = element('li', '');
    const bar = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    bar.setAttribute('aria-hidden', 'true');
    if (daily) {
      item.dataset.level = daily.category;
      const fill = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      const severe = daily.aqi === severeRange;
      fill.setAttribute('width', severe ? '20%' : (daily.aqi / 5) + '%');
      fill.setAttribute('x', severe ? '80%' : '0');
      fill.setAttribute('height', '100%');
      bar.append(fill);
    }
    item.append(element('span', dates[i]), bar, element('strong', daily?.aqi ?? '-'),
      element('span', daily ? name(daily) + basis(daily) : copy.missing));
    return item;
  }));
  options('day', dates, selectedDay);
  renderPastHours();
}

function renderCurrent() {
  const { current: latest, outside, stale, clockBehind, readFailed } = view;
  const modelTime = outside ? copy.last : stale || clockBehind || readFailed ? copy.saved : copy.now;
  text('when', view.measured ? copy.measured : modelTime);
  text('model', fullTime(latest.time));
  byId('model').dateTime = new Date(latest.time * 1000).toISOString();
  text('score', latest.aqi);
  byId('score').classList.toggle('range', latest.aqi === severeRange);
  text('category', name(latest));
  byId('category').dataset.level = latest.category;
  text('fine', latest.pm2_5 ?? '-');
  text('coarse', latest.pm10 ?? '-');
  byId('fine').setAttribute('aria-label', latest.pm2_5 ?? copy.missing);
  byId('coarse').setAttribute('aria-label', latest.pm10 ?? copy.missing);
  byId('advice').replaceChildren(advice(latest.category));
  byId('scale').replaceChildren(...bands.map(({ category, index }) => {
    const item = element('li', copy.categories[category][0]);
    item.dataset.level = category;
    if (category === latest.category) item.setAttribute('aria-current', 'true');
    item.append(element('span', index.join('-')));
    return item;
  }));
}

function renderChoices() {
  const choices = byId('choices');
  choices.replaceChildren();
  if (!view.suggestions) {
    choices.append(element('p', copy.hidden));
    return;
  }
  view.suggestions.forEach((block, i) => {
    choices.append(element('h3', copy.block(i * 24 + 1)));
    if (!block.length) {
      const hours = view.hours.slice(i * 24, (i + 1) * 24);
      const high = hours.every(row => row.aqi === severeRange || row.aqi > 200);
      const uniform = hours.every(row => row.category === hours[0].category);
      choices.append(element('p', high ? copy.polluted(uniform ? name(hours[0]) : '') : copy.none));
    }
    for (const row of block) {
      const detail = element('details', '');
      detail.open = true;
      const summary = element('summary', time(row.time) + ' IST');
      summary.append(element('span', `PM2.5 ${row.pm2_5} · PM10 ${row.pm10} μg/m³`),
        element('span', `${copy.aqi} ${row.aqi} · ${name(row)}`));
      detail.append(summary, advice(row.category));
      choices.append(detail);
    }
  });
}

function renderTable() {
  if (!view || !byId('hourly').open) return;
  byId('rows').replaceChildren(...view.hours.map(row => {
    const tr = document.createElement('tr');
    const heading = element('th', time(row.time));
    heading.scope = 'row';
    tr.append(heading);
    if (row.aqi === null) {
      const gap = element('td', copy.missing);
      gap.colSpan = 3;
      tr.append(gap);
    } else {
      const cell = element('td', row.aqi);
      const label = element('span', name(row));
      label.dataset.level = row.category;
      cell.append(label);
      tr.append(element('td', row.pm2_5), element('td', row.pm10), cell);
    }
    return tr;
  }));
}

function selectHour() {
  const hour = byId('hour');
  const row = view.hours[hour.valueAsNumber];
  const value = metric === 'aqi' ? `${copy.aqi} ${row.aqi} · ${name(row)}`
    : `${metric === 'pm10' ? 'PM10' : 'PM2.5'} ${row[metric]} μg/m³`;
  const description = `${time(row.time)} IST · ${value}`;
  hour.setAttribute('aria-valuetext', description);
  text('selected', description);
}

function renderChart() {
  const visible = view.hours.length > 0;
  byId('chart').hidden = !visible;
  byId('metric').hidden = !visible;
  byId('hourly').hidden = !visible;
  text('coverage', !visible ? copy.unavailable : view.complete ? copy.caption : copy.incomplete);
  if (!visible) return;

  const values = view.hours.map(row => row[metric]);
  const step = 600 / values.length;
  byId('hour').max = values.length - 1;
  const graph = byId('graph');
  graph.replaceChildren();
  const maximum = metric === 'aqi' ? 500 : Math.max(1, ...values);
  for (const [i, value] of values.entries()) {
    const bar = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    // For Severe, mark only the 401-500 interval above the bounded bands.
    const height = value === severeRange ? 118 * 100 / 500 : 118 * value / maximum;
    bar.setAttribute('x', (i + 0.1) * step);
    bar.setAttribute('y', value === severeRange ? 2 : 120 - height);
    bar.setAttribute('width', step * 0.8);
    bar.setAttribute('height', height);
    bar.setAttribute('rx', 2);
    if (metric === 'aqi') bar.dataset.level = view.hours[i].category;
    graph.append(bar);
  }
  const ticks = new Set([0, Math.floor(values.length / 2), values.length - 1]);
  byId('ticks').replaceChildren(...Array.from(ticks, i => element('span', time(view.hours[i].time))));
  selectHour();
}

function render() {
  clearTimeout(timer);
  const now = Date.now() / 1000;
  if (place.isBihta && !snapshot?.bihta) place = places[0];
  view = snapshot && placeView(snapshot, place, now, failed);
  const messages = [];
  if (failed && view) messages.push(copy.failed);
  if (view?.clockBehind) messages.push(copy.behind);
  if (view?.stale) messages.push(copy.stale);
  if (view?.outside) messages.push(copy.unavailable);
  if (failed && !view) {
    const en = element('span', labels.en.error);
    const hi = element('span', labels.hi.error);
    en.lang = 'en';
    hi.lang = 'hi';
    byId('status').replaceChildren(en, ' · ', hi);
  } else {
    text('status', messages.join(' '));
  }
  byId('notice').hidden = !failed && !messages.length;
  byId('retry').hidden = !failed;
  byId('dashboard').hidden = byId('outlook').hidden = !view;
  // Reveal these with the first result or error so the forecast never pushes them down.
  byId('disclosure').hidden = byId('method').hidden = false;
  credits();
  if (!view) return;

  renderPlace();
  renderCurrent();
  renderHistory();
  renderTable();
  renderChart();
  renderChoices();
  updateAge();
}

function updateAge() {
  const now = Date.now() / 1000;
  const ageSeconds = now - Date.parse(snapshot.fetchedAt) / 1000;
  const minutes = Math.floor(ageSeconds / 60);
  const age = view.clockBehind ? copy.behind : copy.ago(Math.floor(minutes / 60), minutes % 60);
  text('downloaded', `${copy.downloaded} ${fullTime(Date.parse(snapshot.fetchedAt) / 1000)} · ${age}`);
  const nextHour = 1800 - now % 1800;
  const transition = view.clockBehind ? -ageSeconds : 43200 - ageSeconds;
  const nextRender = view.stale ? nextHour : Math.min(nextHour, transition);
  const nextMinute = 60 - (ageSeconds % 60 + 60) % 60;
  timer = setTimeout(() => {
    const current = Date.now() / 1000;
    if (nextRender <= nextMinute || current < now || current - now >= nextRender) render();
    else updateAge();
  }, Math.min(nextMinute, nextRender) * 1000 + 25);
}

async function read() {
  if (loading) return;
  loading = true;
  byId('retry').disabled = true;
  try {
    const response = await fetch('./data/patna.json', {
      cache: 'no-cache', mode: 'same-origin', redirect: 'error', signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) throw new Error();
    snapshot = validateSnapshot(await response.json(), snapshot);
    failed = false;
  } catch {
    failed = true;
  } finally {
    loading = false;
    byId('retry').disabled = false;
    render();
  }
}

function switchGroup(id, change) {
  const group = byId(id);
  group.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    for (const option of group.children) option.setAttribute('aria-pressed', option === button);
    change(button);
  });
}

function translate(lang) {
  language = lang;
  copy = labels[lang];
  date = istFormatter(lang);
  document.documentElement.lang = lang;
  document.title = copy.title;
  for (const node of document.querySelectorAll('[data-text]')) node.textContent = copy[node.dataset.text];
  for (const id of ['language', 'metric', 'particles', 'scale', 'hour']) {
    byId(id).setAttribute('aria-label', copy[id]);
  }
  if (snapshot || failed) render();
  else credits();
}

switchGroup('language', button => translate(button.lang));
switchGroup('metric', button => {
  metric = button.dataset.key;
  renderChart();
});
byId('place').addEventListener('change', event => {
  place = places.filter(item => !item.isBihta || snapshot.bihta)[Number(event.target.value)];
  render();
});
byId('day').addEventListener('change', event => {
  selectedDay = Number(event.target.value);
  renderPastHours();
});
byId('hour').addEventListener('input', selectHour);
byId('past').addEventListener('toggle', renderPastHours);
byId('hourly').addEventListener('toggle', renderTable);
byId('retry').addEventListener('click', read);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    // Recompute saved estimates without clearing the initial loading notice.
    if (snapshot) render();
    read();
  }
});
translate(language);
read();

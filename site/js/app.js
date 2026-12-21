import { bands, severeRange } from './aqi.js';
import { forecast, istFormatter } from './forecast.js';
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

function renderCurrent() {
  const { latest, outside, stale, clockBehind, readFailed } = view;
  text('when', outside ? copy.last : stale || clockBehind || readFailed ? copy.saved : copy.now);
  text('model', fullTime(latest.time));
  byId('model').dateTime = new Date(latest.time * 1000).toISOString();
  text('score', latest.aqi);
  byId('score').classList.toggle('range', latest.aqi === severeRange);
  text('category', name(latest));
  byId('category').dataset.level = latest.category;
  text('fine', latest.pm2_5);
  text('coarse', latest.pm10);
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
  const visible = view.complete;
  byId('chart').hidden = !visible;
  byId('metric').hidden = !visible;
  byId('hourly').hidden = view.outside;
  text('coverage', view.outside ? copy.unavailable : visible ? copy.caption : copy.incomplete);
  if (!visible) return;

  const values = view.hours.map(row => row[metric]);
  const graph = byId('graph');
  graph.replaceChildren();
  const maximum = metric === 'aqi' ? 500 : Math.max(1, ...values);
  for (const [i, value] of values.entries()) {
    const bar = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    // For Severe, mark only the 401-500 interval above the bounded bands.
    const height = value === severeRange ? 118 * 100 / 500 : 118 * value / maximum;
    bar.setAttribute('x', i * 12.5 + 1.25);
    bar.setAttribute('y', value === severeRange ? 2 : 120 - height);
    bar.setAttribute('width', 10);
    bar.setAttribute('height', height);
    bar.setAttribute('rx', 2);
    if (value === severeRange) bar.classList.add('severe');
    graph.append(bar);
  }
  byId('ticks').replaceChildren(...[0, 23, 47].map(i => element('span', time(view.hours[i].time))));
  selectHour();
}

function render() {
  clearTimeout(timer);
  const now = Date.now() / 1000;
  view = snapshot && forecast(snapshot, now, failed);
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

  renderCurrent();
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
  const nextHour = 3600 - now % 3600;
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
byId('hour').addEventListener('input', selectHour);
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

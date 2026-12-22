import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { labels } from '../site/js/labels.js';
import { normalize } from '../site/js/snapshot.js';
import { fakeRequest } from '../fixtures/stations.mjs';
import { readStations } from '../scripts/openaq.mjs';
import { fetchedAt, now, bihtaData, responseData } from '../fixtures/patna.mjs';

function page(t) {
  const nodes = new Map();
  function createElement() {
    return Object.assign(new EventTarget(), {
      dataset: {}, classList: { toggle() {}, add() {} }, children: [], valueAsNumber: 0,
      setAttribute() {},
      append(...items) { this.children.push(...items); },
      replaceChildren(...items) { this.children = items; },
    });
  }
  const document = Object.assign(new EventTarget(), {
    hidden: false,
    documentElement: {},
    createElement,
    createElementNS: createElement,
    querySelectorAll: () => [],
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, createElement());
      return nodes.get(id);
    },
  });
  globalThis.document = document;
  t.after(() => { delete globalThis.document; });
  return document;
}

test('switching places and languages preserves separate history and model sources', async t => {
  const document = page(t);
  const node = id => document.getElementById(id);
  t.mock.method(Date, 'now', () => now * 1000);
  t.mock.method(globalThis, 'setTimeout', () => undefined);
  const data = normalize(responseData(), fetchedAt, bihtaData());
  data.stations = await readStations(fakeRequest, 'fixture', now, 20000);
  t.mock.method(globalThis, 'fetch', async () => Response.json(data));
  await import('../site/js/app.js?places');
  await setImmediate();
  assert.equal(node('place').children.length, 12);
  assert.equal(node('days').children.length, 15);
  assert.equal(node('pastRows').children.length, 0);
  assert.equal(node('rows').children.length, 0);
  for (const id of ['past', 'hourly']) {
    node(id).open = true;
    node(id).dispatchEvent(new Event('toggle'));
  }
  assert.equal(node('pastRows').children.length, 24);
  assert.equal(node('rows').children.length, 108);
  assert.match(node('pastCaption').textContent, /OpenAQ/);
  assert.equal(node('source').textContent, labels.en.station);
  assert.match(node('nearest').textContent, /Muradpur/);
  assert.match(node('next').textContent, /4-5 days · CAMS model/);
  assert.equal(node('graph').children.length, 108);
  node('place').value = '2';
  node('place').dispatchEvent(new Event('change'));
  assert.match(node('source').textContent, /PM2.5 only/);
  assert.equal(node('coarse').textContent, '-');
  node('place').value = '5';
  node('place').dispatchEvent(new Event('change'));
  const language = node('language');
  language.lang = 'hi';
  language.closest = () => language;
  language.dispatchEvent(new Event('click'));
  assert.equal(node('fallback').textContent, labels.hi.far);
  assert.equal(node('source').textContent, labels.hi.model);
  assert.equal(node('observed').hidden, true);
  assert.ok(node('pastCaption').textContent.startsWith(labels.hi.model));
  assert.match(node('rows').children[0].children[0].textContent, /दिस/);
  assert.match(node('next').textContent, /बिहटा/);
});

test('resuming during the first read keeps the loading notice until the response arrives', async t => {
  const document = page(t);
  const status = document.getElementById('status');
  const notice = document.getElementById('notice');
  const disclosure = document.getElementById('disclosure');
  const method = document.getElementById('method');
  disclosure.hidden = method.hidden = true;
  status.textContent = 'Loading… · लोड हो रहा है…';
  notice.hidden = false;
  const pending = Promise.withResolvers();
  const request = t.mock.method(globalThis, 'fetch', () => pending.promise);

  await import('../site/js/app.js');
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(request.mock.callCount(), 1);
  assert.equal(notice.hidden, false);
  assert.equal(disclosure.hidden, true);
  assert.equal(method.hidden, true);
  assert.equal(status.textContent, 'Loading… · लोड हो रहा है…');

  pending.resolve(new Response('{'));
  await setImmediate();
  const [en, , hi] = status.children;
  assert.deepEqual([en.lang, en.textContent], ['en', labels.en.error]);
  assert.deepEqual([hi.lang, hi.textContent], ['hi', labels.hi.error]);
  assert.equal(document.getElementById('retry').hidden, false);
  assert.equal(disclosure.hidden, false);
  assert.equal(method.hidden, false);
});

test('explain high blocks without promoting hours and hide comparisons on failed reread', async t => {
  const document = page(t);
  const choices = document.getElementById('choices');
  t.mock.method(Date, 'now', () => now * 1000);
  t.mock.method(globalThis, 'setTimeout', () => undefined);
  const data = responseData();
  data.hourly.pm2_5.fill(150, 0, 505);
  data.hourly.pm2_5[398] = 60;
  data.hourly.pm2_5.fill(350, 421, 505);
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json(normalize(data, fetchedAt, bihtaData())));
  await import('../site/js/app.js?comparison');
  await setImmediate();
  assert.equal(choices.children.length, 4);
  assert.equal(document.getElementById('disclosure').hidden, false);
  assert.equal(document.getElementById('method').hidden, false);
  assert.equal(choices.children[1].textContent, labels.en.polluted('Very Poor'));
  assert.equal(choices.children[3].textContent, labels.en.polluted(''));

  const group = document.getElementById('language');
  group.lang = 'hi';
  group.closest = () => group;
  group.dispatchEvent(new Event('click'));
  assert.equal(choices.children[1].textContent, labels.hi.polluted('बहुत खराब'));
  assert.equal(choices.children[3].textContent, labels.hi.polluted(''));
  data.hourly.pm2_5.fill(350, 0, 505);
  document.dispatchEvent(new Event('visibilitychange'));
  await setImmediate();
  assert.equal(choices.children[1].textContent, labels.hi.polluted('गंभीर'));
  data.hourly.pm2_5.fill(35, 0, 505);
  document.dispatchEvent(new Event('visibilitychange'));
  await setImmediate();
  assert.equal(choices.children[1].textContent, labels.hi.none);
  request.mock.mockImplementation(async () => new Response('{'));
  document.dispatchEvent(new Event('visibilitychange'));
  await setImmediate();
  assert.equal(choices.children[0].textContent, labels.hi.hidden);
  assert.equal(document.getElementById('status').textContent, labels.hi.failed);
  assert.ok(document.getElementById('credits').children.includes(labels.hi.via('2026')));
});

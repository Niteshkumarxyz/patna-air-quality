import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { labels } from '../site/js/labels.js';
import { normalize } from '../site/js/snapshot.js';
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

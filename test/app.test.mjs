import test from 'node:test';
import assert from 'node:assert/strict';
import { setImmediate } from 'node:timers/promises';
import { labels } from '../site/js/labels.js';

test('resuming during the first read keeps the loading notice until the response arrives', async t => {
  // Only the controls and text nodes used before a snapshot is available.
  const nodes = new Map();
  function createElement() {
    return Object.assign(new EventTarget(), { setAttribute() {}, replaceChildren() {} });
  }
  const document = Object.assign(new EventTarget(), {
    hidden: false,
    documentElement: {},
    createElement,
    querySelectorAll: () => [],
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, createElement());
      return nodes.get(id);
    },
  });
  const status = document.getElementById('status');
  const notice = document.getElementById('notice');
  status.textContent = 'Loading… · लोड हो रहा है…';
  notice.hidden = false;
  globalThis.document = document;
  t.after(() => { delete globalThis.document; });
  const pending = Promise.withResolvers();
  const request = t.mock.method(globalThis, 'fetch', () => pending.promise);

  await import('../site/js/app.js');
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(request.mock.callCount(), 1);
  assert.equal(notice.hidden, false);
  assert.equal(status.textContent, 'Loading… · लोड हो रहा है…');

  pending.resolve(new Response('{'));
  await setImmediate();
  assert.equal(status.textContent, labels.en.error + ' · ' + labels.hi.error);
  assert.equal(document.getElementById('retry').hidden, false);
});

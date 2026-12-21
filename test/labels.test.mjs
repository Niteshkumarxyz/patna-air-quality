import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { labels } from '../site/js/labels.js';
import { bands } from '../site/js/aqi.js';

test('the page and research notes link to the same CPCB and NCDC sources', async () => {
  const html = await readFile(new URL('../site/index.html', import.meta.url), 'utf8');
  const notes = await readFile(new URL('../docs/UNDERSTAND.md', import.meta.url), 'utf8');
  for (const key of ['advisory', 'official', 'bands', 'cpcb']) {
    const anchor = [...html.matchAll(/<a [^>]*>/g)].find(([tag]) => tag.includes(`data-text="${key}"`));
    const url = anchor[0].match(/href="(https:[^"]+)"/)[1];
    assert.ok(notes.includes(`](${url})`), key);
  }
});

test('both languages cover page labels, category names and both audiences', async () => {
  const html = await readFile(new URL('../site/index.html', import.meta.url), 'utf8');
  assert.deepEqual(Object.keys(labels.en).sort(), Object.keys(labels.hi).sort());
  for (const copy of Object.values(labels)) {
    for (const [, key] of html.matchAll(/data-text="(\w+)"/g)) assert.ok(copy[key], key);
    for (const { category } of bands) {
      const messages = copy.categories[category];
      assert.equal(messages.length, 3);
      assert.ok(messages.every(message => message.trim().length > 0));
    }
  }
});

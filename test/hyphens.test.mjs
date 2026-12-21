import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, lstatSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);

test('project text uses plain hyphens for ranges, subtraction and separators', () => {
  const cwd = fileURLToPath(root);
  // A downloaded source archive has no Git index.
  const files = existsSync(new URL('.git', root))
    ? execFileSync('git', ['ls-files', '-z'], { cwd, encoding: 'utf8' }).split('\0').filter(Boolean)
    : readdirSync(cwd, { recursive: true });
  const violations = [];
  for (const file of files) {
    const path = join(cwd, file);
    if (!lstatSync(path).isFile()) continue;
    const bytes = readFileSync(path);
    if (bytes.includes(0)) continue;
    bytes.toString('utf8').split('\n').forEach((line, index) => {
      if (/[\u2013-\u2015\u2212]/u.test(line)) violations.push(file + ':' + (index + 1));
    });
  }
  assert.deepEqual(violations, []);
});

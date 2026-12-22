import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const workflow = readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');

// Check the small, two-space workflow directly. Allow pin upgrades without
// ignoring a floating tag, a missing version comment or extra step inputs.
const lines = workflow.split(/\r?\n/)
  .filter(line => line.trim() && !line.trimStart().startsWith('#'))
  .map(line => line.replace(/@[a-f0-9]{40} # v\d+\.\d+\.\d+$/, ''));

function block(parent, header) {
  const start = parent.indexOf(header);
  assert.notEqual(start, -1, header);
  const children = [];
  for (const line of parent.slice(start + 1)) {
    if (!line.startsWith('  ')) break;
    children.push(line.slice(2));
  }
  return children;
}

const jobs = block(lines, 'jobs:');
const checks = block(jobs, 'test:');
const deploy = block(jobs, 'deploy:');

test('Pages runs on main pushes, dispatch and a six-hour schedule with no default grants', () => {
  assert.deepEqual(block(lines, 'on:'), [
    'push:', '  branches: [main]', 'workflow_dispatch:', 'schedule:', "  - cron: '17 */6 * * *'",
  ]);
  assert.deepEqual(block(lines, 'concurrency:'), ['group: pages', 'cancel-in-progress: false']);
  assert.deepEqual(jobs.filter(line => !line.startsWith(' ')), ['test:', 'deploy:']);
  assert.deepEqual(lines.filter(line => line.includes('permissions:')), [
    'permissions: {}', '    permissions:', '    permissions:',
  ]);
});

test('only deploy can write Pages and request an OIDC token after tests pass', () => {
  assert.ok(!lines.some(line => line.includes('continue-on-error:')));
  assert.deepEqual(block(checks, 'permissions:'), ['contents: read']);
  assert.deepEqual(block(deploy, 'permissions:'), ['contents: read', 'pages: write', 'id-token: write']);
  assert.ok(deploy.includes('needs: test'));
  assert.ok(deploy.includes("if: github.ref == 'refs/heads/main'"));
  assert.deepEqual(block(checks, 'steps:'), [
    '- uses: actions/checkout', '  with:', '    persist-credentials: false',
    '- uses: actions/setup-node', '  with:', '    node-version: 24', '- run: node --test',
  ]);
});

test('deploy refreshes and checks the same checkout before uploading only site/', () => {
  assert.deepEqual(block(deploy, 'steps:'), [
    '- uses: actions/checkout', '  with:', '    persist-credentials: false',
    '- uses: actions/setup-node', '  with:', '    node-version: 24',
    '- run: node scripts/refresh.mjs',
    '  env:', '    OPENAQ_API_KEY: ${{ secrets.OPENAQ_API_KEY }}',
    '- run: node scripts/check-snapshot.mjs',
    '- run: node --test test/saved-aqi.test.mjs',
    '- uses: actions/configure-pages',
    '- uses: actions/upload-pages-artifact', '  with:', '    path: site/',
    '- uses: actions/deploy-pages', '  id: deployment',
  ]);
});

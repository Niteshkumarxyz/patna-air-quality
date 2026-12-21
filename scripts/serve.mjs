import { createServer } from 'node:http';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const site = fileURLToPath(new URL('../site/', import.meta.url));
const types = new Map([
  ['.html', 'text/html'],
  ['.js', 'text/javascript'],
  ['.css', 'text/css'],
  ['.json', 'application/json'],
  ['.webmanifest', 'application/manifest+json'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
]);

export function previewServer(root = site) {
  const directory = resolve(root);
  return createServer(async (request, response) => {
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    try {
      const path = decodeURIComponent(request.url.split('?')[0]);
      const name = path === '/' ? 'index.html' : path.slice(1);
      const type = types.get(extname(name));
      if (!path.startsWith('/') || !type || !/^(?:[\w-]+\/)*[\w.-]+$/.test(name)) {
        response.writeHead(404).end();
        return;
      }
      // Check the root itself before resolving links inside it.
      if (!(await lstat(directory)).isDirectory()) {
        response.writeHead(404).end();
        return;
      }
      const file = await realpath(join(directory, name));
      const local = relative(await realpath(directory), file);
      if (local.startsWith('..') || isAbsolute(local)) {
        response.writeHead(404).end();
        return;
      }
      const content = await readFile(file);
      const encodings = request.headers['accept-encoding']?.split(',').map(value => value.trim());
      const gzip = type !== 'image/png' && content.length >= 1024 && encodings?.includes('gzip');
      response.writeHead(200, {
        'Content-Type': type === 'image/png' ? type : type + '; charset=utf-8',
        'Cache-Control': 'no-cache',
        'Vary': 'Accept-Encoding',
        ...(gzip && { 'Content-Encoding': 'gzip' }),
        'X-Content-Type-Options': 'nosniff',
      });
      response.end(gzip ? gzipSync(content) : content);
    } catch {
      response.writeHead(404).end();
    }
  });
}

if (import.meta.main) {
  previewServer().listen(8080, '127.0.0.1', () => {
    console.log('Patna preview at http://127.0.0.1:8080/');
  });
}

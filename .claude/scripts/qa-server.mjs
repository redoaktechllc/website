import http from 'node:http';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

// Keys come only from regular files in this fresh build, never from user paths.
// No directory listings, symlinks, SPA fallback, or writes via HTTP.
export async function serveBuild(dir) {
  const { lookup } = await import('mrmime'); // already shipped with Astro
  const files = new Map();
  const pages = [];
  async function walk(folder, prefix = '/') {
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const file = path.join(folder, entry.name);
      const key = prefix + encodeURIComponent(entry.name);
      if (entry.isDirectory()) await walk(file, key + '/');
      if (!entry.isFile()) continue;
      files.set(key, file);
      if (entry.name.endsWith('.html')) {
        const route = entry.name === 'index.html' ? prefix : key;
        pages.push(route);
        if (route.endsWith('/')) files.set(route, file);
      }
    }
  }
  await walk(dir);
  if (!pages.includes('/')) throw Error('No built index.html');
  const server = http.createServer(async (req, res) => {
    function end(code) { res.writeHead(code); res.end(); }
    if (req.headers.host !== `127.0.0.1:${server.address()?.port}`) return end(400);
    if (!['GET', 'HEAD'].includes(req.method)) return end(405);
    try {
      const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
      const file = files.get(pathname) ?? files.get(pathname + '/') ?? files.get(pathname + '.html');
      if (!file) return end(404);
      const body = req.method === 'GET' ? await readFile(file) : undefined;
      res.writeHead(200, { 'Content-Type': lookup(file) || 'application/octet-stream' });
      res.end(body);
    } catch { end(500); }
  });
  await new Promise((resolve, reject) => server.once('error', reject).listen(0, '127.0.0.1', resolve));
  return {
    origin: `http://127.0.0.1:${server.address().port}`, pages: pages.sort(),
    close: () => new Promise((resolve, reject) => {
      server.close(err => err ? reject(err) : resolve());
      server.closeAllConnections();
    }),
  };
}

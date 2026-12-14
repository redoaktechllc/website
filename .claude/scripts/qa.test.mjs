import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';

test('mobile Lighthouse requires every score individually, including at the boundary', async () => {
  const { assessLighthouse } = await import('./qa-audit.mjs');
  const lhr = { configSettings: { formFactor: 'mobile' }, categories: {
    performance: { score: 0.90 }, accessibility: { score: 1 }, seo: { score: 0.99 },
  } };
  assert.equal(assessLighthouse(lhr).status, 'PASS');
  lhr.categories.performance.score = 0.8999;
  assert.equal(assessLighthouse(lhr).status, 'FAIL');
  delete lhr.categories.seo;
  assert.equal(assessLighthouse(lhr).status, 'BLOCK');
  lhr.configSettings.formFactor = 'desktop';
  assert.equal(assessLighthouse(lhr).status, 'BLOCK');
});

// Fixtures and generated output stay in the same ignored area as real runs.
test('serve only built files on loopback, including clean Astro routes', async (t) => {
  const { serveBuild } = await import('./qa-server.mjs');
  const shots = path.resolve(import.meta.dirname, '../../shots');
  await mkdir(shots, { recursive: true });
  const dir = await mkdtemp(path.join(shots, 'fixture-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(path.join(dir, 'insights'));
  await writeFile(path.join(dir, 'index.html'), '<a href="/insights">OK</a><a href="/missing">Broken</a><a href="#absent">Fragment</a><a href="https://external.invalid/">Never visit live sites</a>');
  await writeFile(path.join(dir, 'insights/index.html'), 'Insights');
  await symlink(path.join(dir, '..'), path.join(dir, 'outside'));
  const server = await serveBuild(dir);
  try {
    assert.equal(new URL(server.origin).hostname, '127.0.0.1');
    assert.deepEqual(server.pages, ['/', '/insights/']);
    assert.equal(await (await fetch(`${server.origin}/insights?q=1`)).text(), 'Insights');
    assert.equal((await fetch(`${server.origin}/missing`)).status, 404);
    assert.equal((await fetch(`${server.origin}/outside/`)).status, 404);
    const { checkLinks } = await import('./qa-links.mjs');
    const links = await checkLinks(server);
    assert.equal(links.status, 'FAIL');
    assert.deepEqual(links.errors.map(e => e.target).sort(), ['/#absent', '/missing']);
    assert.equal(links.checked.length, 3);
    assert.equal((await fetch(server.origin, { method: 'POST' })).status, 405);
  } finally { await server.close(); }
  await assert.rejects(fetch(server.origin, { signal: AbortSignal.timeout(1000) }));
});

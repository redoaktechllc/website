import path from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';

const categories = ['performance', 'accessibility', 'seo'];
export function assessLighthouse(lhr) {
  if (lhr.runtimeError || lhr.configSettings?.formFactor !== 'mobile') {
    return { status: 'BLOCK', reason: lhr.runtimeError?.message || 'No mobile measurement' };
  }
  const scores = {};
  for (const key of categories) {
    const score = lhr.categories?.[key]?.score;
    if (!Number.isFinite(score) || score < 0 || score > 1) return { status: 'BLOCK', reason: `Missing/invalid ${key}` };
    scores[key] = score * 100;
  }
  return { status: Object.values(scores).every(n => n >= 90) ? 'PASS' : 'FAIL', scores };
}

// Use the already installed browser, with an isolated profile and ephemeral CDP
// port. No CLI autoinstall, remote debugging service, or scores from old runs.
export async function auditHome({ origin, dir, profile, chromium }) {
  const { default: lighthouse } = await import('lighthouse');
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium', timeout: 15000,
    args: ['--remote-debugging-address=127.0.0.1', '--remote-debugging-port=0',
      '--disable-background-networking', '--proxy-server=127.0.0.1:1',
      `--proxy-bypass-list=<-loopback>;${new URL(origin).host}`],
  });
  try {
    const port = Number((await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]);
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Missing local Chrome debugging port');
    const { lhr } = await lighthouse(origin + '/', { port, hostname: '127.0.0.1', formFactor: 'mobile',
      onlyCategories: categories, maxWaitForLoad: 30000, logLevel: 'error' });
    await writeFile(path.join(dir, 'lighthouse.json'), JSON.stringify(lhr));
    if (lhr.finalDisplayedUrl !== origin + '/' && lhr.finalUrl !== origin + '/') throw Error('Unexpected audit URL');
    return { ...assessLighthouse(lhr), route: '/', artifact: 'lighthouse.json' };
  } finally { await context.close(); }
}

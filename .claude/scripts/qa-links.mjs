// Check rendered static HTML without requiring Playwright or visiting the live site.
export async function checkLinks({ origin, pages }) {
  const { parse } = await import('parse5'); // part of the installed Astro stack
  const docs = new Map();
  const checked = [];
  const errors = [];
  function documentAt(url) {
    if (!docs.has(url)) docs.set(url, (async () => {
      const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(5000) });
      const doc = { status: res.status, ids: new Set(), links: new Set(), base: url };
      if (!res.ok || !res.headers.get('content-type')?.includes('text/html')) {
        await res.body?.cancel(); return doc;
      }
      let hasBase = false;
      function walk(node) {
        const attrs = Object.fromEntries((node.attrs || []).map(a => [a.name, a.value]));
        if (attrs.id) doc.ids.add(attrs.id);
        if (node.tagName === 'a' && attrs.name) doc.ids.add(attrs.name);
        if (!hasBase && node.tagName === 'base' && attrs.href) {
          doc.base = new URL(attrs.href, url).href; hasBase = true;
        }
        if (['a', 'area'].includes(node.tagName) && attrs.href !== undefined) doc.links.add(attrs.href);
        for (const child of node.childNodes || []) walk(child);
      }
      walk(parse(await res.text()));
      return doc;
    })());
    return docs.get(url);
  }
  for (const page of pages) {
    const source = await documentAt(origin + page);
    if (source.status !== 200) throw Error(`Cannot inspect ${page}: HTTP ${source.status}`);
    for (const href of source.links) {
      try {
        const target = new URL(href, source.base);
        if (![origin, 'https://redoakllc.tech', 'http://redoakllc.tech'].includes(target.origin)) continue;
        // Do not let a double-slash path turn into a new network authority.
        const destination = origin + target.pathname + target.search;
        const result = await documentAt(destination);
        const entry = { page, target: target.pathname + target.search + target.hash, http: result.status };
        checked.push(entry);
        if (result.status !== 200) errors.push(entry);
        else if (target.hash && target.hash.toLowerCase() !== '#top' && !result.ids.has(decodeURIComponent(target.hash.slice(1)))) {
          errors.push({ ...entry, reason: 'Missing fragment' });
        }
      } catch (e) { errors.push({ page, href, reason: e.message }); }
    }
  }
  return { status: errors.length ? 'FAIL' : 'PASS', checked, errors };
}

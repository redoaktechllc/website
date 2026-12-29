// Which post brought a visitor. Our Vercel plan can't report utm_ tags, but it does report page paths,
// so a tagged visit is also counted as a view of /from/<source>/<post>. Nothing personal: the tags come
// from our own links, and only short plain words are accepted.
const WORD = /^[a-z0-9][a-z0-9_-]{0,39}$/;

/** The path to count, or null for an untagged visit or a click from one of our own pages. */
export function sourcePath(search: string, referrer: string, origin: string): string | null {
  if (referrer === origin || referrer.startsWith(origin + "/")) return null;
  const q = new URLSearchParams(search);
  const word = (key: string) => {
    const v = (q.get(key) ?? "").toLowerCase();
    return WORD.test(v) ? v : null;
  };
  const source = word("utm_source");
  return source && `/from/${source}/${word("utm_content") ?? "untagged"}`;
}

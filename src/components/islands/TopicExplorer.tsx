// /education topic index: search + level filter over the 20 topics, each a native <details> row.
// Every topic's full text is server-rendered (good for SEO and for readers without JavaScript);
// the island only hides rows that don't match. The controls show once JavaScript runs (html.js).
// Deep links: #topic-<slug> clears the filters and opens that topic.
import { useEffect, useMemo, useState } from "react";
import type { Level, LevelId, Topic } from "@/lib/education";

interface Props {
  topics: Topic[];
  levels: Level[];
  /** Ways to learn each level, from offers.ts (names and links only). */
  learnIn: Record<LevelId, { name: string; href: string }[]>;
}

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

function Highlight({ text, words }: { text: string; words: string[] }) {
  if (!words.length) return <>{text}</>;
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return (
    <>
      {text.split(re).map((part, i) =>
        i % 2 === 1 ? (
          <mark key={i} className="rounded-[3px] bg-ink/10 px-[2px] text-inherit">
            {part}
          </mark>
        ) : (
          part
        )
      )}
    </>
  );
}

export default function TopicExplorer({ topics, levels, learnIn }: Props) {
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState<LevelId | "all">("all");

  const words = useMemo(() => norm(query).split(/\s+/).filter(Boolean), [query]);
  const index = useMemo(
    () =>
      Object.fromEntries(
        topics.map((t) => [t.slug, norm([t.title, t.outcome, t.summary, ...t.covers, ...t.keywords].join(" "))])
      ),
    [topics]
  );
  const visible = (t: Topic) =>
    (level === "all" || t.level === level) && words.every((w) => index[t.slug].includes(w));
  const count = topics.filter(visible).length;

  // Open the topic named in the URL hash, clearing filters so it can't be hidden.
  useEffect(() => {
    const openFromHash = () => {
      const id = decodeURIComponent(location.hash.slice(1));
      if (!id.startsWith("topic-")) return;
      setQuery("");
      setLevel("all");
      requestAnimationFrame(() => {
        const el = document.getElementById(id) as HTMLDetailsElement | null;
        if (!el) return;
        el.open = true;
        el.scrollIntoView({ block: "start" });
        el.querySelector("summary")?.focus({ preventScroll: true });
      });
    };
    openFromHash();
    window.addEventListener("hashchange", openFromHash);
    return () => window.removeEventListener("hashchange", openFromHash);
  }, []);

  const levelOf = (id: LevelId) => levels.find((l) => l.id === id)!;
  const filters: { id: LevelId | "all"; label: string }[] = [{ id: "all", label: "All" }, ...levels.map((l) => ({ id: l.id, label: l.label }))];

  return (
    <div>
      <div className="hidden flex-col gap-[13px] [.js_&]:flex lg:flex-row lg:items-center lg:justify-between lg:gap-[34px]">
        <div className="relative lg:w-[24rem]">
          <label htmlFor="topic-search" className="sr-only">
            Search topics
          </label>
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            className="pointer-events-none absolute top-1/2 left-[14px] size-[18px] -translate-y-1/2 text-ink-70"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            id="topic-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search: prompts, GitHub, tokens, agents"
            autoComplete="off"
            className="h-12 w-full rounded-lg border border-line bg-white pr-[76px] pl-[42px] [&::-webkit-search-cancel-button]:appearance-none text-[1rem] text-ink placeholder:text-ink-70/80 transition-colors duration-200 hover:border-ink/40 focus-visible:border-ink"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                document.getElementById("topic-search")?.focus();
              }}
              className="absolute top-1/2 right-[5px] h-10 -translate-y-1/2 cursor-pointer rounded-md px-[13px] text-sm font-medium text-ink-70 transition-colors duration-200 hover:bg-sand hover:text-ink"
            >
              Clear
            </button>
          )}
        </div>
        <div role="group" aria-label="Filter by level" className="flex flex-wrap gap-[8px]">
          {filters.map((f) => {
            const on = level === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={on}
                onClick={() => setLevel(f.id)}
                className={
                  "h-11 shrink-0 cursor-pointer rounded-full border px-[16px] text-sm font-medium whitespace-nowrap transition-colors duration-200 active:scale-[0.98] " +
                  (on ? "border-ink bg-ink text-white" : "border-line bg-white text-ink hover:border-ink/40")
                }
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      <p aria-live="polite" className="mt-[21px] hidden text-sm tabular-nums text-ink-70 [.js_&]:block">
        {count === topics.length ? `All ${topics.length} topics` : `${count} of ${topics.length} topics`}
      </p>

      <ol className="mt-[13px] border-t border-ink">
        {topics.map((t, i) => {
          const lv = levelOf(t.level);
          return (
            <li key={t.slug} hidden={!visible(t)}>
              <details id={`topic-${t.slug}`} className="group border-b border-line scroll-mt-[96px]">
                <summary className="grid cursor-pointer list-none grid-cols-[2.25rem_1fr_auto] items-baseline gap-x-[13px] py-[21px] transition-colors duration-200 marker:hidden md:grid-cols-[4.5rem_1fr_9rem_auto] md:gap-x-[21px] md:px-[8px] [@media(hover:hover)]:hover:bg-sand/50 [&::-webkit-details-marker]:hidden">
                  <span className="col-start-1 row-start-1 font-heading text-sm font-bold tabular-nums text-ink-70 md:text-[1.0625rem]">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3 className="col-start-2 row-start-1 font-heading text-[1.125rem] leading-[1.25] font-extrabold text-balance md:text-[1.3125rem]">
                    <Highlight text={t.title} words={words} />
                  </h3>
                  <span className="col-start-2 row-start-2 mt-[5px] text-[0.9375rem] text-pretty text-ink-70">{t.outcome}</span>
                  <span className="col-start-3 row-start-1 hidden text-sm text-ink-70 md:block">{lv.label}</span>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    className="col-start-3 row-span-2 row-start-1 size-5 self-center text-ink-70 md:col-start-4 transition-transform duration-200 ease-out group-open:rotate-45 motion-reduce:transition-none"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                  >
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </summary>
                <div className="grid gap-x-[55px] gap-y-[21px] pb-[34px] pl-[calc(2.25rem+13px)] md:grid-cols-[1.618fr_1fr] md:pl-[calc(4.5rem+29px)] md:pr-[55px]">
                  <div>
                    <p className="max-w-[60ch] text-[1.0625rem] leading-[1.618] text-pretty">{t.summary}</p>
                    <p className="mt-[21px] text-sm font-semibold">What we cover</p>
                    <ul className="mt-[8px] grid gap-[5px] text-pretty text-ink-70">
                      {t.covers.map((c) => (
                        <li key={c} className="relative pl-[18px] before:absolute before:top-[0.7em] before:left-0 before:h-px before:w-[8px] before:bg-ink-70">
                          {c}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div className="md:border-l md:border-line md:pl-[34px]">
                    <p className="text-sm font-semibold">
                      {lv.label}
                      <span className="font-normal text-ink-70"> · {lv.name}</span>
                    </p>
                    <p className="mt-[13px] text-sm font-semibold">Learn it in</p>
                    <ul className="mt-[5px] grid gap-[2px]">
                      {learnIn[t.level].map((w) => (
                        <li key={w.href + w.name}>
                          <a
                            href={w.href}
                            className="inline-flex min-h-9 items-center font-medium underline decoration-ink/30 underline-offset-4 transition-colors duration-200 hover:decoration-ink"
                          >
                            {w.name}
                          </a>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-[13px] text-[0.8125rem] leading-[1.6] text-ink-70">Also searched as: {t.keywords.join(", ")}</p>
                  </div>
                </div>
              </details>
            </li>
          );
        })}
      </ol>

      {count === 0 && (
        <div className="border-b border-line py-[34px]">
          <p className="font-heading text-[1.3125rem] font-extrabold">Nothing on the list matches “{query}”.</p>
          <p className="mt-[8px] max-w-[50ch] text-pretty text-ink-70">
            We probably still teach it. Ask on a{" "}
            <a href="/book" className="font-medium text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink">
              free 20-minute call
            </a>
            , or{" "}
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setLevel("all");
              }}
              className="cursor-pointer font-medium text-ink underline decoration-ink/30 underline-offset-4 hover:decoration-ink"
            >
              show all topics
            </button>
            .
          </p>
          <div className="mt-[21px] flex flex-wrap items-center gap-[8px]">
            <span className="text-sm text-ink-70">Try</span>
            {["prompts", "GitHub", "agents", "privacy"].map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  setQuery(term);
                  setLevel("all");
                }}
                className="h-11 cursor-pointer rounded-full border border-line bg-white px-[16px] text-sm font-medium transition-colors duration-200 hover:border-ink/40 active:scale-[0.98]"
              >
                {term}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

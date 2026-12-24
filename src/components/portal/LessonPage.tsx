// /portal/level/<n>/<slug>: one lesson and its checklist (plan §7 "Lesson").
// The text is Markdown from the database. react-markdown builds elements and never inserts raw HTML.
// TODO(copy): all wording outside the lesson.
import { useCallback, useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { usePortal, logout, type Loaded } from "@/components/portal/usePortal";
import { FocusHeading, LoadFailure, Main, Skeleton, TopBar, cx, primaryCta, textLink } from "@/components/portal/ui";
import type { PortalError } from "@/lib/portal/errors";
import { loadLesson, neighbours, setDone, type LessonContent } from "@/lib/portal/lesson";
import { portalClient } from "@/lib/portal/supabase";
import { lessonHref } from "@/lib/portal/view";

type Ready = Extract<Loaded, { kind: "ok" }>;

export default function LessonPage({ slug }: { slug: string }) {
  const { data, retry } = usePortal();
  return (
    <>
      <TopBar active="journey" signedIn={data.kind !== "loading"} isOwner={data.kind === "ok" && data.account.isOwner} onLogout={logout} />
      <Main>
        {data.kind === "loading" && <Skeleton />}
        {data.kind === "error" && <LoadFailure error={data.error} onRetry={retry} />}
        {data.kind === "ok" && <Lesson data={data} slug={slug} />}
      </Main>
    </>
  );
}

function Lesson({ data, slug }: { data: Ready; slug: string }) {
  const [found, setFound] = useState<{ lesson: LessonContent | null } | { error: PortalError } | null>(null);
  const load = useCallback(async () => {
    setFound(null);
    setFound(await loadLesson(portalClient()!, data.account.userId, slug));
  }, [data.account.userId, slug]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (found && "lesson" in found && found.lesson) document.title = `${found.lesson.title} | Red Oak`;
  }, [found]);

  if (!found) return <Skeleton />;
  if ("error" in found) return <LoadFailure error={found.error} onRetry={load} />;
  if (!found.lesson)
    return (
      <>
        <FocusHeading>This lesson isn't open to you</FocusHeading>
        <p className="mt-3 max-w-[60ch] text-pretty text-ink-70">
          {data.state.intakeRequired ? "Member lessons open after your intake." : "It may be part of a paid plan, or not published yet."}
        </p>
        <a href={data.state.intakeRequired ? "/portal/welcome" : "/portal"} className={cx(primaryCta, "mt-8 w-full sm:w-auto")}>{data.state.intakeRequired ? "Start intake" : "Back to your roadmap"}</a>
      </>
    );

  const { lesson } = found;
  const { previous, next } = neighbours(data.state, slug);
  return (
    <article className="mx-auto max-w-[44rem]">
      <a href="/portal" className={cx(textLink, "inline-flex min-h-11 items-center")}>Back to your roadmap</a>
      <FocusHeading className="mt-4">{lesson.title}</FocusHeading>
      {lesson.videoUrl && lesson.transcript && (
        // TODO(owner): once video hosting is chosen, add its host to media-src in vercel.json.
        <figure className="mt-8">
          <video controls preload="metadata" src={lesson.videoUrl} aria-label={`Video: ${lesson.title}`} className="aspect-video w-full rounded-lg bg-char" />
          <figcaption>
            <details className="mt-2">
              <summary className="min-h-11 cursor-pointer py-2.5 font-medium text-ink">Read the transcript</summary>
              <p className="whitespace-pre-line text-ink-70">{lesson.transcript}</p>
            </details>
          </figcaption>
        </figure>
      )}
      <div className="article-prose lesson-prose mt-8">
        <ReactMarkdown remarkPlugins={[remarkGfm]} disallowedElements={["img"]}
          components={{
            h1: ({ children }) => <h2>{children}</h2>,
            a: ({ href, children }) => <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>,
            pre: ({ children }) => <pre tabIndex={0}>{children}</pre>,
            table: ({ children }) => <div className="table-scroll" tabIndex={0} role="region" aria-label="Table"><table>{children}</table></div>,
          }}>
          {lesson.body}
        </ReactMarkdown>
      </div>
      <Checklist lesson={lesson} userId={data.account.userId} next={next} />
      <nav aria-label="Lessons" className="mt-10 flex flex-wrap justify-between gap-x-6 gap-y-2 border-t border-line pt-4">
        {previous ? <a href={lessonHref(previous.level, previous.slug)} className={cx(textLink, "inline-flex min-h-11 items-center")}>Previous: {previous.title}</a> : <span />}
        {next && <a href={lessonHref(next.level, next.slug)} className={cx(textLink, "inline-flex min-h-11 items-center")}>Next: {next.title}</a>}
      </nav>
    </article>
  );
}

function Checklist({ lesson, userId, next }: { lesson: LessonContent; userId: string; next: { title: string; level: string; slug: string } | null }) {
  const [done, setChecked] = useState(lesson.done);
  const [saving, setSaving] = useState<string[]>([]);
  const [status, setStatus] = useState("");
  if (!lesson.homework.length) return null;
  const complete = lesson.homework.every((h) => done.includes(h.id));

  async function toggle(id: string, on: boolean) {
    const change = (add: boolean) => setChecked((d) => (add ? [...d.filter((x) => x !== id), id] : d.filter((x) => x !== id)));
    change(on);
    setSaving((s) => [...s, id]);
    setStatus("");
    const failed = await setDone(portalClient()!, userId, lesson.slug, id, on);
    setSaving((s) => s.filter((x) => x !== id));
    if (failed) change(!on);
    setStatus(failed ? `Couldn't save. Try again. Error ref ${failed.ref}` : "Saved");
  }

  return (
    <section aria-labelledby="checklist-title" className="mt-12 border-t border-line pt-8">
      <h2 id="checklist-title" className="font-heading text-h3 font-extrabold text-ink">Checklist</h2>
      <ul className="mt-3">
        {lesson.homework.map((h) => (
          <li key={h.id}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 py-2 text-ink">
              <input type="checkbox" checked={done.includes(h.id)} disabled={saving.includes(h.id)} onChange={(e) => void toggle(h.id, e.target.checked)} className="size-5 shrink-0 accent-ink" />
              {h.label}
            </label>
          </li>
        ))}
      </ul>
      <p aria-live="polite" className="mt-2 min-h-6 text-ink-70">{complete && !saving.length && !status.startsWith("Couldn't") ? `Lesson done${next ? ` · Next: ${next.title}` : ""}` : status}</p>
    </section>
  );
}

// /portal/lesson?id=…: a lesson Giancarlo sent this student. Read it, do the exercise, answer the
// check. The database marks it and decides when it's done.
// TODO(copy): all wording outside the lesson.
import { useCallback, useEffect, useState } from "react";
import Prose from "@/components/portal/Prose";
import Question from "@/components/portal/Question";
import { usePortal, logout } from "@/components/portal/usePortal";
import { FocusHeading, InlineError, LoadFailure, Main, Skeleton, TopBar, cx, inputClass, primaryCta, secondaryCta, textLink } from "@/components/portal/ui";
import type { PortalError } from "@/lib/portal/errors";
import { answerLesson, LIMITS, loadMyLessons, type Mark, type MyLesson } from "@/lib/portal/personal";
import { portalClient } from "@/lib/portal/supabase";

export default function PersonalLesson() {
  const { data, retry } = usePortal();
  return (
    <>
      <TopBar active="journey" signedIn={data.kind !== "loading"} isOwner={data.kind === "ok" && data.account.isOwner} onLogout={logout} />
      <Main>
        {data.kind === "loading" && <Skeleton />}
        {data.kind === "error" && <LoadFailure error={data.error} onRetry={retry} />}
        {data.kind === "ok" && <Find />}
      </Main>
    </>
  );
}

function Find() {
  const [found, setFound] = useState<Awaited<ReturnType<typeof loadMyLessons>> | null>(null);
  const load = useCallback(async () => {
    setFound(null);
    setFound(await loadMyLessons(portalClient()!));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  if (!found) return <Skeleton />;
  if ("error" in found) return <LoadFailure error={found.error} onRetry={load} />;
  const id = new URLSearchParams(window.location.search).get("id");
  const lesson = found.lessons.find((l) => l.id === id);
  if (!lesson)
    return (
      <>
        <FocusHeading>We can't find this lesson</FocusHeading>
        <p className="mt-3 max-w-[60ch] text-pretty text-ink-70">It may belong to another account, or Giancarlo may be changing it.</p>
        <a href="/portal" className={cx(primaryCta, "mt-8 w-full sm:w-auto")}>Back to your account</a>
      </>
    );
  return <Lesson lesson={lesson} />;
}

function Lesson({ lesson }: { lesson: MyLesson }) {
  const [work, setWork] = useState(lesson.work);
  const [picks, setPicks] = useState<(number | null)[]>(lesson.checks.map((_, i) => lesson.picks?.[i] ?? null));
  const [marks, setMarks] = useState<Mark[]>([]);
  const [done, setDone] = useState(!!lesson.completed_at);
  const [status, setStatus] = useState("");
  const [error, setError] = useState<PortalError | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    document.title = `${lesson.title} | Red Oak`;
  }, [lesson.title]);

  const ready = picks.every((p) => p !== null);
  async function save(check: boolean) {
    setBusy(true);
    setStatus("");
    const r = await answerLesson(portalClient()!, lesson.id, work, check ? (picks as number[]) : null);
    setBusy(false);
    if ("error" in r) return setError(r.error);
    setError(null);
    setDone(r.completed);
    if (check) setMarks(r.marks);
    const wrong = r.marks.filter((m) => !m.right).length;
    if (r.completed && (!check || !wrong)) setStatus(check ? "Lesson done. Giancarlo can see your work." : "Saved.");
    else if (!check) setStatus("Saved.");
    else if (wrong) setStatus(`${wrong} to look at again. Read the notes, change your answer and check again.`);
    else setStatus("All correct. Write your exercise result above to finish the lesson.");
  }

  return (
    <article className="mx-auto max-w-[44rem]">
      <a href="/portal" className={cx(textLink, "inline-flex min-h-11 items-center")}>Back to your account</a>
      <p className="mt-4 text-[0.92rem] text-ink-70">Made for you{done && " · Done"}</p>
      <FocusHeading className="mt-1">{lesson.title}</FocusHeading>
      <div className="mt-8"><Prose>{lesson.body}</Prose></div>

      <section aria-labelledby="try-title" className="mt-12 border-t border-line pt-8">
        <h2 id="try-title" className="font-heading text-h3 font-extrabold text-ink">Try it</h2>
        <div className="mt-3"><Prose>{lesson.exercise}</Prose></div>
        <label htmlFor="work" className="mt-6 block font-medium text-ink">Your result</label>
        <p id="work-hint" className="mt-1 text-[0.92rem] text-ink-70">Giancarlo reads this before you talk. Leave out passwords and other people's private details.</p>
        <textarea id="work" aria-describedby="work-hint" rows={7} maxLength={LIMITS.work} value={work} onChange={(e) => setWork(e.target.value)} className={cx(inputClass, "mt-3 h-auto min-h-40 py-3")} />
        <button type="button" disabled={busy || !work.trim()} onClick={() => void save(false)} className={cx(secondaryCta, "mt-3 w-full sm:w-auto")}>Save my work</button>
      </section>

      {lesson.checks.length > 0 && (
        <section aria-labelledby="check-title" className="mt-12 border-t border-line pt-8">
          <h2 id="check-title" className="font-heading text-h3 font-extrabold text-ink">Check yourself</h2>
          <div className="mt-6 grid gap-10">
            {lesson.checks.map((c, i) => (
              <div key={i}>
                <Question q={{ key: `check-${i}`, kind: "single", question: c.question, choices: c.choices }} value={picks[i] === null ? undefined : c.choices[picks[i]!]}
                  describedBy={marks[i] ? `mark-${i}` : undefined}
                  onChange={(v) => { setPicks(picks.map((p, n) => (n === i ? c.choices.indexOf(v as string) : p))); setMarks(marks.map((m, n) => (n === i ? undefined! : m))); }} />
                {marks[i] && (
                  <p id={`mark-${i}`} className={cx("mt-3 border-l-2 pl-3 text-pretty text-ink", marks[i].right ? "border-ink" : "border-brand")}>
                    <span className="font-medium">{marks[i].right ? "Correct." : "Not quite."}</span> {marks[i].why}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
      <button type="button" disabled={busy || !ready} onClick={() => void save(true)} className={cx(primaryCta, "mt-8 w-full sm:w-auto")}>
        {busy ? "Saving…" : lesson.checks.length ? "Check my answers" : "Finish the lesson"}
      </button>
      <p role="status" className="mt-3 min-h-6 text-pretty text-ink">{status}</p>
      {error && <InlineError error={error} />}
    </article>
  );
}

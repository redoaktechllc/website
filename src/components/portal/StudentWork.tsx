// On /portal/admin, for one student: the lessons made for them and the owner's private call notes.
import { useState } from "react";
import Prose from "@/components/portal/Prose";
import { cx, inputClass, primaryCta, secondaryCta, textLink } from "@/components/portal/ui";
import type { OwnerAction } from "@/lib/portal/admin";
import { cleanDraft, draftProblem, LIMITS, missed, type Check, type Draft, type Note, type StudentLesson } from "@/lib/portal/personal";
import { fmtDate } from "@/lib/portal/view";

/** Runs an action, reloads this student, and says whether it worked. */
export type Run = (action: OwnerAction, ask?: string) => Promise<boolean>;
const box = cx(inputClass, "h-auto py-3");
const small = cx(textLink, "min-h-11 cursor-pointer disabled:opacity-60");
const h2 = "font-heading font-bold text-ink";

function statusOf(l: StudentLesson) {
  if (l.status === "requested") return "Being written";
  if (l.status === "failed") return "The AI couldn't write this one";
  if (l.status === "draft") return "Draft, only you can see it";
  return l.completed_at ? `Done ${fmtDate(l.completed_at)}` : l.worked_at ? "Sent, started" : "Sent, not started";
}

export function Lessons({ client, who, lessons, ideas, busy, run, reload }: { client: string; who: string; lessons: StudentLesson[]; ideas: string[]; busy: boolean; run: Run; reload: () => void }) {
  const [idea, setIdea] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const ask = (text: string) => run({ fn: "owner_request_lesson", args: { client, idea: text } });
  const waiting = lessons.some((l) => l.status === "requested");
  const unused = ideas.filter((i) => !lessons.some((l) => l.idea === i));
  return (
    <section aria-label={`Lessons for ${who}`} className="md:col-span-2">
      <h2 className={h2}>Lessons for {who}</h2>
      <p className="mt-1 max-w-[70ch] text-pretty text-ink-70">Your AI drafts a lesson from their answers. They see it only after you send it.</p>
      {unused.length > 0 && (
        <ul className="mt-3 divide-y divide-line border-y border-line">
          {unused.map((i) => (
            <li key={i} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-2">
              <span className="min-w-0 flex-1 basis-64 text-pretty text-ink">{i}</span>
              <button type="button" disabled={busy} aria-label={`Draft this lesson: ${i}`} onClick={() => void ask(i)} className={small}>Draft this lesson</button>
            </li>
          ))}
        </ul>
      )}
      <form className="mt-4 flex flex-col gap-3 sm:flex-row" onSubmit={async (e) => { e.preventDefault(); if (idea.trim() && (await ask(idea.trim()))) setIdea(""); }}>
        <input aria-label="Your own lesson idea" placeholder="Or type your own idea" maxLength={LIMITS.idea} value={idea} onChange={(e) => setIdea(e.target.value)} className={inputClass} />
        <button type="submit" disabled={busy || !idea.trim()} className={cx(secondaryCta, "shrink-0")}>Draft it</button>
      </form>
      {waiting && (
        <p className="mt-3 text-ink-70">
          Drafts take up to 5 minutes, while your Mac and the local AI are on. <button type="button" onClick={reload} className={small}>Check again</button>
        </p>
      )}
      {lessons.length > 0 && (
        <ul className="mt-4 divide-y divide-line border-y border-line">
          {lessons.map((l) => (
            <li key={l.id}>
              <button type="button" aria-expanded={open === l.id} onClick={() => setOpen(open === l.id ? null : l.id)} className="flex min-h-14 w-full cursor-pointer flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3 text-left">
                <span className="min-w-0 font-medium break-words text-ink">{l.title || l.idea}</span>
                <span className="text-[0.9rem] text-ink-70">{statusOf(l)}</span>
              </button>
              {open === l.id && (l.status === "sent" ? <Sent lesson={l} who={who} busy={busy} run={run} /> : <Editor key={l.status} lesson={l} who={who} busy={busy} run={run} />)}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Sent({ lesson, who, busy, run }: { lesson: StudentLesson; who: string; busy: boolean; run: Run }) {
  const wrong = missed(lesson);
  return (
    <div className="grid gap-4 pb-6">
      <div>
        <h3 className="font-medium text-ink">Their exercise</h3>
        <p className="mt-1 max-w-[70ch] break-words whitespace-pre-line text-ink">{lesson.work || "Nothing yet."}</p>
      </div>
      {lesson.first_picks && (
        <div>
          <h3 className="font-medium text-ink">Missed on the first try</h3>
          {wrong.length ? (
            <ul className="mt-1 list-disc space-y-1 pl-5 text-pretty text-ink">
              {wrong.map((m) => <li key={m.question}>{m.question} They chose “{m.picked}”. The answer is “{m.right}”.</li>)}
            </ul>
          ) : <p className="mt-1 text-ink">Nothing. All correct.</p>}
        </div>
      )}
      <details>
        <summary className="min-h-11 cursor-pointer py-2.5 font-medium text-ink">Read the lesson</summary>
        <div className="max-w-[70ch]"><Prose>{`${lesson.body}\n\n## Try it\n\n${lesson.exercise}`}</Prose></div>
      </details>
      {!lesson.worked_at && (
        <button type="button" disabled={busy} onClick={() => void run({ fn: "owner_unsend_lesson", args: { lesson: lesson.id } }, `Take this lesson back from ${who}?`)} className={cx(small, "justify-self-start")}>Take it back to change it</button>
      )}
    </div>
  );
}

const EMPTY: Check = { question: "", choices: ["", "", ""], answer: 0, why: "" };

function Editor({ lesson, who, busy, run }: { lesson: StudentLesson; who: string; busy: boolean; run: Run }) {
  const [d, setD] = useState<Draft>({ title: lesson.title || lesson.idea.slice(0, LIMITS.title), body: lesson.body, exercise: lesson.exercise, checks: lesson.checks });
  const [note, setNote] = useState("");
  const setCheck = (i: number, change: Partial<Check>) => setD({ ...d, checks: d.checks.map((c, n) => (n === i ? { ...c, ...change } : c)) });
  const id = (part: string) => `${lesson.id}-${part}`;
  if (lesson.status === "requested")
    return (
      <div className="pb-5">
        <p className="text-ink-70">The draft isn't here yet.</p>
        <button type="button" disabled={busy} className={small} onClick={() => void run({ fn: "owner_delete_lesson", args: { lesson: lesson.id } }, "Cancel this lesson?")}>Cancel it</button>
      </div>
    );
  async function save(send: boolean) {
    const problem = draftProblem(d);
    setNote(problem ?? "");
    if (problem) return;
    if (await run({ fn: "owner_save_lesson", args: { lesson: lesson.id, ...cleanDraft(d), send } }, send ? `Send this lesson to ${who}?` : undefined)) setNote("Saved.");
  }
  return (
    <div className="grid max-w-[46rem] gap-5 pb-8">
      <p className="text-pretty text-ink-70">{lesson.status === "failed" ? "You can write it here, or delete it and ask again." : "Written by AI, so read it closely before you send it. It can get facts and answers wrong."}</p>
      <label className="grid gap-1.5 font-medium text-ink" htmlFor={id("title")}>Title
        <input id={id("title")} maxLength={LIMITS.title} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} className={cx(inputClass, "font-normal")} />
      </label>
      <label className="grid gap-1.5 font-medium text-ink" htmlFor={id("body")}>Lesson
        <textarea id={id("body")} rows={16} maxLength={LIMITS.body} value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} className={cx(box, "font-normal")} />
      </label>
      <label className="grid gap-1.5 font-medium text-ink" htmlFor={id("exercise")}>Exercise
        <textarea id={id("exercise")} rows={6} maxLength={LIMITS.exercise} value={d.exercise} onChange={(e) => setD({ ...d, exercise: e.target.value })} className={cx(box, "font-normal")} />
      </label>
      {d.checks.map((c, i) => (
        <fieldset key={i} className="grid gap-3 border-t border-line pt-4">
          <legend className="sr-only">Question {i + 1}</legend>
          <div className="flex items-center justify-between gap-4">
            <span className="font-medium text-ink">Question {i + 1}</span>
            <button type="button" className={small} onClick={() => setD({ ...d, checks: d.checks.filter((_, n) => n !== i) })}>Remove</button>
          </div>
          <input aria-label={`Question ${i + 1}`} maxLength={LIMITS.question} value={c.question} onChange={(e) => setCheck(i, { question: e.target.value })} className={inputClass} />
          <p className="text-[0.9rem] text-ink-70">Mark the right answer.</p>
          {c.choices.map((choice, n) => (
            <div key={n} className="flex items-center gap-3">
              <input type="radio" name={id(`answer-${i}`)} aria-label={`Choice ${n + 1} is right`} checked={c.answer === n} onChange={() => setCheck(i, { answer: n })} className="size-5 shrink-0 cursor-pointer accent-brand" />
              <input aria-label={`Question ${i + 1}, choice ${n + 1}`} maxLength={LIMITS.choice} value={choice} onChange={(e) => setCheck(i, { choices: c.choices.map((x, m) => (m === n ? e.target.value : x)) })} className={inputClass} />
            </div>
          ))}
          <label className="grid gap-1.5 text-ink" htmlFor={id(`why-${i}`)}>Why it's right
            <textarea id={id(`why-${i}`)} rows={2} maxLength={LIMITS.why} value={c.why} onChange={(e) => setCheck(i, { why: e.target.value })} className={box} />
          </label>
        </fieldset>
      ))}
      {d.checks.length < LIMITS.checks && <button type="button" className={cx(small, "justify-self-start")} onClick={() => setD({ ...d, checks: [...d.checks, EMPTY] })}>Add a question</button>}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <button type="button" disabled={busy} className={primaryCta} onClick={() => void save(true)}>Send to {who}</button>
        <button type="button" disabled={busy} className={secondaryCta} onClick={() => void save(false)}>Save draft</button>
        <button type="button" disabled={busy} className={small} onClick={() => void run({ fn: "owner_delete_lesson", args: { lesson: lesson.id } }, "Delete this lesson?")}>Delete</button>
      </div>
      <p role="status" className="min-h-6 text-ink">{note}</p>
    </div>
  );
}

export function CallNotes({ client, notes, busy, run }: { client: string; notes: Note[]; busy: boolean; run: Run }) {
  const [note, setNote] = useState("");
  return (
    <section aria-label="Call notes" className="md:col-span-2">
      <h2 className={h2}>Call notes</h2>
      <p className="mt-1 text-ink-70">Only you can read these. The AI never does.</p>
      <form className="mt-3 grid max-w-[46rem] gap-3" onSubmit={async (e) => { e.preventDefault(); if (note.trim() && (await run({ fn: "owner_add_note", args: { client, note: note.trim() } }))) setNote(""); }}>
        <textarea aria-label="New call note" rows={3} maxLength={LIMITS.note} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What you covered, and what's next" className={box} />
        <button type="submit" disabled={busy || !note.trim()} className={cx(secondaryCta, "sm:justify-self-start")}>Save note</button>
      </form>
      {notes.length > 0 && (
        <ul className="mt-4 max-w-[46rem] divide-y divide-line border-y border-line">
          {notes.map((n) => (
            <li key={n.id} className="py-3">
              <div className="flex items-center justify-between gap-4 text-[0.9rem] text-ink-70">
                {new Date(n.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                <button type="button" disabled={busy} className={small} onClick={() => void run({ fn: "owner_delete_note", args: { note_id: n.id } }, "Delete this note?")}>Delete</button>
              </div>
              <p className="break-words whitespace-pre-line text-ink">{n.note}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

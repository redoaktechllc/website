// Lesson workspace: explanation, examples, code, exercises, the tutor, a knowledge check and
// challenge submission. Completion is earned: the check passed and every exercise attempted.
import { useEffect, useMemo, useRef, useState } from "react";
import { Copy } from "lucide-react";
import {
  exerciseDone,
  gradeCheck,
  idx,
  lessonComplete,
  nodeStatus,
  whyItMatters,
  type Campaign,
  type CheckResult,
} from "@/lib/learn/engine";
import { simulatedTutor, type TutorReply } from "@/lib/learn/integrations";
import { store } from "@/lib/learn/store";
import { stageLabel, type LearnerState, type Lesson, type LessonBlock } from "@/lib/learn/types";
import { href } from "./LearningEngine";
import { EvidenceForm } from "./Verification";
import { SectionTitle, SimTag, cx, link, primaryCta } from "./ui";

/* ---------------- Blocks ---------------- */

function CodeBlock({ block }: { block: Extract<LessonBlock, { kind: "code" }> }) {
  const [copied, setCopied] = useState(false);
  return (
    <figure className="my-8">
      <figcaption className="mb-2 flex items-center justify-between gap-3 text-sm text-ink-70">
        <span>{block.caption}</span>
        <button
          type="button"
          className="inline-flex min-h-11 items-center gap-1.5 text-ink hover:underline"
          onClick={() => {
            navigator.clipboard?.writeText(block.code).then(() => {
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1500);
            });
          }}
        >
          <Copy className="size-3.5" aria-hidden="true" />
          <span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
        </button>
      </figcaption>
      <pre className="overflow-x-auto rounded-lg bg-char p-4 text-[0.85rem] leading-relaxed text-white/90 sm:p-5" tabIndex={0} aria-label={`Code: ${block.caption}`}>
        <code className="font-mono">{block.code}</code>
      </pre>
    </figure>
  );
}

function Exercise({ lesson, block, state }: { lesson: Lesson; block: Extract<LessonBlock, { kind: "exercise" }>; state: LearnerState }) {
  const saved = state.lessons[lesson.id]?.exercises[block.id]?.text ?? "";
  const [text, setText] = useState(saved);
  const [status, setStatus] = useState("");
  const timer = useRef<number | undefined>(undefined);
  const done = exerciseDone(state.lessons[lesson.id], block.id);

  useEffect(() => () => window.clearTimeout(timer.current), []);
  const save = (v: string) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      store.saveExercise(lesson.id, block.id, v);
      setStatus("Saved");
    }, 600);
  };

  return (
    <section className="my-10 rounded-lg border border-line bg-card p-5 sm:p-6" aria-labelledby={`ex-${block.id}`}>
      <p className="text-sm text-ink-70">Exercise · in your own words</p>
      <h3 id={`ex-${block.id}`} className="mt-1 text-pretty font-heading text-[1.1rem] font-extrabold leading-snug">
        {block.prompt}
      </h3>
      <textarea
        aria-labelledby={`ex-${block.id}`}
        rows={5}
        maxLength={2000}
        value={text}
        placeholder={block.placeholder ?? "Write your answer…"}
        onChange={(e) => {
          setText(e.target.value);
          setStatus("Saving…");
          save(e.target.value);
        }}
        className="mt-4 w-full rounded-lg border border-line bg-paper px-4 py-3 outline-none focus-visible:border-ink"
      />
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm text-ink-70">
        <span aria-live="polite">{status || (done ? "Saved" : "")}</span>
        <span>{done ? "Counts toward completion" : "Write at least a couple of sentences"}</span>
      </div>
      <details className="mt-3 text-[0.95rem]">
        <summary className="min-h-11 cursor-pointer py-2 font-medium">What a good answer includes</summary>
        <ul className="grid gap-1 pb-1 pl-5 text-ink-70 [list-style:disc]">
          {block.lookFor.map((l) => <li key={l}>{l}</li>)}
        </ul>
      </details>
    </section>
  );
}

function Blocks({ lesson, state }: { lesson: Lesson; state: LearnerState }) {
  return (
    <div className="article-prose">
      {lesson.blocks.map((b, i) => {
        switch (b.kind) {
          case "text":
            return (
              <section key={i}>
                {b.heading && <h2>{b.heading}</h2>}
                {b.body.map((p, j) => <p key={j}>{p}</p>)}
              </section>
            );
          case "example":
            return (
              <section key={i} className="my-8 border-l-2 border-ink pl-5">
                <p className="!mb-1 text-sm !text-ink-70">Example</p>
                <h3 className="font-heading text-[1.1rem] font-extrabold">{b.title}</h3>
                {b.body.map((p, j) => <p key={j} className="!mb-2 mt-2">{p}</p>)}
              </section>
            );
          case "code":
            return <CodeBlock key={i} block={b} />;
          case "exercise":
            return <Exercise key={b.id} lesson={lesson} block={b} state={state} />;
        }
      })}
    </div>
  );
}

/* ---------------- Knowledge check ---------------- */

function KnowledgeCheck({ lesson, state }: { lesson: Lesson; state: LearnerState }) {
  const lp = state.lessons[lesson.id];
  const passed = Boolean(lp?.check.passedAt);
  const [answers, setAnswers] = useState<Record<string, number>>(() =>
    passed ? Object.fromEntries(lesson.check.map((q) => [q.id, q.choices.findIndex((c) => c.correct)])) : {},
  );
  const [result, setResult] = useState<CheckResult | null>(() => (passed ? gradeCheck(lesson, answers) : null));
  const [error, setError] = useState("");

  const submit = (e: { preventDefault(): void }) => {
    e.preventDefault();
    if (lesson.check.some((q) => answers[q.id] === undefined)) {
      setError("Answer every question first.");
      return;
    }
    setError("");
    setResult(store.submitCheck(lesson.id, answers));
  };

  const right = result?.results.filter((r) => r.correct).length ?? 0;

  return (
    <section id="check" aria-labelledby="check-title" className="scroll-anchor">
      <SectionTitle id="check-title" aside={lp?.check.attempts ? <span className="text-sm text-ink-70">{lp.check.attempts} attempt{lp.check.attempts === 1 ? "" : "s"}</span> : undefined}>
        Check your understanding
      </SectionTitle>
      {passed ? (
        <p className="mb-6 font-medium">{lp!.check.firstTry ? "Passed on the first try." : `Passed after ${lp!.check.attempts} attempts.`} The explanations stay here for review.</p>
      ) : (
        <p className="mb-6 text-ink-70">Get every question right to pass. A wrong answer shows why it's wrong, not which one is right.</p>
      )}
      <form onSubmit={submit} noValidate className="grid gap-8">
        {lesson.check.map((q, qi) => {
          const r = result?.results.find((x) => x.id === q.id);
          const show = Boolean(r) && r!.chosen === answers[q.id];
          return (
            <fieldset key={q.id}>
              <legend className="mb-3 text-pretty font-semibold">
                {qi + 1}. {q.question}
              </legend>
              <div className="grid gap-2">
                {q.choices.map((c, ci) => {
                  const chosen = answers[q.id] === ci;
                  const reveal = passed || (show && chosen);
                  return (
                    <div key={ci}>
                      <label
                        className={cx(
                          "flex min-h-12 cursor-pointer items-start gap-3 rounded-lg border bg-card px-4 py-3 transition-colors duration-200",
                          chosen ? "border-ink" : "border-line hover:border-ink/40",
                          passed && "cursor-default",
                        )}
                      >
                        <input
                          type="radio"
                          name={`${lesson.id}-${q.id}`}
                          checked={chosen}
                          disabled={passed}
                          onChange={() => setAnswers((a) => ({ ...a, [q.id]: ci }))}
                          className="mt-1 size-4 accent-[var(--color-ink)]"
                        />
                        <span>{c.text}</span>
                      </label>
                      {reveal && (
                        <p className={cx("mt-1.5 pl-11 text-pretty text-[0.95rem]", c.correct ? "text-ink" : passed ? "text-ink-70" : "text-brand-ink")}>
                          <span className="font-semibold">{c.correct ? "Right. " : "Not quite. "}</span>
                          {c.why.replace(/^(Right|Yes)\.\s*/, "")}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </fieldset>
          );
        })}
        <div aria-live="polite">
          {result && !result.passed && (
            <p className="font-medium">
              {right} of {lesson.check.length} right. Read why, check the lesson or ask the tutor, then try again.
            </p>
          )}
        </div>
        {!passed && (
          <div>
            <p role="alert" className="mb-2 min-h-6 text-[0.95rem] font-medium text-brand-ink">{error}</p>
            <button type="submit" className={primaryCta}>
              {result ? "Check again" : "Check my answers"}
            </button>
          </div>
        )}
      </form>
    </section>
  );
}

/* ---------------- Tutor ---------------- */

const modeLabel: Record<TutorReply["mode"], string> = {
  question: "Question back",
  hint: "Hint",
  explain: "Explanation",
  boundary: "Let's work it out",
};

function Tutor({ lesson, campaign }: { lesson: Lesson; campaign: Campaign }) {
  const node = idx.nodes.get(lesson.node)!;
  const [log, setLog] = useState<{ who: "you" | "tutor"; text: string; mode?: TutorReply["mode"] }[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const turn = log.filter((m) => m.who === "you").length;

  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || busy) return;
    setLog((l) => [...l, { who: "you", text }]);
    setQ("");
    setBusy(true);
    const reply = await simulatedTutor.ask({ lesson, node, question: text, turn, projectTitle: campaign.project.title });
    setLog((l) => [...l, { who: "tutor", text: reply.text, mode: reply.mode }]);
    setBusy(false);
  };

  return (
    <section aria-labelledby="tutor-title" className="rounded-lg border border-line bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="tutor-title" className="font-heading text-[1.1rem] font-extrabold">Tutor</h2>
        <SimTag title="Scripted from the lesson's tutor guide. No AI model is connected.">Simulated · no AI connected</SimTag>
      </div>
      <p className="mt-2 text-pretty text-[0.92rem] text-ink-70">
        It helps you reason it out: a question back first, then hints, then an explanation. It won't hand you the check answers.
      </p>
      <ol aria-live="polite" className="mt-4 grid max-h-[22rem] gap-3 overflow-y-auto">
        {log.map((m, i) => (
          <li key={i} className={cx("text-pretty text-[0.95rem]", m.who === "you" ? "justify-self-end rounded-lg bg-sand px-3 py-2" : "")}>
            {m.who === "tutor" && <span className="mb-0.5 block text-[0.75rem] uppercase tracking-[0.06em] text-ink-70">{modeLabel[m.mode!]}</span>}
            <span className="sr-only">{m.who === "you" ? "You: " : "Tutor: "}</span>
            {m.text}
          </li>
        ))}
        {busy && <li className="text-[0.95rem] text-ink-70">Thinking…</li>}
      </ol>
      {log.length === 0 && (
        <div className="mt-1 flex flex-wrap gap-2">
          {["I'm stuck", "Give me a hint", "Explain it simply"].map((s) => (
            <button key={s} type="button" onClick={() => ask(s)} className="min-h-10 rounded-md border border-line px-3 text-[0.9rem] hover:border-ink">
              {s}
            </button>
          ))}
        </div>
      )}
      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
      >
        <label htmlFor="tutor-q" className="sr-only">Ask the tutor</label>
        <input
          id="tutor-q"
          value={q}
          maxLength={500}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Ask about this lesson…"
          className="h-11 min-w-0 flex-1 rounded-lg border border-line bg-paper px-3 outline-none focus-visible:border-ink"
        />
        <button type="submit" disabled={busy || !q.trim()} className="h-11 rounded-lg bg-ink px-4 font-medium text-white disabled:opacity-50">
          Ask
        </button>
      </form>
    </section>
  );
}

/* ---------------- Workspace ---------------- */

type Seq = { kind: "lesson"; id: string } | { kind: "milestone"; id: string; title: string };

function sequence(campaign: Campaign): Seq[] {
  return campaign.steps.flatMap((s) => [
    ...s.nodes.flatMap((n) => (idx.nodes.get(n)?.lessons ?? []).map((id) => ({ kind: "lesson" as const, id }))),
    { kind: "milestone" as const, id: s.milestone.id, title: s.milestone.title },
  ]).concat(campaign.electives.flatMap((n) => (idx.nodes.get(n)?.lessons ?? []).map((id) => ({ kind: "lesson" as const, id }))));
}

export default function LessonView({ campaign, state, lessonId }: { campaign: Campaign; state: LearnerState; lessonId: string }) {
  const lesson = idx.lessons.get(lessonId);
  useEffect(() => {
    if (lesson) store.openLesson(lesson.id);
  }, [lesson]);
  const seq = useMemo(() => sequence(campaign), [campaign]);

  if (!lesson) {
    return (
      <div>
        <h1 className="font-heading text-h1 font-extrabold">Lesson not found</h1>
        <a href={href.map()} className={cx(link, "mt-4 inline-block")}>Back to the skill map</a>
      </div>
    );
  }
  const node = idx.nodes.get(lesson.node)!;
  const track = idx.tracks.get(node.track);
  const status = nodeStatus(node.id, state, campaign);
  const complete = lessonComplete(lesson, state.lessons[lesson.id]);
  const pos = seq.findIndex((s) => s.kind === "lesson" && s.id === lesson.id);
  const prev = pos > 0 ? seq[pos - 1] : undefined;
  const next = pos >= 0 ? seq[pos + 1] : undefined;
  const testOut = campaign.assumed.includes(node.id) && !complete;
  const step = campaign.steps.find((s) => s.nodes.includes(node.id));
  const sub = node.assignment ? state.submissions[node.assignment.id] : undefined;

  const seqLink = (s: Seq) =>
    s.kind === "lesson" ? { href: href.lesson(s.id), label: idx.lessons.get(s.id)!.title } : { href: href.project(s.id), label: `Milestone: ${s.title}` };

  return (
    <article>
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink-70">
        <a href={href.map(node.id)} className={link}>Skill map</a>
        <span aria-hidden="true"> / </span>
        <span>{track?.title}</span>
      </nav>
      <header className="mb-8 max-w-[48rem]">
        <p className="mb-2 text-sm text-ink-70">
          {step ? `${stageLabel[step.stage]} · ` : "Elective · "}
          {lesson.minutes} min{status === "locked" && " · Prerequisites not finished yet"}
        </p>
        <h1 className="font-heading text-h1 font-extrabold text-balance">{lesson.title}</h1>
        <div className="mt-5 border-l-2 border-ink pl-4">
          <p className="text-sm font-semibold">Why it matters in your project</p>
          <p className="mt-1 text-pretty">{whyItMatters(node.id, campaign)}</p>
        </div>
        {testOut && (
          <p className="mt-5 rounded-lg border border-line bg-card p-4 text-[0.95rem]">
            You likely know this already. Write the exercise and pass the check to test out.{" "}
            <button type="button" className={link} onClick={() => document.getElementById("check")?.scrollIntoView({ behavior: "smooth" })}>
              Go to the check
            </button>
          </p>
        )}
      </header>

      <div className="grid gap-10 lg:grid-cols-12 lg:gap-14">
        <div className="max-w-[46rem] lg:col-span-8 lg:row-start-1">
          <Blocks lesson={lesson} state={state} />
        </div>

        <div className="lg:col-span-4 lg:col-start-9 lg:row-span-2 lg:row-start-1">
          <div className="lg:sticky lg:top-24">
            <Tutor key={lesson.id} lesson={lesson} campaign={campaign} />
          </div>
        </div>

        <div className="max-w-[46rem] lg:col-span-8 lg:row-start-2">
          <KnowledgeCheck key={lesson.id} lesson={lesson} state={state} />

          {!complete && state.lessons[lesson.id]?.check.passedAt && (
            <p aria-live="polite" className="mt-8 rounded-lg border border-line bg-card p-4 font-medium">
              Check passed. Write the exercise above to finish the lesson.
            </p>
          )}

          {complete && (
            <section aria-live="polite" className="mt-12 rounded-lg bg-char p-6 text-white sm:p-8">
              <p className="text-sm text-white/70">Lesson done</p>
              <p className="mt-1 font-heading text-h3 font-extrabold">{next ? `Next: ${seqLink(next).label}` : "That's the last lesson in your campaign."}</p>
              {next && (
                <a href={seqLink(next).href} className={cx(primaryCta, "mt-5")}>
                  Continue
                </a>
              )}
            </section>
          )}

          {node.assignment && (
            <section aria-labelledby="assign" className="mt-14">
              <SectionTitle id="assign" aside={<span className="text-sm text-ink-70">Optional · counts toward mastery</span>}>
                Challenge: {node.assignment.title}
              </SectionTitle>
              <p className="mb-2 text-pretty">{node.assignment.brief}</p>
              <EvidenceForm
                key={node.assignment.id}
                target={node.assignment.id}
                targetKind="assignment"
                kinds={node.assignment.evidence}
                requirements={[]}
                sub={sub}
              />
            </section>
          )}

          <nav aria-label="Lessons" className="mt-14 flex flex-wrap justify-between gap-4 border-t border-line pt-5 text-[0.95rem]">
            {prev ? <a href={seqLink(prev).href} className={cx(link, "min-h-11")}>← {seqLink(prev).label}</a> : <span />}
            {next && <a href={seqLink(next).href} className={cx(link, "min-h-11 text-right")}>{seqLink(next).label} →</a>}
          </nav>
        </div>
      </div>
    </article>
  );
}

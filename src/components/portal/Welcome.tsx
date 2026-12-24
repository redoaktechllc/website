// /portal/welcome: the intake (plan §7 "Intake"). One question per screen, saved on every Next,
// resumed where the client left off, reviewed before it is final.
// TODO(copy): all wording.
import { useEffect, useRef, useState } from "react";
import Question from "@/components/portal/Question";
import { usePortal, logout, type Loaded } from "@/components/portal/usePortal";
import { FocusHeading, InlineError, LoadFailure, Main, Skeleton, TopBar, cx, primaryCta, textLink } from "@/components/portal/ui";
import type { PortalError } from "@/lib/portal/errors";
import { answered, cleanAnswers, loadDraft, QUESTIONS, resumeAt, saveDraft, submitIntake, updateIntake, type Answers } from "@/lib/portal/intake";
import { portalClient } from "@/lib/portal/supabase";

type Ready = Extract<Loaded, { kind: "ok" }>;

export default function Welcome() {
  const { data, retry } = usePortal();
  const open = data.kind === "ok" && (data.state.surveyOpen || data.state.surveySent);
  useEffect(() => {
    if (data.kind === "ok" && !open) window.location.replace("/portal");
  }, [data, open]);
  return (
    <>
      <TopBar active="journey" signedIn={data.kind !== "loading"} isOwner={data.kind === "ok" && data.account.isOwner} onLogout={logout} />
      <Main narrow>
        {data.kind === "error" ? <LoadFailure error={data.error} onRetry={retry} /> : open ? <Intake data={data as Ready} /> : <Skeleton />}
      </Main>
    </>
  );
}

function Intake({ data }: { data: Ready }) {
  const userId = data.account.userId;
  const sent = data.state.surveySent; // changing answers already sent: nothing is saved until the end
  const [answers, setAnswers] = useState<Answers | null>(null);
  const [step, setStep] = useState(-1); // -1 introduction, then questions, then the review
  const [editing, setEditing] = useState(false);
  const [missing, setMissing] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PortalError | null>(null);
  const [finished, setFinished] = useState(false);
  const saving = useRef(Promise.resolve());

  async function read() {
    setError(null);
    const r = await loadDraft(portalClient()!, userId);
    if ("error" in r) setError(r.error);
    else {
      setAnswers(r.answers);
      if (sent) setStep(QUESTIONS.length);
    }
  }
  useEffect(() => {
    void read();
  }, []);

  if (error && !answers) return <LoadFailure error={error} onRetry={read} />;
  if (!answers) return <Skeleton />;

  /** Saves run one after another, so an older draft never lands on top of a newer one. */
  function save(next: Answers) {
    if (sent) return;
    saving.current = saving.current.then(async () => {
      if (await saveDraft(portalClient()!, userId, cleanAnswers(next))) {
        setStatus("Couldn't save, retrying");
        await new Promise((r) => setTimeout(r, 1500));
        if (await saveDraft(portalClient()!, userId, cleanAnswers(next))) return setStatus("Couldn't save. Your answers stay on this page, and we'll try again on the next step.");
      }
      setStatus("Saved");
    });
  }

  if (finished) {
    const member = data.state.intakeRequired && data.state.order.length > 0;
    return (
      <>
        <FocusHeading>{sent ? "Your answers are updated" : "Thanks, that helps"}</FocusHeading>
        <p className="mt-3 text-pretty text-ink-70">
          Giancarlo will read your answers before you talk, so your time goes to what you want to learn.{member && " Your lessons are open now."}
        </p>
        <a href="/portal" className={cx(primaryCta, "mt-8 w-full sm:w-auto")}>Back to your account</a>
      </>
    );
  }

  if (step === -1) {
    const at = resumeAt(answers);
    return (
      <>
        <FocusHeading>{at ? "Welcome back" : "Tell us where you're starting"}</FocusHeading>
        <p className="mt-3 text-pretty text-ink-70">
          {QUESTIONS.length} short questions, about 3 minutes. Giancarlo uses your answers to plan your sessions and decide which lessons to make next.
        </p>
        <p className="mt-3 text-[0.92rem] text-pretty text-ink-70">
          Only Giancarlo reads them. AI on Red Oak's own computers summarizes them for your sessions. See our <a href="/legal/privacy" className={textLink}>Privacy Policy</a>.
        </p>
        <button type="button" onClick={() => setStep(at)} className={cx(primaryCta, "mt-8 w-full sm:w-auto")}>{at ? "Continue" : "Start"}</button>
      </>
    );
  }

  if (step >= QUESTIONS.length) {
    const gap = QUESTIONS.findIndex((q) => q.required && !answered(answers, q.key));
    return (
      <>
        <FocusHeading className="text-h2">{sent ? "Your answers" : "Check your answers"}</FocusHeading>
        <p className="mt-2 text-ink-70">{sent ? "Change anything that's different now, then save." : "You can change them later from your account."}</p>
        <dl className="mt-6 divide-y divide-line border-y border-line">
          {QUESTIONS.map((q, i) => (
            <div key={q.key} className="py-4">
              <dt className="text-[0.92rem] text-ink-70">{q.question}</dt>
              <dd className="mt-1 flex items-start justify-between gap-4">
                <span className="min-w-0 break-words whitespace-pre-line text-ink">
                  {answered(answers, q.key) ? [answers[q.key]].flat().join(", ") : q.required ? "Needs an answer" : "Skipped"}
                </span>
                <button type="button" aria-label={`Edit: ${q.question}`} onClick={() => { setEditing(true); setStep(i); }} className={cx(textLink, "-my-2.5 min-h-11 shrink-0 cursor-pointer")}>Edit</button>
              </dd>
            </div>
          ))}
        </dl>
        <button type="button" disabled={busy || gap !== -1} className={cx(primaryCta, "mt-8 w-full")}
          onClick={async () => {
            setBusy(true);
            await saving.current; // a late autosave must not race the final answers
            const failed = await (sent ? updateIntake : submitIntake)(portalClient()!, cleanAnswers(answers));
            setBusy(false);
            setError(failed);
            if (!failed) setFinished(true);
          }}>
          {busy ? "Sending…" : error ? "Try again" : sent ? "Save my answers" : "Send my answers"}
        </button>
        {error && <InlineError error={error} />}
      </>
    );
  }

  const q = QUESTIONS[step];
  const move = (to: number) => { setMissing(false); setStep(to); };
  function next(skip = false) {
    if (!skip && q.required && !answered(answers!, q.key)) return setMissing(true);
    const kept = { ...answers! };
    if (skip) delete kept[q.key];
    setAnswers(kept);
    save(kept);
    move(editing ? QUESTIONS.length : step + 1);
    setEditing(false);
  }
  return (
    <form key={q.key} noValidate onSubmit={(e) => { e.preventDefault(); next(); }}>
      <p className="text-[0.92rem] text-ink-70 tabular-nums">{step + 1} of {QUESTIONS.length}</p>
      <div aria-hidden="true" className="mt-2 h-1 rounded-full bg-sand">
        <div className="h-1 rounded-full bg-ink motion-safe:transition-[width]" style={{ width: `${((step + 1) / QUESTIONS.length) * 100}%` }} />
      </div>
      <FocusHeading className="mt-8 text-h2"><span id="intake-question">{q.question}</span></FocusHeading>
      <p id="intake-hint" className="mt-2 text-[0.95rem] text-ink-70">{[q.required ? "Required." : "Optional.", q.kind === "multi" && "Choose any that fit.", q.hint].filter(Boolean).join(" ")}</p>
      <div className="mt-6">
        <Question q={q} value={answers[q.key]} labelledBy="intake-question" describedBy={missing ? "intake-missing" : "intake-hint"}
          onChange={(v) => { setMissing(false); setAnswers({ ...answers, [q.key]: v }); }} />
      </div>
      {missing && <p id="intake-missing" role="alert" className="mt-3 border-l-2 border-brand pl-3 text-ink">{q.kind === "text" ? "Write a short answer to continue." : "Choose one to continue."}</p>}
      <div className="mt-8 grid gap-2">
        <button type="submit" className={cx(primaryCta, "w-full")}>{editing ? "Done" : "Next"}</button>
        <div className="flex justify-between">
          <button type="button" onClick={() => move(editing ? QUESTIONS.length : step - 1)} className={cx(textLink, "min-h-11 cursor-pointer")}>Back</button>
          {!q.required && <button type="button" onClick={() => next(true)} className={cx(textLink, "min-h-11 cursor-pointer")}>Skip</button>}
        </div>
      </div>
      <p aria-live="polite" className="mt-2 min-h-6 text-[0.9rem] text-ink-70">{status}</p>
    </form>
  );
}

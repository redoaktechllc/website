// Evidence submission and review status for assignments and milestones. The form and the format
// checks work; GitHub, AI assessment and instructor review are simulated and labelled as such.
import { useState } from "react";
import { simulatedInstructorReview, simulatedVerifier } from "@/lib/learn/integrations";
import { store } from "@/lib/learn/store";
import { evidenceLabel, type Evidence, type EvidenceKind, type Review, type Submission } from "@/lib/learn/types";
import { SimTag, cx, fmtDate, link } from "./ui";
import { buttonVariants } from "@/components/ui/button";

const submitBtn = buttonVariants({ variant: "dark", size: "xl" });

const placeholders: Record<EvidenceKind, string> = {
  github: "https://github.com/you/project",
  text: "What you did, what you found, what you'd change…",
  screenshot: "https://… (a link to the image)",
  demo: "https://your-project.example.com",
  tests: "1 | What time do you open? | 6am weekdays | pass\n2 | …",
};

const sourceLabel: Record<Review["source"], string> = {
  automated: "Automated checks",
  ai: "AI assessment",
  instructor: "Instructor feedback",
};

const statusText: Record<Submission["status"], string> = {
  submitted: "Submitted",
  "in-review": "Waiting for instructor review",
  verified: "Verified",
  "changes-requested": "Changes requested",
};

export function ReviewList({ sub }: { sub: Submission }) {
  return (
    <div className="mt-4">
      <p className="flex flex-wrap items-center gap-2 font-medium">
        {statusText[sub.status]}
        <span className="text-sm font-normal text-ink-70">· submitted {fmtDate(sub.submittedAt)}</span>
      </p>
      {sub.reviews.length > 0 && (
        <ul className="mt-3 border-t border-line">
          {sub.reviews.map((r, i) => (
            <li key={i} className="grid gap-1 border-b border-line py-3 sm:grid-cols-[11rem_1fr]">
              <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                {sourceLabel[r.source]}
                {r.simulated && <SimTag />}
              </span>
              <span className={cx("text-pretty text-[0.95rem]", r.verdict === "changes" && "text-brand-ink")}>
                {r.verdict === "pass" ? "Passed. " : r.verdict === "changes" ? "Needs a change. " : ""}
                {r.note}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Stand-in for the instructor's approval until /portal/admin exists. Clearly a prototype control. */
function PrototypeReview({ target }: { target: string }) {
  return (
    <div className="mt-4 rounded-lg border border-dashed border-ink/35 p-4">
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <SimTag>Prototype control</SimTag> In the portal, Giancarlo reviews this from the admin screen. Here you can play that part.
      </p>
      <div className="mt-2 flex flex-wrap gap-x-6">
        <button type="button" className={cx(link, "min-h-11")} onClick={() => store.addInstructorReview(target, simulatedInstructorReview(true))}>
          Approve as instructor
        </button>
        <button type="button" className={cx(link, "min-h-11")} onClick={() => store.addInstructorReview(target, simulatedInstructorReview(false))}>
          Request changes
        </button>
      </div>
    </div>
  );
}

export function EvidenceForm({
  target,
  targetKind,
  kinds,
  requirements,
  sub,
  disabled,
}: {
  target: string;
  targetKind: Submission["targetKind"];
  kinds: EvidenceKind[];
  requirements: string[];
  sub?: Submission;
  disabled?: string;
}) {
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries((sub?.evidence ?? []).map((e) => [e.kind, e.value])),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const editing = !sub || sub.status === "changes-requested";

  const submit = async (e: { preventDefault(): void }) => {
    e.preventDefault();
    const evidence: Evidence[] = kinds.map((k) => ({ kind: k, value: (values[k] ?? "").trim() })).filter((x) => x.value);
    if (evidence.length === 0) {
      setError("Add at least one piece of evidence.");
      return;
    }
    setError("");
    setBusy(true);
    store.submitWork(target, targetKind, evidence);
    const s = store.get().submissions[target];
    const result = await simulatedVerifier.review(s, requirements);
    store.applyVerification(target, result);
    setBusy(false);
  };

  return (
    <div>
      {requirements.length > 0 && (
        <>
          <p className="text-sm font-semibold">Your evidence should show</p>
          <ul className="mt-2 grid gap-1.5 pl-5 [list-style:disc]">
            {requirements.map((r) => <li key={r} className="text-pretty">{r}</li>)}
          </ul>
        </>
      )}
      {disabled && !sub ? (
        <p className="mt-4 text-[0.95rem] text-ink-70">{disabled}</p>
      ) : editing ? (
        <form onSubmit={submit} className="mt-5 grid gap-4" noValidate>
          {kinds.map((k) => {
            const id = `${target}-${k}`;
            const long = k === "text" || k === "tests";
            return (
              <div key={k}>
                <label htmlFor={id} className="mb-1 flex flex-wrap items-center gap-2 font-medium">
                  {evidenceLabel[k]}
                  {k === "github" && <SimTag title="The link format is checked; the repository isn't opened">GitHub not connected</SimTag>}
                  {k === "tests" && <span className="text-sm font-normal text-ink-70">one result per line, with pass or fail</span>}
                </label>
                {long ? (
                  <textarea
                    id={id}
                    rows={k === "tests" ? 5 : 4}
                    maxLength={2000}
                    value={values[k] ?? ""}
                    placeholder={placeholders[k]}
                    onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))}
                    className={cx("w-full rounded-lg border border-line bg-card px-4 py-3 outline-none focus-visible:border-ink", k === "tests" && "font-mono text-[0.85rem]")}
                  />
                ) : (
                  <input
                    id={id}
                    type="url"
                    inputMode="url"
                    value={values[k] ?? ""}
                    placeholder={placeholders[k]}
                    onChange={(e) => setValues((v) => ({ ...v, [k]: e.target.value }))}
                    className="h-12 w-full rounded-lg border border-line bg-card px-4 outline-none focus-visible:border-ink"
                  />
                )}
              </div>
            );
          })}
          <p role="alert" className="min-h-6 text-[0.95rem] font-medium text-brand-ink">{error}</p>
          <div>
            <button type="submit" className={submitBtn} disabled={busy}>
              {busy ? "Running checks…" : sub ? "Resubmit for review" : "Submit for review"}
            </button>
          </div>
        </form>
      ) : null}
      {sub && <ReviewList sub={sub} />}
      {sub?.status === "in-review" && <PrototypeReview target={target} />}
    </div>
  );
}

// Personalized onboarding: one question per screen, autosaved, resumable, with a review step.
// Follows the intake rules in client-portal-and-growth.md §7 (at most eight questions, "3 of 8",
// Next at the bottom, Back as a text link, Enter advances outside textareas, 500-character cap).
// TODO(copy): question wording is drafted by Claude; the approved intake questions replace it (§16).
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { buildCampaign, idx, recommendNext } from "@/lib/learn/engine";
import { keywordPlanner, type PlanResult } from "@/lib/learn/integrations";
import { store, useLearner } from "@/lib/learn/store";
import { stageLabel, type Experience, type LearnerProfile, type Pace } from "@/lib/learn/types";
import { href } from "./LearningEngine";
import { Meter, SimTag, cx, link, primaryCta } from "./ui";

const MAX = 500;

type Draft = Partial<LearnerProfile>;
type Q =
  | { key: keyof LearnerProfile; kind: "radio"; title: string; help?: string; required: boolean; options: { value: string; label: string; detail?: string }[] }
  | { key: keyof LearnerProfile; kind: "check"; title: string; help?: string; required: boolean; options: { value: string; label: string; detail?: string }[] }
  | { key: keyof LearnerProfile; kind: "text"; title: string; help?: string; required: boolean; placeholder: string }
  | { key: "projectId"; kind: "project"; title: string; help?: string; required: boolean };

const questions: Q[] = [
  {
    key: "experience",
    kind: "radio",
    required: true,
    title: "How much have you used AI so far?",
    options: [
      { value: "new", label: "Barely or never", detail: "We start from the very beginning." },
      { value: "some", label: "A few times", detail: "You've tried a chatbot but it isn't part of your week." },
      { value: "regular", label: "Most weeks", detail: "You can test out of the basics." },
      { value: "developer", label: "I write code", detail: "You can test out of the basics and the web fundamentals." },
    ],
  },
  {
    key: "role",
    kind: "radio",
    required: true,
    title: "Which describes you best?",
    options: [
      { value: "Business owner", label: "Business owner" },
      { value: "Professional", label: "Professional or employee" },
      { value: "Educator", label: "Educator" },
      { value: "Student", label: "Student" },
      { value: "Developer", label: "Developer" },
      { value: "Other", label: "Something else" },
    ],
  },
  {
    key: "goal",
    kind: "text",
    required: true,
    title: "What do you want AI to help you do?",
    help: "A sentence or two is plenty. This shapes the examples you'll see.",
    placeholder: "Spend less time on customer emails and finally get our FAQ online…",
  },
  {
    key: "projectId",
    kind: "project",
    required: true,
    title: "What would you like to build?",
    help: "Your campaign is built around one project. You can switch later and keep your progress.",
  },
  {
    key: "interests",
    kind: "check",
    required: false,
    title: "Anything else you want to learn along the way?",
    help: "Pick any tracks. Lessons from them are added as electives.",
    options: idx.curriculum.tracks.map((t) => ({ value: t.id, label: t.title, detail: t.summary })),
  },
  {
    key: "pace",
    kind: "radio",
    required: true,
    title: "How much time can you give it each week?",
    options: [
      { value: "light", label: "About an hour or two" },
      { value: "steady", label: "Three to five hours" },
      { value: "intensive", label: "Six hours or more" },
    ],
  },
  {
    key: "help",
    kind: "check",
    required: false,
    title: "Where would you like extra help?",
    options: [
      { value: "concepts", label: "Understanding the ideas" },
      { value: "setup", label: "Setting up tools and accounts" },
      { value: "code", label: "Reading and writing code" },
      { value: "debugging", label: "When something doesn't work" },
      { value: "confidence", label: "Confidence that I'm doing it right" },
    ],
  },
];

function answered(q: Q, d: Draft): boolean {
  const v = d[q.key];
  if (q.kind === "project") return Boolean(d.projectId) && (d.projectId !== "custom" || (d.projectNote ?? "").trim().length > 0);
  if (Array.isArray(v)) return v.length > 0;
  return typeof v === "string" && v.trim().length > 0;
}

function display(q: Q, d: Draft): string {
  if (q.kind === "project") {
    if (d.projectId === "custom") return `Something else: ${d.projectNote ?? ""}`;
    return idx.projects.get(d.projectId ?? "")?.title ?? "";
  }
  const v = d[q.key];
  if (q.kind === "text") return String(v ?? "");
  const opts = q.options;
  const vals = Array.isArray(v) ? v : v ? [String(v)] : [];
  return vals.map((x) => opts.find((o) => o.value === x)?.label ?? x).join(", ") || "Skipped";
}

function Choice({
  type,
  name,
  checked,
  onChange,
  label,
  detail,
}: {
  type: "radio" | "checkbox";
  name: string;
  checked: boolean;
  onChange: () => void;
  label: string;
  detail?: string;
}) {
  return (
    <label
      className={cx(
        "flex min-h-14 cursor-pointer items-start gap-3 rounded-lg border bg-card px-4 py-3 transition-colors duration-200",
        checked ? "border-ink" : "border-line hover:border-ink/40",
      )}
    >
      <input type={type} name={name} checked={checked} onChange={onChange} className="mt-1 size-4 accent-[var(--color-ink)]" />
      <span>
        <span className="block font-medium">{label}</span>
        {detail && <span className="mt-0.5 block text-[0.92rem] text-ink-70">{detail}</span>}
      </span>
    </label>
  );
}

function QuestionBody({ q, draft, set }: { q: Q; draft: Draft; set: (patch: Draft) => void }) {
  if (q.kind === "text") {
    const value = String(draft[q.key] ?? "");
    return (
      <div>
        <textarea
          id={`q-${q.key}`}
          aria-labelledby="q-title"
          aria-describedby="q-count"
          maxLength={MAX}
          rows={4}
          value={value}
          placeholder={q.placeholder}
          onChange={(e) => set({ [q.key]: e.target.value })}
          className="w-full rounded-lg border border-line bg-card px-4 py-3 text-[1rem] outline-none focus-visible:border-ink"
        />
        <p id="q-count" className="mt-1 text-right text-sm text-ink-70">
          {value.length} / {MAX}
        </p>
      </div>
    );
  }
  if (q.kind === "project") {
    return (
      <fieldset className="grid gap-3">
        <legend className="sr-only">{q.title}</legend>
        {idx.curriculum.projects.map((p) => (
          <Choice
            key={p.id}
            type="radio"
            name="project"
            checked={draft.projectId === p.id}
            onChange={() => set({ projectId: p.id })}
            label={p.title}
            detail={`${p.summary} ${p.suits}`}
          />
        ))}
        <Choice
          type="radio"
          name="project"
          checked={draft.projectId === "custom"}
          onChange={() => set({ projectId: "custom" })}
          label="Something else"
          detail="Describe it and we'll start you on the closest project."
        />
        {draft.projectId === "custom" && (
          <div>
            <label htmlFor="q-note" className="mb-1 block font-medium">
              Describe what you want to build
            </label>
            <textarea
              id="q-note"
              rows={3}
              maxLength={MAX}
              value={draft.projectNote ?? ""}
              onChange={(e) => set({ projectNote: e.target.value })}
              placeholder="A booking page for my tutoring business that answers parents' questions…"
              className="w-full rounded-lg border border-line bg-card px-4 py-3 outline-none focus-visible:border-ink"
            />
            <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-70">
              <SimTag>Simulated planner</SimTag> Today a keyword match picks the closest template. The AI planner will draft a project from your
              description.
            </p>
          </div>
        )}
      </fieldset>
    );
  }
  const multi = q.kind === "check";
  const current = draft[q.key];
  const values = Array.isArray(current) ? (current as string[]) : [];
  return (
    <fieldset className={cx("grid gap-3", q.options.length > 6 && "sm:grid-cols-2")}>
      <legend className="sr-only">{q.title}</legend>
      {q.options.map((o) => (
        <Choice
          key={o.value}
          type={multi ? "checkbox" : "radio"}
          name={q.key}
          checked={multi ? values.includes(o.value) : current === o.value}
          onChange={() =>
            set({ [q.key]: multi ? (values.includes(o.value) ? values.filter((v) => v !== o.value) : [...values, o.value]) : o.value })
          }
          label={o.label}
          detail={o.detail}
        />
      ))}
    </fieldset>
  );
}

function Result({ plan }: { plan: PlanResult | null }) {
  const state = useLearner();
  const campaign = useMemo(() => (state.profile ? buildCampaign(state.profile) : null), [state.profile]);
  if (!campaign) return null;
  const next = recommendNext(campaign, state);
  const first = next.kind === "lesson" ? idx.lessons.get(next.lessonId) : undefined;
  return (
    <div className="max-w-[46rem]">
      <p className="mb-3 text-sm text-ink-70">Your campaign is ready</p>
      <h1 className="font-heading text-h1 font-extrabold text-balance">{campaign.project.title}</h1>
      <p className="mt-3 text-lede text-pretty text-ink-70">{campaign.project.summary}</p>
      {plan && (
        <p className="mt-4 flex flex-wrap items-center gap-2 text-[0.95rem] text-ink-70">
          <SimTag>Simulated planner</SimTag> {plan.reason}
        </p>
      )}
      <ol className="mt-8 grid gap-0 border-t border-line">
        {campaign.steps.map((s, i) => (
          <li key={s.milestone.id} className="grid grid-cols-[5.5rem_1fr] gap-3 border-b border-line py-3">
            <span className="font-heading font-extrabold tabular-nums">
              {i + 1}. {stageLabel[s.stage]}
            </span>
            <span>
              {s.milestone.title}
              <span className="block text-sm text-ink-70">
                {s.nodes.length ? `${s.nodes.length} skill${s.nodes.length === 1 ? "" : "s"} first` : "No new skills, just build"}
              </span>
            </span>
          </li>
        ))}
      </ol>
      <p className="mt-4 text-[0.95rem] text-ink-70">
        About {campaign.hours} hours of lessons and building: roughly {campaign.weeks} week{campaign.weeks === 1 ? "" : "s"} at your pace.
        {campaign.assumed.length > 0 && ` You can test out of ${campaign.assumed.length} skills you likely know by passing their checks.`}
      </p>
      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
        {first ? (
          <a href={href.lesson(first.id)} className={primaryCta}>
            Start: {first.title}
          </a>
        ) : (
          <a href={href.dashboard} className={primaryCta}>
            Open your dashboard
          </a>
        )}
        <a href={href.dashboard} className={link}>
          Go to the dashboard
        </a>
      </div>
    </div>
  );
}

export default function Onboarding() {
  const state = useLearner();
  const [draft, setDraft] = useState<Draft>(() => ({ interests: [], help: [], ...state.draft }));
  // Resume at the first unanswered required question.
  const [step, setStep] = useState<number>(() => {
    const d = state.draft;
    if (!Object.keys(d).length) return -1;
    const i = questions.findIndex((q) => q.required && !answered(q, d));
    return i === -1 ? questions.length : i;
  });
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [plan, setPlan] = useState<PlanResult | null>(null);
  const [busy, setBusy] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (step >= 0) titleRef.current?.focus({ preventScroll: false });
  }, [step]);

  if (state.profile) return <Result plan={plan} />;

  const set = (patch: Draft) => {
    setError("");
    setDraft((d) => ({ ...d, ...patch }));
  };
  const total = questions.length;
  const q = step >= 0 && step < total ? questions[step] : null;

  const next = () => {
    if (q && q.required && !answered(q, draft)) {
      setError(q.kind === "project" && draft.projectId === "custom" ? "Describe your project in a few words." : "Choose an answer to continue.");
      return;
    }
    store.saveDraft(draft);
    setSaved("Saved");
    window.setTimeout(() => setSaved(""), 1500);
    setStep((s) => s + 1);
  };
  const back = () => setStep((s) => Math.max(-1, s - 1));
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Enter" && !(e.target instanceof HTMLTextAreaElement) && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      next();
    }
  };

  const finish = async () => {
    setBusy(true);
    const base = {
      experience: (draft.experience ?? "new") as Experience,
      role: draft.role ?? "",
      goal: (draft.goal ?? "").slice(0, MAX),
      interests: draft.interests ?? [],
      projectNote: (draft.projectNote ?? "").slice(0, MAX),
      pace: (draft.pace ?? "steady") as Pace,
      help: draft.help ?? [],
    };
    let projectId = draft.projectId ?? "";
    let result: PlanResult | null = null;
    if (projectId === "custom" || !idx.projects.has(projectId)) {
      result = await keywordPlanner.plan(base, idx);
      projectId = result.projectId;
    }
    setPlan(result);
    store.completeOnboarding({ ...base, projectId, createdAt: new Date().toISOString() });
    setBusy(false);
  };

  if (step === -1) {
    return (
      <div className="max-w-[46rem]">
        <p className="mb-3 text-sm text-ink-70">About 2 minutes · {total} questions</p>
        <h1 className="font-heading text-h1 font-extrabold text-balance">Tell us what you want to build. We'll plan how you learn it.</h1>
        <p className="mt-4 text-lede text-pretty text-ink-70">
          Your answers turn into a learning campaign around one real project: learn the ideas, build it, test it, connect it and ship it. You
          earn progress by showing what you understand, not by clicking through.
        </p>
        <div className="mt-8">
          <button type="button" className={primaryCta} onClick={() => setStep(0)}>
            Start
          </button>
        </div>
      </div>
    );
  }

  if (!q) {
    return (
      <div className="max-w-[46rem]">
        <p className="mb-3 text-sm text-ink-70">Review your answers</p>
        <h1 ref={titleRef} tabIndex={-1} className="font-heading text-h1 font-extrabold text-balance outline-none">
          Does this look right?
        </h1>
        <dl className="mt-8 border-t border-line">
          {questions.map((x, i) => (
            <div key={x.key} className="grid gap-1 border-b border-line py-4 sm:grid-cols-[1fr_1.4fr_auto] sm:gap-6">
              <dt className="text-[0.95rem] text-ink-70">{x.title}</dt>
              <dd className="text-pretty">{display(x, draft)}</dd>
              <dd>
                <button type="button" className={cx(link, "min-h-11")} onClick={() => setStep(i)}>
                  Edit<span className="sr-only"> answer to: {x.title}</span>
                </button>
              </dd>
            </div>
          ))}
        </dl>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <button type="button" className={primaryCta} onClick={finish} disabled={busy}>
            {busy ? "Planning your campaign…" : "Build my campaign"}
          </button>
          <button type="button" className={cx(link, "min-h-11")} onClick={back}>
            Back
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-[46rem]" onKeyDown={onKey}>
      <div className="mb-6">
        <div className="mb-2 flex items-center justify-between text-sm text-ink-70">
          <span>
            {step + 1} of {total}
            {!q.required && " · optional"}
          </span>
          <span aria-live="polite">{saved}</span>
        </div>
        <Meter value={(step + 1) / total} label={`Question ${step + 1} of ${total}`} />
      </div>
      <h1 id="q-title" ref={titleRef} tabIndex={-1} className="font-heading text-h2 font-extrabold text-balance outline-none">
        {q.title}
      </h1>
      {q.help && <p className="mt-2 text-pretty text-ink-70">{q.help}</p>}
      <div className="mt-6">
        <QuestionBody q={q} draft={draft} set={set} />
      </div>
      <p role="alert" className="mt-3 min-h-6 text-[0.95rem] font-medium text-brand-ink">
        {error}
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
        <button type="button" className={primaryCta} onClick={next}>
          {step === total - 1 ? "Review answers" : "Next"}
        </button>
        {!q.required && (
          <button
            type="button"
            className={cx(link, "min-h-11")}
            onClick={() => {
              store.saveDraft(draft);
              setStep((s) => s + 1);
            }}
          >
            Skip
          </button>
        )}
        <button type="button" className={cx(link, "min-h-11")} onClick={back}>
          Back
        </button>
      </div>
    </div>
  );
}

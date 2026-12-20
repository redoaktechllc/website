// Interactive skill tree: a React Flow graph on wider screens and an ordered list on phones and for
// anyone who prefers it. Selecting a node opens its panel: why it matters in your project,
// objectives, prerequisites, lessons, connections and the practical assignment.
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { levels } from "@/lib/education";
import { idx, nodeStatus, recommendNext, statusLabel, whyItMatters, type Campaign } from "@/lib/learn/engine";
import { graphModel, type Scope } from "@/lib/learn/graph";
import { difficultyLabel, evidenceLabel, stageLabel, type Difficulty as D, type LearnerState } from "@/lib/learn/types";
import { href } from "./LearningEngine";
import { Difficulty, PageHead, StatusMark, StatusText, cx, link, primaryCta } from "./ui";

const SkillGraphCanvas = lazy(() => import("./SkillGraphCanvas"));

function useWide() {
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 768px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const on = () => setWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-lg border border-line bg-card p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx("min-h-10 rounded-md px-3 text-[0.92rem] font-medium transition-colors duration-200", value === o.value ? "bg-ink text-white" : "text-ink-70 hover:text-ink")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function NodePanel({ id, campaign, state, onClose }: { id: string; campaign: Campaign; state: LearnerState; onClose: () => void }) {
  const ms = idx.milestones.get(id);
  const status = nodeStatus(id, state, campaign);
  if (ms) {
    const m = ms.milestone;
    const s = status;
    return (
      <div>
        <p className="text-sm text-ink-70">{stageLabel[m.stage]} milestone · {campaign.project.title}</p>
        <h2 className="mt-1 font-heading text-h3 font-extrabold">{m.title}</h2>
        <div className="mt-2"><StatusText status={s} /></div>
        <p className="mt-4 text-pretty">{m.summary}</p>
        <h3 className="mt-6 text-sm font-semibold">Skills it needs</h3>
        <ul className="mt-2">
          {m.needs.length ? m.needs.map((n) => <PrereqLink key={n} id={n} campaign={campaign} state={state} />) : <li className="text-[0.95rem] text-ink-70">None beyond the earlier milestones.</li>}
        </ul>
        <a href={href.project(m.id)} className={cx(primaryCta, "mt-6")}>Open in project</a>
        <CloseLink onClose={onClose} />
      </div>
    );
  }
  const n = idx.nodes.get(id);
  if (!n) return null;
  const level = levels.find((l) => l.id === n.level);
  const track = idx.tracks.get(n.track);
  const firstLesson = n.lessons[0] ? idx.lessons.get(n.lessons[0]) : undefined;
  const testOut = campaign.assumed.includes(id);
  return (
    <div>
      <p className="text-sm text-ink-70">
        {track?.title} · {level?.label}: {level?.name}
      </p>
      <h2 className="mt-1 font-heading text-h3 font-extrabold">{n.title}</h2>
      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
        <StatusText status={status} />
        <Difficulty level={n.difficulty} label={difficultyLabel[n.difficulty as D]} />
      </div>

      <div className="mt-5 border-l-2 border-ink pl-4">
        <p className="text-sm font-semibold">{campaign.nodeIds.includes(id) ? "Why it matters in your project" : "Why it matters"}</p>
        <p className="mt-1 text-pretty">{whyItMatters(id, campaign)}</p>
      </div>
      <p className="mt-4 text-pretty text-ink-70">{n.summary}</p>

      <h3 className="mt-6 text-sm font-semibold">You'll be able to</h3>
      <ul className="mt-2 grid gap-1.5 pl-5 [list-style:disc]">
        {n.objectives.map((o) => <li key={o} className="text-pretty">{o}</li>)}
      </ul>

      {n.prerequisites.length > 0 && (
        <>
          <h3 className="mt-6 text-sm font-semibold">Before this</h3>
          <ul className="mt-2">{n.prerequisites.map((p) => <PrereqLink key={p} id={p} campaign={campaign} state={state} />)}</ul>
        </>
      )}

      {n.assignment && (
        <>
          <h3 className="mt-6 text-sm font-semibold">Practical assignment</h3>
          <p className="mt-1 font-medium">{n.assignment.title}</p>
          <p className="mt-1 text-pretty text-[0.95rem] text-ink-70">{n.assignment.brief}</p>
          <p className="mt-1 text-sm text-ink-70">Evidence: {n.assignment.evidence.map((e) => evidenceLabel[e].toLowerCase()).join(", ")}</p>
        </>
      )}

      {n.related.length > 0 && (
        <>
          <h3 className="mt-6 text-sm font-semibold">Connects to</h3>
          <p className="mt-1 text-[0.95rem]">
            {n.related.map((r, i) => (
              <span key={r}>
                {i > 0 && ", "}
                <a href={href.map(r)} className={link}>{idx.nodes.get(r)?.title}</a>
              </span>
            ))}
          </p>
        </>
      )}

      <div className="mt-7">
        {status === "outline" ? (
          <p className="rounded-lg border border-dashed border-ink/35 p-4 text-[0.95rem] text-ink-70">Coming later: this skill's lessons are being written.</p>
        ) : status === "locked" ? (
          <p className="text-[0.95rem] text-ink-70">Finish the skills above to unlock this one.</p>
        ) : firstLesson ? (
          <a href={href.lesson(firstLesson.id)} className={primaryCta}>
            {status === "done" ? "Review lesson" : testOut && status === "available" ? "Test out: take the check" : status === "in-progress" ? "Resume lesson" : "Start lesson"} · {firstLesson.minutes} min
          </a>
        ) : null}
      </div>
      <CloseLink onClose={onClose} />
    </div>
  );
}

function CloseLink({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" onClick={onClose} className={cx(link, "mt-4 block min-h-11")}>
      Close
    </button>
  );
}

function PrereqLink({ id, campaign, state }: { id: string; campaign: Campaign; state: LearnerState }) {
  const s = nodeStatus(id, state, campaign);
  return (
    <li className="py-1">
      <a href={href.map(id)} className="inline-flex min-h-9 items-center gap-2 hover:underline">
        <StatusMark status={s} size={14} />
        {idx.nodes.get(id)?.title}
      </a>
    </li>
  );
}

function SkillList({ campaign, state, scope, selected }: { campaign: Campaign; state: LearnerState; scope: Scope; selected?: string }) {
  const model = useMemo(() => graphModel(campaign, state, scope), [campaign, state, scope]);
  const byId = new Map(model.nodes.map((n) => [n.id, n]));
  const next = recommendNext(campaign, state);
  const currentNode = next.kind === "lesson" ? next.nodeId : next.kind === "milestone" ? next.milestoneId : undefined;

  const Row = ({ id }: { id: string }) => {
    const n = byId.get(id);
    if (!n) return null;
    return (
      <li aria-current={id === currentNode ? "step" : undefined}>
        <a
          href={href.map(id)}
          className={cx(
            "relative flex min-h-14 items-center gap-3 border-b border-line py-3 pl-1 pr-2 hover:bg-card",
            id === selected && "bg-card",
            n.kind === "milestone" && "font-semibold",
          )}
        >
          <StatusMark status={n.status} />
          <span className="min-w-0 flex-1">
            <span className="block leading-snug">{n.kind === "milestone" ? `Milestone: ${n.title}` : n.title}</span>
            <span className="block text-sm font-normal text-ink-70">
              {statusLabel[n.status]}
              {id === currentNode && " · You are here"}
            </span>
          </span>
        </a>
      </li>
    );
  };

  if (scope === "campaign") {
    return (
      <div className="grid gap-8">
        {campaign.steps.map((step, i) => (
          <section key={step.milestone.id} aria-labelledby={`step-${i}`}>
            <h2 id={`step-${i}`} className="mb-1 font-heading text-[1.05rem] font-extrabold">
              {i + 1}. {stageLabel[step.stage]}
            </h2>
            <ol>
              {step.nodes.map((id) => <Row key={id} id={id} />)}
              <Row id={step.milestone.id} />
            </ol>
          </section>
        ))}
        {campaign.electives.length > 0 && (
          <section aria-labelledby="electives">
            <h2 id="electives" className="mb-1 font-heading text-[1.05rem] font-extrabold">Electives</h2>
            <ol>{campaign.electives.map((id) => <Row key={id} id={id} />)}</ol>
          </section>
        )}
      </div>
    );
  }
  return (
    <div className="grid gap-8 md:grid-cols-2">
      {[...idx.curriculum.tracks].sort((a, b) => a.order - b.order).map((t) => (
        <section key={t.id} aria-labelledby={`t-${t.id}`}>
          <h2 id={`t-${t.id}`} className="mb-1 font-heading text-[1.05rem] font-extrabold">{t.title}</h2>
          <ol>{idx.curriculum.nodes.filter((n) => n.track === t.id).map((n) => <Row key={n.id} id={n.id} />)}</ol>
        </section>
      ))}
    </div>
  );
}

export default function SkillMap({ campaign, state, selected }: { campaign: Campaign; state: LearnerState; selected?: string }) {
  const wide = useWide();
  const [scope, setScope] = useState<Scope>("campaign");
  const [view, setView] = useState<"graph" | "list">(wide ? "graph" : "list");
  useEffect(() => {
    if (!wide) setView("list");
  }, [wide]);
  const model = useMemo(() => graphModel(campaign, state, scope), [campaign, state, scope]);
  const open = useCallback((id: string) => {
    window.location.hash = href.map(id);
  }, []);
  const close = () => {
    window.location.hash = href.map();
  };
  const valid = selected && (idx.nodes.has(selected) || idx.milestones.has(selected));

  // On phones the panel opens above the list; bring it into view.
  useEffect(() => {
    if (valid && !wide) document.getElementById("node-panel")?.scrollIntoView({ block: "start" });
  }, [valid, wide, selected]);

  const panel = valid ? (
    <aside id="node-panel" aria-label="Selected skill" className="rounded-lg border border-line bg-card p-5 sm:p-6">
      <NodePanel id={selected!} campaign={campaign} state={state} onClose={close} />
    </aside>
  ) : (
    <aside className="rounded-lg border border-dashed border-ink/30 p-5 text-[0.95rem] text-ink-70 sm:p-6">
      Select a skill to see why it matters for “{campaign.project.title}”, what you'll learn and what it unlocks.
    </aside>
  );

  return (
    <div>
      <PageHead title="Skill map">
        Every skill your project needs, in the order they build on each other. Solid lines are prerequisites, dashed lines are related
        technologies, dark cards are your milestones.
      </PageHead>

      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented
          label="Show"
          value={scope}
          onChange={setScope}
          options={[
            { value: "campaign", label: "My campaign" },
            { value: "all", label: "All tracks" },
          ]}
        />
        {wide && (
          <Segmented
            label="View"
            value={view}
            onChange={setView}
            options={[
              { value: "graph", label: "Graph" },
              { value: "list", label: "List" },
            ]}
          />
        )}
      </div>

      {view === "graph" && wide ? (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="h-[68vh] min-h-[480px] overflow-hidden rounded-lg border border-line bg-paper lg:col-span-8">
            <Suspense fallback={<p className="p-6 text-ink-70">Loading the graph…</p>}>
              <SkillGraphCanvas nodes={model.nodes} edges={model.edges} selected={selected} onOpen={open} />
            </Suspense>
          </div>
          <div className="lg:col-span-4">{panel}</div>
          <p className="text-sm text-ink-70 lg:col-span-12">
            Drag to move around the graph; the controls zoom and fit it to the frame. Using a keyboard or screen reader? Switch to{" "}
            <button type="button" className={link} onClick={() => setView("list")}>
              the list view
            </button>
            , which has the same skills in order.
          </p>
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-12">
          {valid && !wide && <div>{panel}</div>}
          <div className="lg:col-span-8">
            <SkillList campaign={campaign} state={state} scope={scope} selected={selected} />
          </div>
          {wide && <div className="lg:col-span-4">{panel}</div>}
        </div>
      )}
      {!wide && !valid && (
        <p className="mt-6 text-sm text-ink-70">
          The graph view opens on a tablet or computer. <a href={href.dashboard} className={link}>Back to dashboard</a>
        </p>
      )}
    </div>
  );
}

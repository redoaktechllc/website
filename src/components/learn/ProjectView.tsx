// Project campaign view: the architecture of what you're building, the skills each part needs, the
// Learn → Build → Test → Integrate → Ship milestones and their verification.
import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from "react";
import { idx, milestoneStatus, nodeDone, nodeStatus, type Campaign } from "@/lib/learn/engine";
import { store } from "@/lib/learn/store";
import { layerLabel, layerOrder, stageLabel, type LearnerState } from "@/lib/learn/types";
import { href } from "./LearningEngine";
import { EvidenceForm } from "./Verification";
import { PageHead, SectionTitle, SimTag, StatusMark, StatusText, cx, link } from "./ui";

const ArchCanvas = lazy(() => import("./ArchCanvas"));

function useWide() {
  const [wide, setWide] = useState(() => typeof window !== "undefined" && window.matchMedia("(min-width: 1024px)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setWide(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return wide;
}

const verification: { channel: string; state: "working" | "partial" | "not-connected"; note: string }[] = [
  { channel: "Submitted assignments", state: "working", note: "Saved with your progress in this browser." },
  { channel: "GitHub repositories", state: "partial", note: "Link format is checked. Reading the repository needs the GitHub integration." },
  { channel: "Screenshots and demos", state: "partial", note: "Links are checked for format, not opened." },
  { channel: "Testing results", state: "partial", note: "Pass and fail lines are counted. Running your tests needs a test runner." },
  { channel: "AI-assisted assessment", state: "not-connected", note: "Will compare evidence with each requirement." },
  { channel: "Instructor feedback", state: "not-connected", note: "Giancarlo reviews from the portal admin screen. Simulated here." },
];

const stateText = { working: "Working", partial: "Partly simulated", "not-connected": "Not connected" } as const;

export default function ProjectView({ campaign, state, focus }: { campaign: Campaign; state: LearnerState; focus?: string }) {
  const wide = useWide();
  const project = campaign.project;
  const [comp, setComp] = useState<string | undefined>();
  const [switching, setSwitching] = useState(false);
  const open = useCallback((id: string) => setComp((c) => (c === id ? undefined : id)), []);

  const progress = useMemo(
    () =>
      Object.fromEntries(
        project.architecture.components.map((c) => {
          const teachable = c.skills.filter((s) => (idx.nodes.get(s)?.lessons.length ?? 0) > 0);
          return [c.id, { done: teachable.filter((s) => nodeDone(s, state)).length, total: teachable.length }];
        }),
      ),
    [project, state],
  );

  useEffect(() => {
    if (focus) document.getElementById(`m-${focus}`)?.scrollIntoView({ block: "start" });
  }, [focus]);

  const selected = project.architecture.components.find((c) => c.id === comp);
  const compTitle = (id: string) => project.architecture.components.find((c) => c.id === id)?.title ?? id;

  return (
    <div>
      <PageHead kicker={<span>Your project</span>} title={project.title}>
        {project.summary}
      </PageHead>
      {state.profile?.projectNote && (
        <p className="-mt-4 mb-8 max-w-[65ch] text-[0.95rem] text-ink-70">
          <span className="font-medium text-ink">Your description:</span> “{state.profile.projectNote}”{" "}
          <SimTag>Matched to a template</SimTag>
        </p>
      )}

      <div className="mb-12">
        {switching ? (
          <fieldset className="grid gap-2 sm:max-w-[40rem]">
            <legend className="mb-2 font-medium">Switch project. Your finished lessons and submissions are kept.</legend>
            {idx.curriculum.projects.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={p.id === project.id}
                onClick={() => {
                  store.setProject(p.id);
                  setSwitching(false);
                }}
                className={cx("min-h-12 rounded-lg border bg-card px-4 py-3 text-left", p.id === project.id ? "border-ink" : "border-line hover:border-ink/40")}
              >
                <span className="block font-medium">{p.title}</span>
                <span className="block text-sm text-ink-70">{p.suits}</span>
              </button>
            ))}
            <button type="button" className={cx(link, "min-h-11 justify-self-start")} onClick={() => setSwitching(false)}>
              Cancel
            </button>
          </fieldset>
        ) : (
          <button type="button" className={cx(link, "min-h-11")} onClick={() => setSwitching(true)}>
            Switch project
          </button>
        )}
      </div>

      <section aria-labelledby="arch" className="mb-16">
        <SectionTitle id="arch">Architecture</SectionTitle>
        <p className="mb-5 max-w-[65ch] text-pretty text-ink-70">
          The parts of your project and how they connect. Select a part to see the skills it depends on.
        </p>
        <div className="grid gap-6 lg:grid-cols-12">
          {wide ? (
            <div className="h-[440px] overflow-hidden rounded-lg border border-line bg-paper lg:col-span-8">
              <Suspense fallback={<p className="p-6 text-ink-70">Loading the diagram…</p>}>
                <ArchCanvas components={project.architecture.components} links={project.architecture.links} progress={progress} selected={comp} onOpen={open} />
              </Suspense>
            </div>
          ) : (
            <div className="grid gap-6">
              {layerOrder
                .filter((l) => project.architecture.components.some((c) => c.layer === l))
                .map((l) => (
                  <div key={l}>
                    <h3 className="mb-1 text-sm font-semibold text-ink-70">{layerLabel[l]}</h3>
                    <ul>
                      {project.architecture.components
                        .filter((c) => c.layer === l)
                        .map((c) => (
                          <li key={c.id}>
                            <button
                              type="button"
                              aria-expanded={comp === c.id}
                              onClick={() => open(c.id)}
                              className="flex min-h-12 w-full items-center justify-between gap-3 border-b border-line py-2 text-left"
                            >
                              <span className="font-medium">{c.title}</span>
                              <span className="text-sm tabular-nums text-ink-70">
                                {progress[c.id].done}/{progress[c.id].total} skills
                              </span>
                            </button>
                            {comp === c.id && <CompDetail id={c.id} campaign={campaign} state={state} />}
                          </li>
                        ))}
                    </ul>
                  </div>
                ))}
              <div>
                <h3 className="mb-1 text-sm font-semibold text-ink-70">How the parts connect</h3>
                <ul className="text-[0.95rem]">
                  {project.architecture.links.map((l) => (
                    <li key={`${l.from}>${l.to}`} className="border-b border-line py-2">
                      {compTitle(l.from)} → {compTitle(l.to)} <span className="text-ink-70">({l.label})</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
          {wide && (
            <div className="lg:col-span-4">
              {selected ? (
                <div className="rounded-lg border border-line bg-card p-5">
                  <p className="text-sm text-ink-70">{layerLabel[selected.layer]}</p>
                  <h3 className="mt-1 font-heading text-h3 font-extrabold">{selected.title}</h3>
                  <CompDetail id={selected.id} campaign={campaign} state={state} />
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-ink/30 p-5 text-[0.95rem] text-ink-70">Select a part of the diagram.</div>
              )}
            </div>
          )}
        </div>
      </section>

      <section aria-labelledby="milestones" className="mb-16">
        <SectionTitle id="milestones">Milestones</SectionTitle>
        <ol className="grid gap-0">
          {campaign.steps.map((step, i) => {
            const m = step.milestone;
            const s = milestoneStatus(m, state, campaign);
            const sub = state.submissions[m.id];
            const expanded = s !== "locked" || focus === m.id;
            return (
              <li key={m.id} id={`m-${m.id}`} className="scroll-anchor grid gap-4 border-b border-line py-8 md:grid-cols-12 md:gap-8">
                <div className="md:col-span-4">
                  <p className="font-heading text-[0.95rem] font-extrabold tabular-nums">
                    {i + 1}. {stageLabel[step.stage]}
                  </p>
                  <h3 className="mt-1 font-heading text-h3 font-extrabold text-balance">{m.title}</h3>
                  <div className="mt-2"><StatusText status={s} /></div>
                  <p className="mt-3 text-pretty text-[0.95rem] text-ink-70">{m.summary}</p>
                  {m.needs.length > 0 && (
                    <ul className="mt-4">
                      {m.needs.map((n) => (
                        <li key={n}>
                          <a href={href.map(n)} className="inline-flex min-h-9 items-center gap-2 text-[0.95rem] hover:underline">
                            <StatusMark status={nodeStatus(n, state, campaign)} size={14} />
                            {idx.nodes.get(n)?.title}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div className="md:col-span-8">
                  {expanded ? (
                    <EvidenceForm
                      key={m.id}
                      target={m.id}
                      targetKind="milestone"
                      kinds={m.evidence}
                      requirements={m.requirements}
                      sub={sub}
                      disabled={s === "locked" ? "Finish the skills on the left, and submit the milestone before this one, to open it." : undefined}
                    />
                  ) : (
                    <div>
                      <p className="text-sm font-semibold">Your evidence should show</p>
                      <ul className="mt-2 grid gap-1.5 pl-5 text-ink-70 [list-style:disc]">
                        {m.requirements.map((r) => <li key={r}>{r}</li>)}
                      </ul>
                      <p className="mt-4 text-[0.95rem] text-ink-70">Opens when the skills on the left are done and the milestone before it is submitted.</p>
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      <section aria-labelledby="verify">
        <SectionTitle id="verify">How your work is verified</SectionTitle>
        <ul className="grid gap-0 sm:max-w-[52rem]">
          {verification.map((v) => (
            <li key={v.channel} className="grid gap-1 border-b border-line py-3 sm:grid-cols-[14rem_9rem_1fr] sm:gap-4">
              <span className="font-medium">{v.channel}</span>
              <span>{v.state === "working" ? <span className="text-sm">Working</span> : <SimTag>{stateText[v.state]}</SimTag>}</span>
              <span className="text-pretty text-[0.95rem] text-ink-70">{v.note}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function CompDetail({ id, campaign, state }: { id: string; campaign: Campaign; state: LearnerState }) {
  const c = campaign.project.architecture.components.find((x) => x.id === id)!;
  return (
    <div className="pb-3 pt-2">
      <p className="text-pretty text-[0.95rem]">{c.detail}</p>
      <p className="mt-4 text-sm font-semibold">Skills this part needs</p>
      <ul className="mt-1">
        {c.skills.map((s) => (
          <li key={s}>
            <a href={href.map(s)} className="inline-flex min-h-9 items-center gap-2 text-[0.95rem] hover:underline">
              <StatusMark status={nodeStatus(s, state, campaign)} size={14} />
              {idx.nodes.get(s)?.title}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

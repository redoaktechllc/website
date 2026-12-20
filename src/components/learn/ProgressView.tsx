// Progress and achievements: campaign by stage, skill mastery by track, the XP ledger (every point
// traced to the work that earned it) and achievements with their criteria.
import { Check } from "lucide-react";
import { campaignProgress, evaluateAchievements, idx, mastery, tier, totalXp, xpLedger, XP, type Campaign } from "@/lib/learn/engine";
import { stageLabel, type LearnerState } from "@/lib/learn/types";
import { href } from "./LearningEngine";
import { Meter, PageHead, SectionTitle, StatusText, TierText, cx, fmtDate, link } from "./ui";

export default function ProgressView({ campaign, state }: { campaign: Campaign; state: LearnerState }) {
  const p = campaignProgress(campaign, state);
  const ledger = xpLedger(state);
  const xp = totalXp(state);
  const achievements = evaluateAchievements(state, campaign);
  const ids = [...campaign.nodeIds, ...campaign.electives].filter((id) => (idx.nodes.get(id)?.lessons.length ?? 0) > 0);
  const byTrack = [...idx.curriculum.tracks]
    .sort((a, b) => a.order - b.order)
    .map((t) => ({ track: t, ids: ids.filter((id) => idx.nodes.get(id)!.track === t.id) }))
    .filter((g) => g.ids.length);

  return (
    <div>
      <PageHead title="Progress">
        Progress here comes from what you've shown: passed checks, written exercises, submitted and verified work. Opening a lesson earns
        nothing.
      </PageHead>

      <dl className="mb-14 grid grid-cols-2 gap-6 border-y border-line py-6 md:grid-cols-4">
        <div>
          <dt className="text-sm text-ink-70">Campaign</dt>
          <dd className="font-heading text-[2rem] font-extrabold tabular-nums">{Math.round(p.ratio * 100)}%</dd>
        </div>
        <div>
          <dt className="text-sm text-ink-70">Experience</dt>
          <dd className="font-heading text-[2rem] font-extrabold tabular-nums">{xp}</dd>
        </div>
        <div>
          <dt className="text-sm text-ink-70">Skills mastered</dt>
          <dd className="font-heading text-[2rem] font-extrabold tabular-nums">{ids.filter((id) => tier(mastery(id, state)) === "mastered").length}</dd>
        </div>
        <div>
          <dt className="text-sm text-ink-70">Achievements</dt>
          <dd className="font-heading text-[2rem] font-extrabold tabular-nums">
            {achievements.filter((a) => a.earned).length}/{achievements.length}
          </dd>
        </div>
      </dl>

      <div className="grid gap-14 lg:grid-cols-12">
        <div className="grid content-start gap-14 lg:col-span-7">
          <section aria-labelledby="stages">
            <SectionTitle id="stages">Campaign: {campaign.project.title}</SectionTitle>
            <ol>
              {p.perStep.map((s, i) => (
                <li key={s.stage} aria-current={s.stage === p.current ? "step" : undefined} className="grid grid-cols-[7rem_1fr_auto] items-center gap-4 border-b border-line py-3">
                  <span className={cx("font-heading font-extrabold", s.stage === p.current && "underline decoration-2 underline-offset-4")}>
                    {i + 1}. {stageLabel[s.stage]}
                  </span>
                  <Meter value={s.done / s.total} label={`${stageLabel[s.stage]} progress`} />
                  <span className="text-sm tabular-nums text-ink-70">
                    {s.done}/{s.total}
                  </span>
                </li>
              ))}
            </ol>
            <ul className="mt-4">
              {campaign.steps.map((s) => (
                <li key={s.milestone.id} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                  <a href={href.project(s.milestone.id)} className={link}>
                    {s.milestone.title}
                  </a>
                  <StatusText status={p.perStep.find((x) => x.stage === s.stage)!.milestone} />
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="mastery">
            <SectionTitle id="mastery">Skill mastery</SectionTitle>
            <p className="mb-5 text-[0.95rem] text-ink-70">
              Mastered means a first-try pass and a written exercise, plus verified work where the skill has a challenge.
            </p>
            <div className="grid gap-8">
              {byTrack.map(({ track, ids }) => (
                <div key={track.id}>
                  <h3 className="mb-1 text-sm font-semibold text-ink-70">{track.title}</h3>
                  <ul>
                    {ids.map((id) => {
                      const score = mastery(id, state);
                      return (
                        <li key={id} className="grid grid-cols-[1fr_5rem_6rem] items-center gap-3 border-b border-line py-2.5 sm:grid-cols-[1fr_8rem_6rem]">
                          <a href={href.map(id)} className="min-w-0 truncate hover:underline">
                            {idx.nodes.get(id)!.title}
                          </a>
                          <Meter value={score} label={`${idx.nodes.get(id)!.title} mastery`} />
                          <span className="text-right">
                            <TierText tier={tier(score)} />
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </div>

        <div className="grid content-start gap-14 lg:col-span-5">
          <section aria-labelledby="ach">
            <SectionTitle id="ach">Achievements</SectionTitle>
            <ul>
              {achievements.map((a) => (
                <li key={a.def.id} className="grid grid-cols-[2.25rem_1fr_auto] items-start gap-3 border-b border-line py-3">
                  <span
                    aria-hidden="true"
                    className={cx(
                      "mt-0.5 inline-flex size-8 items-center justify-center rounded-md font-heading text-[0.8rem] font-black",
                      a.earned ? "bg-ink text-white" : "border border-dashed border-ink/35 text-ink-70",
                    )}
                  >
                    {a.earned ? <Check className="size-4" strokeWidth={3} /> : null}
                  </span>
                  <span>
                    <span className="block font-medium">{a.def.title}</span>
                    <span className="block text-sm text-ink-70">{a.def.criteria}</span>
                  </span>
                  <span className="text-right text-sm tabular-nums text-ink-70">
                    {a.earned ? <>Earned {fmtDate(a.earnedAt)}</> : `${a.current}/${a.target}`}
                    <span className="sr-only">{a.earned ? "" : " progress"}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="xp">
            <SectionTitle id="xp" aside={<span className="text-sm tabular-nums text-ink-70">{xp} XP</span>}>
              Where your XP came from
            </SectionTitle>
            {ledger.length ? (
              <ul>
                {ledger.slice(0, 12).map((e, i) => (
                  <li key={i} className="flex items-baseline justify-between gap-4 border-b border-line py-2 text-[0.95rem]">
                    <span className="text-pretty">{e.label}</span>
                    <span className="shrink-0 tabular-nums text-ink-70">+{e.xp}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[0.95rem] text-ink-70">Nothing yet. Pass your first check to start.</p>
            )}
            <details className="mt-4 text-[0.95rem]">
              <summary className="min-h-11 cursor-pointer py-2 font-medium">How XP is earned</summary>
              <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-ink-70">
                <dt>Check passed on the first try</dt><dd className="tabular-nums">{XP.checkFirstTry}</dd>
                <dt>Check passed after a retry</dt><dd className="tabular-nums">{XP.checkPassed}</dd>
                <dt>Exercise written</dt><dd className="tabular-nums">{XP.exercise}</dd>
                <dt>Work submitted</dt><dd className="tabular-nums">{XP.submitted}</dd>
                <dt>Challenge verified</dt><dd className="tabular-nums">{XP.assignmentVerified}</dd>
                <dt>Milestone verified</dt><dd className="tabular-nums">{XP.milestoneVerified}</dd>
                <dt>Opening or reading a lesson</dt><dd className="tabular-nums">0</dd>
              </dl>
            </details>
          </section>
        </div>
      </div>
    </div>
  );
}

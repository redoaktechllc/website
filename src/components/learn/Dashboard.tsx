// Learning dashboard: campaign status, the one next action, project milestone, skills, coaching and
// achievements. Primary action rule from client-portal-and-growth.md §7: one red button, the rest text.
import { useEffect, useState } from "react";
import {
  campaignProgress,
  evaluateAchievements,
  idx,
  mastery,
  milestoneStatus,
  nodeStatus,
  recommendNext,
  tier,
  totalXp,
  type Campaign,
} from "@/lib/learn/engine";
import { notConnectedSchedule, type CoachingSession } from "@/lib/learn/integrations";
import { store } from "@/lib/learn/store";
import { stageLabel, type LearnerState } from "@/lib/learn/types";
import { href } from "./LearningEngine";
import { Meter, SectionTitle, SimTag, StatusMark, StatusText, cx, fmtDate, link, primaryCta } from "./ui";

function StageRail({ campaign, state }: { campaign: Campaign; state: LearnerState }) {
  const p = campaignProgress(campaign, state);
  return (
    <ol className="grid grid-cols-5 gap-1.5" aria-label="Campaign stages">
      {p.perStep.map((s) => {
        const current = s.stage === p.current;
        return (
          <li key={s.stage} aria-current={current ? "step" : undefined}>
            <div className="h-1.5 overflow-hidden rounded-full bg-line">
              <div className="h-full bg-ink transition-[width] duration-200 motion-reduce:transition-none" style={{ width: `${(s.done / s.total) * 100}%` }} />
            </div>
            <p className={cx("mt-2 text-[0.8rem] sm:text-sm", current ? "font-semibold text-ink" : "text-ink-70")}>{stageLabel[s.stage]}</p>
            <p className="text-[0.75rem] tabular-nums text-ink-70 sm:text-[0.8rem]">
              {s.done}/{s.total}
            </p>
          </li>
        );
      })}
    </ol>
  );
}

function NextAction({ campaign, state }: { campaign: Campaign; state: LearnerState }) {
  const next = recommendNext(campaign, state);
  if (next.kind === "lesson") {
    const lesson = idx.lessons.get(next.lessonId)!;
    const node = idx.nodes.get(next.nodeId)!;
    const started = Boolean(state.lessons[lesson.id]);
    return (
      <div>
        <p className="text-sm text-ink-70">{started ? "Pick up where you left off" : "Recommended next"}</p>
        <h2 className="mt-1 font-heading text-h2 font-extrabold text-balance">{lesson.title}</h2>
        <p className="mt-2 max-w-[60ch] text-pretty text-ink-70">
          {campaign.project.why[node.id] ?? node.why} · {lesson.minutes} min
          {next.testOut && " · You can test out: go straight to the check."}
        </p>
        <a href={href.lesson(lesson.id)} className={cx(primaryCta, "mt-6")}>
          {started ? "Resume" : "Start"}: {lesson.title}
        </a>
      </div>
    );
  }
  if (next.kind === "milestone" || next.kind === "waiting") {
    const m = idx.milestones.get(next.milestoneId)!.milestone;
    return (
      <div>
        <p className="text-sm text-ink-70">{next.kind === "waiting" ? "Waiting for review" : `${stageLabel[m.stage]} milestone ready`}</p>
        <h2 className="mt-1 font-heading text-h2 font-extrabold text-balance">{m.title}</h2>
        <p className="mt-2 max-w-[60ch] text-pretty text-ink-70">{m.summary}</p>
        <a href={href.project(m.id)} className={cx(primaryCta, "mt-6")}>
          {next.kind === "waiting" ? "See review status" : "Submit your work"}
        </a>
      </div>
    );
  }
  return (
    <div>
      <p className="text-sm text-ink-70">Campaign complete</p>
      <h2 className="mt-1 font-heading text-h2 font-extrabold">You shipped it.</h2>
      <p className="mt-2 max-w-[60ch] text-ink-70">Every milestone is verified. Pick a new project to start another campaign.</p>
      <a href={href.project()} className={cx(primaryCta, "mt-6")}>
        Choose your next project
      </a>
    </div>
  );
}

function Coaching() {
  const [sessions, setSessions] = useState<CoachingSession[] | null>(null);
  useEffect(() => {
    notConnectedSchedule.upcoming().then(setSessions);
  }, []);
  return (
    <section aria-labelledby="coaching">
      <SectionTitle id="coaching" aside={!notConnectedSchedule.connected && <SimTag>Not connected</SimTag>}>
        Coaching sessions
      </SectionTitle>
      {sessions && sessions.length > 0 ? (
        <ul>
          {sessions.map((s) => (
            <li key={s.startsAt}>
              {s.title} · {fmtDate(s.startsAt)}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-pretty text-[0.95rem] text-ink-70">
          Your booked sessions will show here once bookings are linked to your account. Stuck on a milestone? A 1:1 session is the fastest way
          through.{" "}
          <a href={notConnectedSchedule.bookingUrl} className={link}>
            Book a session
          </a>
        </p>
      )}
    </section>
  );
}

export default function Dashboard({ campaign, state }: { campaign: Campaign; state: LearnerState }) {
  const p = campaignProgress(campaign, state);
  const xp = totalXp(state);
  const skills = campaign.nodeIds
    .concat(campaign.electives)
    .map((id) => ({ id, score: mastery(id, state) }))
    .filter((s) => tier(s.score) === "practiced" || tier(s.score) === "mastered");
  const achievements = evaluateAchievements(state, campaign);
  const earned = achievements.filter((a) => a.earned).sort((a, b) => (b.earnedAt ?? "").localeCompare(a.earnedAt ?? ""));
  const nextAch = achievements.find((a) => !a.earned);
  const currentStep = campaign.steps.find((s) => s.stage === p.current) ?? campaign.steps[0];
  const openChallenges = campaign.nodeIds
    .map((id) => idx.nodes.get(id)!)
    .filter((n) => n.assignment && nodeStatus(n.id, state, campaign) !== "locked")
    .filter((n) => state.submissions[n.assignment!.id]?.status !== "verified");

  return (
    <div>
      <header className="mb-8">
        <p className="mb-2 text-sm text-ink-70">Your campaign</p>
        <h1 className="font-heading text-h1 font-extrabold text-balance">{campaign.project.title}</h1>
        <div className="mt-6 max-w-[44rem]">
          <StageRail campaign={campaign} state={state} />
        </div>
      </header>

      <div className="grid gap-12 lg:grid-cols-12 lg:gap-14">
        <div className="grid content-start gap-12 lg:col-span-8">
          <section className="rounded-lg border border-line bg-card p-6 sm:p-8" aria-label="Next step">
            <NextAction campaign={campaign} state={state} />
          </section>

          <section aria-labelledby="milestone">
            <SectionTitle id="milestone" aside={<a href={href.project()} className={cx(link, "text-sm")}>Project view</a>}>
              {stageLabel[currentStep.stage]}: {currentStep.milestone.title}
            </SectionTitle>
            <ul className="grid gap-0">
              {currentStep.nodes.map((id) => {
                const n = idx.nodes.get(id)!;
                const s = nodeStatus(id, state, campaign);
                return (
                  <li key={id} className="flex items-center justify-between gap-4 border-b border-line py-3 last:border-0">
                    <a href={href.map(id)} className="flex min-h-11 items-center gap-3 font-medium hover:underline">
                      <StatusMark status={s} />
                      {n.title}
                    </a>
                    <StatusText status={s} />
                  </li>
                );
              })}
              <li className="flex items-center justify-between gap-4 py-3">
                <a href={href.project(currentStep.milestone.id)} className="flex min-h-11 items-center gap-3 font-semibold hover:underline">
                  <StatusMark status={milestoneStatus(currentStep.milestone, state, campaign)} />
                  Milestone: {currentStep.milestone.title}
                </a>
                <StatusText status={milestoneStatus(currentStep.milestone, state, campaign)} />
              </li>
            </ul>
          </section>

          {openChallenges.length > 0 && (
            <section aria-labelledby="challenges">
              <SectionTitle id="challenges">Open challenges</SectionTitle>
              <ul>
                {openChallenges.map((n) => {
                  const sub = state.submissions[n.assignment!.id];
                  return (
                    <li key={n.id} className="border-b border-line py-3 last:border-0">
                      <a href={href.lesson(n.lessons[0])} className="font-medium hover:underline">
                        {n.assignment!.title}
                      </a>
                      <p className="text-[0.92rem] text-ink-70">
                        {n.title} · {sub ? (sub.status === "changes-requested" ? "Changes requested" : "Waiting for review") : "Not submitted"}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>

        <aside className="grid content-start gap-10 lg:col-span-4">
          <section aria-labelledby="progress">
            <SectionTitle id="progress" aside={<a href={href.progress} className={cx(link, "text-sm")}>Details</a>}>
              Progress
            </SectionTitle>
            <dl className="grid grid-cols-2 gap-y-4">
              <div>
                <dt className="text-sm text-ink-70">Campaign</dt>
                <dd className="font-heading text-[1.6rem] font-extrabold tabular-nums">{Math.round(p.ratio * 100)}%</dd>
              </div>
              <div>
                <dt className="text-sm text-ink-70">Experience</dt>
                <dd className="font-heading text-[1.6rem] font-extrabold tabular-nums">{xp} XP</dd>
              </div>
            </dl>
            <Meter value={p.ratio} label="Campaign progress" className="mt-3" />
            <p className="mt-3 text-sm text-ink-70">XP comes from passed checks, written exercises and verified work. Reading earns none.</p>
          </section>

          <section aria-labelledby="skills">
            <SectionTitle id="skills">Skills acquired</SectionTitle>
            {skills.length ? (
              <ul className="flex flex-wrap gap-2">
                {skills.map((s) => (
                  <li key={s.id}>
                    <a href={href.map(s.id)} className="inline-flex min-h-9 items-center rounded-md border border-line bg-card px-3 text-[0.92rem] hover:border-ink">
                      {idx.nodes.get(s.id)!.title}
                      {tier(s.score) === "mastered" && <span className="ml-2 text-ink-70">· mastered</span>}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[0.95rem] text-ink-70">A skill counts here once you've passed its check and written its exercise.</p>
            )}
          </section>

          <section aria-labelledby="achievements">
            <SectionTitle id="achievements">Achievements</SectionTitle>
            {earned.length > 0 && (
              <ul className="mb-3">
                {earned.slice(0, 3).map((a) => (
                  <li key={a.def.id} className="flex items-baseline justify-between gap-3 border-b border-line py-2 last:border-0">
                    <span className="font-medium">{a.def.title}</span>
                    <span className="text-sm text-ink-70">{fmtDate(a.earnedAt)}</span>
                  </li>
                ))}
              </ul>
            )}
            {nextAch && (
              <div>
                <p className="text-[0.95rem]">
                  <span className="text-ink-70">Next: </span>
                  {nextAch.def.title} · <span className="tabular-nums">{nextAch.current}/{nextAch.target}</span>
                </p>
                <p className="text-sm text-ink-70">{nextAch.def.criteria}</p>
              </div>
            )}
          </section>

          <Coaching />

          <p className="text-sm text-ink-70">
            Planning for {state.profile?.role.toLowerCase() || "you"} · {campaign.weeks} week{campaign.weeks === 1 ? "" : "s"} at your pace ·{" "}
            <button type="button" className={cx(link, "min-h-11")} onClick={() => { store.restartOnboarding(); window.location.hash = href.start; }}>
              Change my answers
            </button>
          </p>
        </aside>
      </div>
    </div>
  );
}

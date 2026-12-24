// /portal: status line, one primary action, banners, then the roadmap (plan §7 "Home and
// access states", "Roadmap"). Renders portalState(); it never decides access itself.
// TODO(copy): all wording.

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import ConfirmEmail from "@/components/portal/ConfirmEmail";
import FollowUp from "@/components/portal/FollowUp";
import { usePortal, logout } from "@/components/portal/usePortal";
import { FocusHeading, LoadFailure, Main, Skeleton, TopBar, cx, primaryCta, secondaryCta, textLink } from "@/components/portal/ui";
import { actionView, bannerText, purchases, fmtDate, LESSON_STATUS, LEVEL_STATUS, lessonHref, lifetimeOffer, nextStepText, planLabel, type Links } from "@/lib/portal/view";
import type { PortalState, RoadmapCourse, RoadmapLesson, RoadmapLevel } from "@/lib/portal/state";
import type { AccountDetails } from "@/lib/portal/facts";
import { lessonStatus, loadMyLessons, personalHref, type MyLesson } from "@/lib/portal/personal";
import { portalClient } from "@/lib/portal/supabase";
import { site } from "@/lib/site";

export default function PortalHome({ billingUrl = "" }: { billingUrl?: string }) {
  const { data, retry } = usePortal();
  const isOwner = data.kind === "ok" && data.account.isOwner;
  return (
    <>
      <TopBar active="journey" signedIn={data.kind !== "loading"} isOwner={isOwner} onLogout={logout} />
      <Main>
        {data.kind === "loading" && <Skeleton />}
        {data.kind === "error" && <LoadFailure error={data.error} onRetry={retry} />}
        {data.kind === "ok" && <Home state={data.state} account={data.account} links={{ billingUrl }} reload={retry} />}
      </Main>
    </>
  );
}

function Home({ state, account, links, reload }: { state: PortalState; account: AccountDetails; links: Links; reload: () => void }) {
  const action = actionView(state.primary, links, state.currentLevel ?? undefined);
  const first = account.displayName?.split(" ")[0];
  const coached = state.plan === "weekly" || state.plan === "lifetime" || state.plan === "gifted";
  const bookingIsPrimary = action.href === site.calLink || action.href === site.cta.href;
  const banner = state.banner ? bannerText(state.banner) : null;

  return (
    <>
      <FocusHeading>{first ? `Hi ${first}` : "Your AI Journey"}</FocusHeading>
      <p className="mt-3 text-pretty text-ink-70">
        <span className="font-medium text-ink">{planLabel(state.plan, lifetimeOffer(account.orders))}</span>
        <span aria-hidden="true"> · </span>
        <span className="sr-only">. </span>
        Next: {nextStepText(state.primary)}
      </p>

      <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-6">
        {action.href ? (
          <a
            href={action.href}
            className={cx(primaryCta, "w-full sm:w-auto")}
            {...(action.external ? { target: "_blank", rel: "noopener" } : {})}
          >
            <span className="truncate">{action.label}</span>
          </a>
        ) : (
          <span className={cx(primaryCta, "w-full opacity-60 sm:w-auto")} aria-disabled="true">
            {action.label}
            {/* TODO(owner): set PUBLIC_STRIPE_CUSTOMER_PORTAL_URL. */}
          </span>
        )}
        {coached && !bookingIsPrimary && (
          <a href={site.calLink} target="_blank" rel="noopener" className={cx(textLink, "inline-flex min-h-11 items-center")}>
            Book a session
          </a>
        )}
        {state.plan === "free" && !bookingIsPrimary && (
          <a href={site.cta.href} className={cx(textLink, "inline-flex min-h-11 items-center")}>
            {site.cta.short}
          </a>
        )}
        {state.plan === "single-session" && (
          <a href="/ai/coaching" className={cx(textLink, "inline-flex min-h-11 items-center text-ink-70")}>
            Weekly coaching
          </a>
        )}
      </div>
      {!action.href && <p className="mt-2 text-[0.88rem] text-ink-70">Billing isn't connected yet. Email {site.email} to update your card.</p>}

      {!account.emailConfirmed && <ConfirmEmail email={account.email} />}

      {banner && (
        <div role="status" className="mt-10 border-l-2 border-brand bg-card px-4 py-4 sm:px-5">
          <p className="font-heading font-bold text-ink">{banner.title}</p>
          <p className="mt-1 text-pretty text-ink-70">{banner.body}</p>
          {state.banner?.kind === "ended" && (
            <a href="/ai/coaching" className={cx(textLink, "mt-2 inline-flex min-h-11 items-center")}>
              See coaching options
            </a>
          )}
          {state.banner?.kind === "cancel_scheduled" && links.billingUrl && (
            <a href={links.billingUrl} target="_blank" rel="noopener" className={cx(textLink, "mt-2 inline-flex min-h-11 items-center")}>
              Resume
            </a>
          )}
        </div>
      )}

      {state.intakeRequired && (
        <p className="mt-6 text-pretty text-ink-70">Member lessons open after your intake.</p>
      )}

      <MadeForYou />

      {state.rationale && (
        <section aria-labelledby="why-title" className="mt-12 max-w-[60ch]">
          <h2 id="why-title" className="font-heading text-h3 font-extrabold text-ink">Why this order</h2>
          <p className="mt-2 text-pretty text-ink">{state.rationale}</p>
        </section>
      )}
      {state.followUp.length > 0 && <FollowUp questions={state.followUp} onDone={reload} />}

      {state.surveyOpen && state.primary.kind !== "start_intake" && (
        <section aria-labelledby="survey-title" className="mt-12 rounded-lg border border-line bg-card p-5 sm:p-8">
          <h2 id="survey-title" className="font-heading text-h3 font-extrabold text-ink">Tell us what you want to learn</h2>
          <p className="mt-2 max-w-[60ch] text-pretty text-ink-70">About 3 minutes. Giancarlo reads your answers and plans your sessions around them.</p>
          <a href="/portal/welcome" className={cx(secondaryCta, "mt-5 w-full sm:w-auto")}>Start the survey</a>
        </section>
      )}

      {state.surveySent && (
        <p className="mt-12 text-pretty text-ink-70">
          Has your goal changed? <a href="/portal/welcome" className={textLink}>Update your survey answers</a>
        </p>
      )}

      <Purchases orders={account.orders} />

      {/* Until a lesson is published the roadmap is only "Coming later", so it stays out. */}
      {state.roadmap.some((l) => l.total > 0) && <Roadmap levels={state.roadmap} signoffs={account.signoffs} />}
      {state.courses.map((course) => <Course key={course.title} course={course} />)}
    </>
  );
}

/** Lessons Giancarlo sent this student. Shown whatever their plan: sending one is the permission. */
function MadeForYou() {
  const [lessons, setLessons] = useState<MyLesson[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void loadMyLessons(portalClient()!).then((r) => ("error" in r ? setFailed(true) : setLessons(r.lessons)));
  }, []);
  if (failed) return <p role="alert" className="mt-12 text-ink">We couldn't load the lessons made for you. Reload the page to try again.</p>;
  if (!lessons.length) return null;
  return (
    <section aria-labelledby="made-title" className="mt-12">
      <h2 id="made-title" className="font-heading text-h2 font-extrabold text-ink">Made for you</h2>
      <p className="mt-2 max-w-[60ch] text-pretty text-ink-70">Lessons Giancarlo put together from what you told us.</p>
      <ul className="mt-5 divide-y divide-line border-y border-line">
        {lessons.map((l) => (
          <li key={l.id}>
            <a href={personalHref(l.id)} className="flex min-h-14 flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3 underline-offset-4 hover:underline">
              <span className="min-w-0 font-medium break-words text-ink">{l.title}</span>
              <span className={cx("text-[0.9rem]", l.worked_at ? "text-ink-70" : "font-medium text-brand-ink")}>{lessonStatus(l)}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Purchases({ orders }: { orders: AccountDetails["orders"] }) {
  const items = purchases(orders);
  if (!items.length) return null;
  return (
    <section aria-labelledby="paid-title" className="mt-16 border-t border-line pt-10">
      <h2 id="paid-title" className="font-heading text-h2 font-extrabold text-ink">What you paid for</h2>
      <ul className="mt-6 grid gap-10">
        {items.map((item) => (
          <li key={item.slug}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 className="font-heading text-h3 font-extrabold text-ink">{item.name}</h3>
              <p className="text-[0.9rem] text-ink-70 tabular-nums">Bought {fmtDate(item.boughtAt)}</p>
            </div>
            {item.includes.length > 0 && (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-pretty text-ink-70">
                {item.includes.map((line) => <li key={line}>{line}</li>)}
              </ul>
            )}
            {/* Session clients already have "Book a session" at the top. */}
            {item.booking && item.booking !== site.calLink && (
              <a href={item.booking} target="_blank" rel="noopener" className={cx(textLink, "mt-3 inline-flex min-h-11 items-center")}>
                Book your {item.bookingFor}
              </a>
            )}
          </li>
        ))}
      </ul>
      <a href="/portal/account" className={cx(textLink, "mt-6 inline-flex min-h-11 items-center")}>Orders and billing</a>
    </section>
  );
}

function Roadmap({ levels, signoffs }: { levels: RoadmapLevel[]; signoffs: AccountDetails["signoffs"] }) {
  return (
    <section aria-labelledby="roadmap-title" className="mt-16 border-t border-line pt-10">
      <h2 id="roadmap-title" className="font-heading text-h2 font-extrabold text-ink">
        Your roadmap
      </h2>
      <ol className="mt-8 space-y-12">
        {levels.map((level) => {
          const signed = signoffs.find((s) => s.level === level.id);
          return (
            <li key={level.id} aria-labelledby={`level-${level.id}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <h3 id={`level-${level.id}`} className="font-heading text-h3 font-extrabold text-ink">
                  Level {level.id} <span className="font-semibold text-ink-70">· {level.name}</span>
                </h3>
                <p className={cx("text-[0.9rem] tabular-nums", level.status === "signed_off" ? "font-medium text-brand-ink" : "text-ink-70")}>
                  {level.total > 0 && `${level.done} of ${level.total} done · `}
                  {level.status === "signed_off" && signed ? `Signed off by Giancarlo, ${fmtDate(signed.signed_at)}` : LEVEL_STATUS[level.status]}
                </p>
              </div>
              <ol className="mt-4 border-l border-line pl-0">
                {level.lessons.map((lesson) => (
                  <LessonRow key={lesson.slug} lesson={lesson} />
                ))}
              </ol>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Course({ course }: { course: RoadmapCourse }) {
  return (
    <section aria-label={course.title} className="mt-12 border-t border-line pt-10">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="min-w-0 font-heading text-h3 font-extrabold text-ink">{course.title}</h2>
        <p className="text-[0.9rem] text-ink-70 tabular-nums">{course.done} of {course.total} done</p>
      </div>
      <ol className="mt-4 border-l border-line pl-0">
        {course.lessons.map((lesson) => <LessonRow key={lesson.slug} lesson={lesson} />)}
      </ol>
    </section>
  );
}

function Node({ status }: { status: RoadmapLesson["status"] }) {
  const base = "relative -ml-[11px] grid size-[22px] shrink-0 place-items-center rounded-full border-2 bg-background";
  if (status === "done")
    return (
      <span aria-hidden="true" className={cx(base, "border-ink bg-ink text-white")}>
        <Check className="size-3.5" strokeWidth={3} />
      </span>
    );
  if (status === "in_progress")
    return (
      <span aria-hidden="true" className={cx(base, "border-ink overflow-hidden")}>
        <span className="absolute inset-y-0 left-0 w-1/2 bg-ink" />
      </span>
    );
  if (status === "available") return <span aria-hidden="true" className={cx(base, "border-ink")} />;
  if (status === "locked") return <span aria-hidden="true" className={cx(base, "border-ink-70/60")} />;
  return <span aria-hidden="true" className={cx(base, "border-dashed border-ink-70/50")} />;
}

function LessonRow({ lesson }: { lesson: RoadmapLesson }) {
  const open = lesson.status === "available" || lesson.status === "in_progress" || lesson.status === "done";
  const muted = lesson.status === "coming_later" || lesson.status === "locked";
  const label = LESSON_STATUS[lesson.status] + (lesson.status === "in_progress" ? `, ${lesson.done} of ${lesson.total}` : "");
  return (
    <li aria-current={lesson.current ? "step" : undefined} className="flex items-start gap-4 py-2.5">
      <span className="pt-[3px]">
        <Node status={lesson.status} />
      </span>
      <div className="min-w-0 flex-1">
        {open ? (
          <a href={lessonHref(lesson.level, lesson.slug)} className={cx("font-medium text-ink underline-offset-4 hover:underline", lesson.current && "font-semibold")}>
            {lesson.title}
          </a>
        ) : (
          <span className={cx(muted ? "text-ink-70" : "text-ink")}>{lesson.title}</span>
        )}
        <span className="mt-0.5 block text-[0.85rem] text-ink-70 tabular-nums">
          {lesson.current && <span className="mr-2 font-semibold text-brand-ink">You are here</span>}
          {label}
        </span>
      </div>
    </li>
  );
}

// Learning Engine root island: a hash router over the six learner views, the portal-style top bar
// and the prototype strip. Each view is its own component so it can later mount as its own island
// under /portal/learn/* (docs/designs/learning-engine.md → "Moving into the portal").
import { useEffect, useMemo, useState } from "react";
import { achievementDefs, buildCampaign } from "@/lib/learn/engine";
import { store, useLearner } from "@/lib/learn/store";
import Dashboard from "./Dashboard";
import Onboarding from "./Onboarding";
import SkillMap from "./SkillMap";
import LessonView from "./LessonView";
import ProjectView from "./ProjectView";
import ProgressView from "./ProgressView";
import { cx } from "./ui";

export type Route =
  | { view: "dashboard" }
  | { view: "start" }
  | { view: "map"; node?: string }
  | { view: "lesson"; id: string }
  | { view: "project"; milestone?: string }
  | { view: "progress" };

export function parseHash(hash: string): Route {
  const [, view, arg] = hash.replace(/^#/, "").split("/");
  const id = arg ? decodeURIComponent(arg) : undefined;
  switch (view) {
    case "start":
      return { view: "start" };
    case "map":
      return { view: "map", node: id };
    case "lesson":
      return id ? { view: "lesson", id } : { view: "map" };
    case "project":
      return { view: "project", milestone: id };
    case "progress":
      return { view: "progress" };
    default:
      return { view: "dashboard" };
  }
}

export const href = {
  dashboard: "#/",
  start: "#/start",
  map: (node?: string) => (node ? `#/map/${encodeURIComponent(node)}` : "#/map"),
  lesson: (id: string) => `#/lesson/${encodeURIComponent(id)}`,
  project: (milestone?: string) => (milestone ? `#/project/${encodeURIComponent(milestone)}` : "#/project"),
  progress: "#/progress",
};

function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => (typeof window === "undefined" ? { view: "dashboard" } : parseHash(window.location.hash)));
  useEffect(() => {
    const on = () => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}

const nav: { label: string; short: string; href: string; match: Route["view"][] }[] = [
  { label: "Dashboard", short: "Home", href: href.dashboard, match: ["dashboard"] },
  { label: "Skill map", short: "Map", href: href.map(), match: ["map", "lesson"] },
  { label: "Project", short: "Project", href: href.project(), match: ["project"] },
  { label: "Progress", short: "Progress", href: href.progress, match: ["progress"] },
];

function TopBar({ route, onboarded }: { route: Route; onboarded: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-line-dark bg-char text-white">
      <div className="mx-auto flex min-h-[60px] w-full max-w-[80rem] items-center justify-between gap-3 px-4 sm:px-8">
        <a href={href.dashboard} className="inline-flex items-center gap-2.5 font-heading text-[1.05rem] font-extrabold tracking-[-0.02em]">
          <img src="/assets/logo-mark.png" alt="" width="430" height="244" className="h-[22px] w-auto" />
          <span className="hidden sm:inline">Red Oak</span>
          <span className="hidden font-sans text-[0.95rem] font-medium text-white/70 sm:inline">Learning Engine</span>
          <span className="sr-only sm:hidden">Red Oak Learning Engine</span>
        </a>
        {onboarded && (
          <nav aria-label="Learning Engine">
            <ul className="flex items-center gap-4 sm:gap-7">
              {nav.map((n) => {
                const active = n.match.includes(route.view);
                return (
                  <li key={n.href}>
                    <a
                      href={n.href}
                      aria-current={active ? "page" : undefined}
                      className={cx(
                        "inline-flex min-h-11 items-center border-b-2 text-[0.92rem] font-medium transition-colors duration-200",
                        active ? "border-brand-300 text-white" : "border-transparent text-white/75 hover:text-white",
                      )}
                    >
                      <span className="sm:hidden">{n.short}</span>
                      <span className="hidden sm:inline">{n.label}</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </div>
    </header>
  );
}

function PrototypeStrip() {
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="border-b border-line bg-sand">
      <div className="mx-auto flex w-full max-w-[80rem] flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 text-[0.85rem] text-ink sm:px-8">
        <p>
          <strong className="font-semibold">Prototype.</strong> Curriculum is representative draft copy. Progress is saved only in this browser; the
          tutor, planner and reviews are simulated.
        </p>
        {confirm ? (
          <span className="inline-flex items-center gap-3">
            Erase all progress?
            <button
              type="button"
              className="min-h-11 font-semibold underline underline-offset-4"
              onClick={() => {
                store.reset();
                setConfirm(false);
                window.location.hash = href.start;
              }}
            >
              Erase
            </button>
            <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => setConfirm(false)}>
              Keep
            </button>
          </span>
        ) : (
          <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => setConfirm(true)}>
            Reset prototype
          </button>
        )}
      </div>
    </div>
  );
}

/** Polite announcement when an achievement is earned. No confetti, no sound. */
function EarnedNotice() {
  const [msg, setMsg] = useState("");
  useEffect(
    () =>
      store.onEarned((ids) => {
        const titles = ids.map((id) => achievementDefs.find((d) => d.id === id)?.title).filter(Boolean);
        setMsg(`Achievement earned: ${titles.join(", ")}`);
        window.setTimeout(() => setMsg(""), 5000);
      }),
    [],
  );
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-4 z-50 flex justify-center px-4">
      {msg && (
        <p className="pointer-events-auto rounded-lg bg-char px-4 py-3 text-[0.95rem] text-white shadow-soft">
          {msg} · <a href={href.progress} className="underline underline-offset-4">See progress</a>
        </p>
      )}
    </div>
  );
}

export default function LearningEngine() {
  const route = useRoute();
  const state = useLearner();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const campaign = useMemo(() => (state.profile ? buildCampaign(state.profile) : null), [state.profile]);

  // Without a profile every route leads to onboarding, kept on #/start so the result screen
  // stays mounted after the last answer.
  useEffect(() => {
    if (ready && !state.profile && route.view !== "start") window.location.replace(href.start);
  }, [ready, state.profile, route.view]);

  // Move focus to the new view's heading on navigation, for keyboard and screen reader users.
  useEffect(() => {
    if (!ready) return;
    window.scrollTo({ top: 0 });
    const h = document.querySelector<HTMLElement>("main h1");
    if (h) {
      h.tabIndex = -1;
      h.focus({ preventScroll: true });
    }
  }, [route, ready]);

  if (!ready) {
    return (
      <div className="min-h-dvh bg-background" aria-busy="true">
        <div className="h-[60px] bg-char" />
      </div>
    );
  }

  const needsOnboarding = !state.profile || route.view === "start";

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-card focus:px-4 focus:py-2">
        Skip to content
      </a>
      <TopBar route={route} onboarded={Boolean(state.profile) && route.view !== "start"} />
      <PrototypeStrip />
      <main id="main" className="mx-auto w-full max-w-[80rem] flex-1 px-4 pb-24 pt-8 sm:px-8 md:pt-12">
        {needsOnboarding || !campaign ? (
          <Onboarding />
        ) : route.view === "map" ? (
          <SkillMap campaign={campaign} state={state} selected={route.node} />
        ) : route.view === "lesson" ? (
          <LessonView campaign={campaign} state={state} lessonId={route.id} />
        ) : route.view === "project" ? (
          <ProjectView campaign={campaign} state={state} focus={route.milestone} />
        ) : route.view === "progress" ? (
          <ProgressView campaign={campaign} state={state} />
        ) : (
          <Dashboard campaign={campaign} state={state} />
        )}
      </main>
      <EarnedNotice />
    </div>
  );
}

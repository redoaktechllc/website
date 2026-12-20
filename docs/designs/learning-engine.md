# Red Oak Learning Engine: architecture and decisions

**Status:** Prototype on `feat/learning-engine`, 2026-12-20. Not shipped.
**Owner:** Giancarlo · **Repository:** `redoaktechllc/website`
**Relation to the approved plan:** extends `docs/designs/client-portal-and-growth.md` (approved 2026-12-18). That plan wins wherever this document is silent.

## 1. What was built

A clickable, end-to-end learner experience at `/prototype/learn`. It runs with representative curriculum and no backend:

| Module | Route (hash) | State |
|---|---|---|
| Personalized onboarding (7 questions, review, campaign result) | `#/start` | Working |
| Learning dashboard (campaign, next action, milestone, skills, achievements, coaching) | `#/` | Working; coaching list not connected |
| Interactive skill graph (React Flow) with an ordered-list view | `#/map`, `#/map/<node>` | Working |
| Lesson workspace (explanation, examples, code, exercises, tutor, knowledge check, challenge) | `#/lesson/<id>` | Working; tutor simulated |
| Project campaign view (architecture diagram, milestones, verification) | `#/project`, `#/project/<milestone>` | Working; reviews simulated |
| Progress and achievements (stages, mastery, XP ledger, achievements) | `#/progress` | Working |

Progress is saved in the browser's `localStorage` (`redoak.learn.v1`). "Reset prototype" erases it.

## 2. How it fits the current architecture

Today the site is Astro 5 static output with React islands, Tailwind v4, shadcn/Base UI and the Vercel adapter. Supabase holds only `orders`. There is no portal, login or member data yet. The approved plan builds `/portal` only after the first delivered live payment and the Astro 7 upgrade (#1 → #4 → #6 → #7 → #8a).

The prototype therefore sits *beside* that plan, not inside it:

- **No new backend, auth, tables, env vars, prices or payment logic.** Enrollment stays the plan's paid-order entitlement (`has_member_access()`); nothing here adds pricing or a subscription.
- **Same stack:** one React island (`client:only`) in an Astro page; tokens, Archivo/Inter and `src/components/ui/button` reused.
- **Same curriculum spine:** tracks group skill nodes, and nodes link to the 20 topics in `src/lib/education.ts` (the live `/education` page). The four levels are unchanged.
- **Portal shell:** `src/layouts/Portal.astro` follows plan §7 "Shell": no marketing nav, CallBar or footer; `noindex`, `no-referrer`, support `mailto:`. The real portal reuses it and adds the CSP and `no-store` headers in `vercel.json` (#6).
- **Production guard:** with `VERCEL_ENV=production` the route renders a redirect home, so merging the branch can't publish it. It is excluded from the sitemap.

## 3. Code map

```
src/lib/learn/
  types.ts          the typed model: curriculum, projects, learner state, submissions
  tracks.ts         10 tracks (data)                         TODO(copy)
  nodes.ts          28 skill nodes, 18 with lessons (data)   TODO(copy)
  lessons.ts        18 representative lessons (data)         TODO(copy)
  projects.ts       3 project templates (data)               TODO(copy)
  engine.ts         pure rules: campaign, status, next step, mastery, XP, achievements
  graph.ts          graph model + layered layout shared by the graph and list views
  integrations.ts   typed seams + simulated implementations (see §5)
  store.ts          browser store (useSyncExternalStore) over a LearnerRepository
src/components/learn/
  LearningEngine.tsx  root island: hash router, top bar, prototype strip
  Onboarding · Dashboard · SkillMap · LessonView · ProjectView · ProgressView
  SkillGraphCanvas · ArchCanvas   React Flow canvases, lazy-loaded
  Verification.tsx   evidence form + review list
  ui.tsx             status marks, meters, SimTag
src/layouts/Portal.astro
src/pages/prototype/learn.astro
tests/learn/engine.test.ts   27 tests
```

Adding a track, node, lesson or project means editing data only. `indexCurriculum()` rejects dangling references and prerequisite cycles, and the tests run it.

## 4. Decisions (owner, 2026-12-20)

| # | Decision | Choice | Why |
|---|---|---|---|
| L1 | Scope now | Clickable prototype on a branch: mock data, no auth/DB/deploy | Portal gate (first live payment, Astro 7) not met; doubles as the plan's B9 portal mockups |
| L2 | Progression | XP and achievements earned only by demonstrated work; no streaks or leaderboards | Brief asks for game mechanics; plan §15 deferred badges/XP. Narrow version adopted for the prototype. **Proposed change to §15**, confirmed only when the owner approves the mockups |
| L3 | Curriculum structure | Ten tracks as a data layer over the four levels and 20 topics | Keeps `/education` and the plan's roadmap intact; new tracks are data |
| L4 | Skill graph | React Flow (`@xyflow/react`) on tablet and desktop; ordered list on phones and for keyboard and screen-reader users | Brief prefers React Flow; plan requires an ordered list with `aria-current="step"` |

Further design choices made while building:

- **A campaign is built from the project's milestones** (Learn → Build → Test → Integrate → Ship). Each step brings in the nodes its milestone needs, prerequisites first, never repeated.
- **Experienced learners test out, they don't skip.** "Most weeks" users may test out of Level 1, and developers also out of web fundamentals, by passing the check and writing the exercise.
- **Completion is earned.** A lesson completes when its check is passed (every question right in the same attempt) and every exercise has a real answer (≥ 20 characters). Opening a lesson earns nothing.
- **Checks explain without revealing.** A wrong attempt shows why the chosen answer is wrong, not which one is right. The tutor follows the same rule.
- **XP table:** 40 for a first-try check, 25 after a retry, 10 per exercise, 25 per submission, 75 for a verified challenge, 150 for a verified milestone, 0 for reading. Every point appears in the XP ledger.
- **Mastery:** Mastered (≥ 0.9) needs a first-try pass and the exercise, plus verified work where the node has a challenge.
- **Milestones open in order:** the previous milestone must be submitted (not yet verified), so review doesn't block learning.

## 5. Integrations

| Interface (`integrations.ts`) | Prototype | Future |
|---|---|---|
| `LearnerRepository` | `localRepository`, **working**, this browser only | Supabase: `profiles`, `intake_responses`, `progress`, `level_signoffs` (#4) |
| `CampaignPlanner` | `keywordPlanner`, **simulated** (keyword match to a template) | Red Oak Core / AI planner drafting a `ProjectTemplate` from the learner's description |
| `TutorClient` | `simulatedTutor`, **simulated** (walks the lesson's `TutorGuide`) | AI tutor grounded in the same guide; must keep the "no check answers" rule |
| `VerificationProvider` | `simulatedVerifier`: format checks really run; AI and GitHub reviews **simulated** | GitHub API, a test runner, AI assessment against requirements |
| Instructor review | "Prototype control" buttons, **simulated** | `/portal/admin` sign-off (`POST /api/admin`, plan §7) |
| `CoachingSchedule` | `notConnectedSchedule` (links to `/book`) | Cal.com bookings for the signed-in client |

Every simulated result in the UI carries a dashed "Simulated" or "Not connected" tag.

**Mapping to the plan's tables (for #4):** `progress(user_id, lesson_slug, item, completed_at)` can hold this prototype's progress if `item` takes the values `check`, `exercise:<id>` and `submission:<id>`. Check attempts and first-try need one more column (`meta jsonb`) or a `check_attempts` table. Submissions and reviews need new tables (`submissions`, `submission_reviews`) with owner-only writes for instructor reviews. That's a schema decision for #4, not taken here.

## 6. New dependency

- `@xyflow/react` ^12.12 (MIT). It loads only when the skill-graph or architecture view opens (a separate ~168 kB chunk); the island's entry doesn't import it statically.

## 7. Moving into the portal (when #6–#8a land)

1. Mount each view as its own island under `/portal/learn/*` inside `Portal.astro`; drop the hash router and the prototype strip.
2. Swap `localRepository` for a Supabase repository behind the same interface; gate on `has_member_access()` and intake (plan §5).
3. Replace the onboarding questions with the approved intake (§16) and feed `submit_intake(answers)`.
4. Load lesson bodies from the `lessons` table so protected content stays out of prerendered HTML.
5. Connect the instructor review to `/portal/admin` sign-off.

## 8. Open questions for the owner

- Approve, change or drop L2 (XP and achievements) at the mockup review; it changes plan §15.
- Which project templates should launch, and who writes the approved lesson copy (StarNet deck)?
- Should onboarding replace the plan's intake, or should the intake add a "what do you want to build" question?
- Does the AI tutor or planner belong in Red Oak Core or in this repo's API routes?
- Should the D19 kill line (fewer than 3 paid sessions by 2027-02-24) also gate further Learning Engine investment? It reads as if it does.

## 9. Verification (2026-12-20)

- `npx vitest run tests/learn`: 27 passed. `npm run check`: 0 errors. `npm run build`: passes; the page is emitted and absent from the sitemap.
- Playwright walk at 390 and 1440 px, run end to end: onboarding (including validation and Enter), result, dashboard, lesson, wrong then right check, tutor boundary, skill graph and node panel, project view, milestone submit → simulated review → approve, progress. No console errors and no horizontal overflow at either width.
- Not exercised: screen-reader output, the real reduced-motion animation diff, and a Vercel preview deploy.

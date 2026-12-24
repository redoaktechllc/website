# Portal

The portal is closed in production until `PUBLIC_PORTAL_OPEN=true` is set and the site is redeployed.

## Before merging the learning pages

Apply `20261224180000_student_profiles.sql` and `20261224190000_student_lessons.sql` before merging the teacher page work. Earlier: `20261223160000_learning_plans.sql`, then `20261224120000_portal_learning.sql`. The portal reads `lessons.course`, so without the second one it can't load an account.

## Before opening

1. Approve the wording marked `TODO(copy)` in `src/lib/portal/` and `src/components/portal/`.
2. Set the required intake answers: `update app_config set intake_required_keys = '{goal,topics,role,ai_use,time}';`
3. Set the owner's role: `update profiles set role = 'owner' where email = '<owner email>';`
4. Count live purchases only, so test orders open nothing: `update app_config set require_livemode = true;`
5. Turn on paid access: `update app_config set members_open = true;`
6. Set `PUBLIC_PORTAL_OPEN=true` in Production and redeploy. This also turns on "Sign in" in the header, "Your account" on the page after checkout, and the account line in the welcome email.

## Owner page

`/portal/admin` lists clients, their intake and progress. The owner can sign off a level, mark session one as held, and waive an intake, and undo each. The database checks the owner on every action.

Each student has a private profile there, written by Red Oak Core from their survey (`student_profiles`). Only the owner can read it. Without Core, the page still shows the answers and which topics students want.

From a student's page the owner can also:

- **Draft a lesson** for that student. Core writes it from the survey within five minutes. The owner edits and sends it, and only then does the student see it, whatever their plan. The page shows their exercise and what they missed on the first try. A lesson can't be changed or deleted once the student has worked on it.
- **Keep call notes** (`student_notes`). Only the owner can read them; Core's key can't.

Students can change their survey answers after sending them. Each change makes Core write a new profile.

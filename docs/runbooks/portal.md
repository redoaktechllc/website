# Portal

The portal is closed in production until `PUBLIC_PORTAL_OPEN=true` is set and the site is redeployed.

## Before merging the learning pages

Apply `20261224180000_student_profiles.sql` and `20261224190000_student_lessons.sql` before merging the student profile work. Earlier: `20261223160000_learning_plans.sql`, then `20261224120000_portal_learning.sql`. The portal reads `lessons.course`, so without the second one it can't load an account.

## Before opening

1. Approve the wording marked `TODO(copy)` in `src/lib/portal/` and `src/components/portal/`.
2. Set the required intake answers: `update app_config set intake_required_keys = '{goal,topics,role,ai_use,time}';`
3. Set the owner's role: `update profiles set role = 'owner' where email = '<owner email>';`
4. Count live purchases only, so test orders open nothing: `update app_config set require_livemode = true;`
5. Turn on paid access: `update app_config set members_open = true;`
6. Set `PUBLIC_PORTAL_OPEN=true` in Production and redeploy. This also turns on "Sign in" in the header, "Your account" on the page after checkout, and the account line in the welcome email.

## Accounts

People sign up with an email and a password at `/portal/signup` and are signed in at once. Supabase's "Confirm email" setting is off, so Supabase marks every email as confirmed: never use `auth.users.email_confirmed_at` to decide anything.

- Sign-up also emails a link. Opening it calls `confirm_my_email()`, which sets `profiles.email_verified_at`. Purchases attach to an account only after that. The portal shows a reminder until then.
- Opened on another device, the link asks for the account's password. "Choose a new password" instead signs every other device out. This stops someone who signed up with a client's email first from seeing the client's purchases.
- An account's email can't be changed (`on_auth_user_email_locked`). To change one, drop that trigger, change it, set `email_verified_at` to null and put the trigger back.
- When the Terms or Privacy Policy date changes, change `TERMS_VERSION` in `src/lib/portal/login.ts`.

Go-live order: apply `20261224210000_password_accounts.sql`, publish the site, then turn "Confirm email" off, set the minimum password length to 8 and update the email templates.

## Teacher page

The teacher's page is not on this site and must not be added to it. It is the **Students** tab in Studio (Red Oak Core), which answers only on the owner's Mac at `http://127.0.0.1:8000/studio/`. The owner signs in there with their portal email and password. `tests/portal/students.test.ts` fails if a teacher page or its actions come back here.

It lists students, their survey and progress. The owner can sign off a level, mark session one as held, and waive a survey, and undo each. The database checks the owner on every action, so the owner's password still protects the data: use a long, unique one.

Each student has a private profile there, written by Red Oak Core from their survey (`student_profiles`). Only the owner can read it. Without Core, the page still shows the answers and which topics students want.

From a student's page the owner can also:

- **Draft a lesson** for that student. Core writes it from the survey within five minutes. The owner edits and sends it, and only then does the student see it, whatever their plan. The page shows their exercise and what they missed on the first try. A lesson can't be changed or deleted once the student has worked on it.
- **Keep call notes** (`student_notes`). Only the owner can read them; Core's key can't.

Students can change their survey answers after sending them. Each change makes Core write a new profile.

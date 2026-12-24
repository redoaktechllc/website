# Portal

The portal is closed in production until `PUBLIC_PORTAL_OPEN=true` is set and the site is redeployed.

## Before merging the learning pages

Apply `20261223160000_learning_plans.sql`, then `20261224120000_portal_learning.sql`. The portal reads `lessons.course`, so without the second one it can't load an account.

## Before opening

1. Approve the wording marked `TODO(copy)` in `src/lib/portal/` and `src/components/portal/`.
2. Set the required intake answers: `update app_config set intake_required_keys = '{goal,role,ai_use,confidence,time}';`
3. Set the owner's role: `update profiles set role = 'owner' where email = '<owner email>';`
4. Turn on paid access: `update app_config set members_open = true;`

## Owner page

`/portal/admin` lists clients, their intake and progress. The owner can sign off a level, mark session one as held, and waive an intake, and undo each. The database checks the owner on every action.

-- Level 1 lessons for LOCAL and preview databases (supabase db reset). Not pushed to production:
-- production lesson rows are loaded once the StarNet copy deck is approved.
-- Slugs and titles match the Level 1 topics in src/lib/education.ts.
-- access: 'free' = any signed-in account (the free tier, D24); 'member' = paid access + intake.
-- TODO(owner): confirm which Level 1 lessons are free. Default: the first one.

insert into public.lessons (slug, level, title, sort_order, access, published, body, homework) values
  ('how-ai-works', '1', 'How AI works, and when to trust it', 1, 'free', true,
   'TODO(copy): approved lesson body from the StarNet copy deck.',
   '[{"id":"watch","label":"TODO(copy): watch the lesson"},{"id":"try","label":"TODO(copy): try one prompt"},{"id":"check","label":"TODO(copy): check one answer against a source"}]'),
  ('choosing-ai-tools', '1', 'Choosing your AI tools', 2, 'member', true,
   'TODO(copy): approved lesson body from the StarNet copy deck.',
   '[{"id":"watch","label":"TODO(copy): watch the lesson"},{"id":"pick","label":"TODO(copy): pick your main tool"}]'),
  ('ai-safety-privacy', '1', 'AI safety, privacy and spotting fakes', 3, 'member', true,
   'TODO(copy): approved lesson body from the StarNet copy deck.',
   '[{"id":"watch","label":"TODO(copy): watch the lesson"},{"id":"settings","label":"TODO(copy): review your privacy settings"}]'),
  ('prompt-engineering', '1', 'Prompt engineering that works', 4, 'member', true,
   'TODO(copy): approved lesson body from the StarNet copy deck.',
   '[{"id":"watch","label":"TODO(copy): watch the lesson"},{"id":"rewrite","label":"TODO(copy): rewrite one prompt three ways"}]')
on conflict (slug) do nothing;

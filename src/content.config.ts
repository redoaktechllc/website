import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import { postSchema } from "./lib/newsletter/schema.ts";

// Newsletter posts: one Markdown file per post, the file name is the URL slug.
// The schema is shared with `npm run posts:check` (scripts/posts/validate.ts).
const newsletter = defineCollection({
  loader: glob({ pattern: "*.md", base: "./src/content/newsletter" }),
  schema: postSchema,
});

export const collections = { newsletter };

// Front matter for one post on /media (src/content/newsletter/<slug>.md; the folder kept its first name).
// Shared by the content collection (src/content.config.ts) and the publishing check
// (scripts/posts/validate.ts), so the site and the check can never disagree.
// Plain Node runs this file directly (type stripping), so: relative imports only, no enums.
import { z } from "astro/zod";

// news = one story, issue = the weekly roundup, note = a Build Note. Sections: ./sections.ts.
export const POST_KINDS = ["news", "issue", "snapshot", "guide", "note"] as const;
export const DESCRIPTION_MAX = 160;
export const DEFAULT_AUTHOR = "Red Oak AI";

const httpsUrl = z
  .string()
  .url()
  .refine((u) => u.startsWith("https://"), "must be an absolute https:// URL");

export const sourceSchema = z.object({
  title: z.string().min(1),
  url: httpsUrl,
  publisher: z.string().min(1),
});

/** The fields themselves; `postSchema` adds the cross-field rules. */
export const postFields = z.object({
  title: z.string().min(1).max(110),
  /** The meta description and the one-line archive summary. */
  description: z.string().min(1).max(DESCRIPTION_MAX),
  pubDate: z.coerce.date(),
  updatedDate: z.coerce.date().optional(),
  kind: z.enum(POST_KINDS),
  tags: z.array(z.string().min(1)).default([]),
  sources: z.array(sourceSchema).default([]),
  author: z.string().min(1).default(DEFAULT_AUTHOR),
  /** Absolute https URL or a root path in public/, e.g. "/assets/og.png". */
  ogImage: z
    .string()
    .refine((v) => v.startsWith("https://") || v.startsWith("/"), "must be https:// or a /public path")
    .optional(),
  /** A Stack Snapshot's diagram, for its card on /media. It lives in public/assets/snapshots/. */
  picture: z
    .string()
    .regex(/^\/assets\/snapshots\/[a-z0-9-]+\.svg$/, "must be /assets/snapshots/<name>.svg")
    .optional(),
  /** Drafts never build. */
  draft: z.boolean().default(false),
});

export const postSchema = postFields.superRefine((post, ctx) => {
  if (post.kind === "news" && post.sources.length === 0) {
    ctx.addIssue({ code: "custom", path: ["sources"], message: "news posts need at least one source" });
  }
  if (post.kind === "snapshot" && !post.picture) {
    ctx.addIssue({ code: "custom", path: ["picture"], message: "a Stack Snapshot needs its picture" });
  }
  if (post.updatedDate && post.updatedDate < post.pubDate) {
    ctx.addIssue({ code: "custom", path: ["updatedDate"], message: "updatedDate is before pubDate" });
  }
});

export type PostData = z.output<typeof postSchema>;

/** "AI Tools" → "ai-tools", for /media/tag/<tag>. */
export function tagSlug(tag: string): string {
  return tag
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** Minutes to read at ~230 words a minute, never less than 1. */
export function readingMinutes(markdown: string): number {
  const words = markdown
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
  return Math.max(1, Math.round(words / 230));
}

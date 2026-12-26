// The four sections of /media. A post's `kind` puts it in exactly one of them.
// Plain Node also reads this file (scripts/posts/validate.ts): relative imports only, no enums.
// Section wording: the layout and one-line rules the owner approved 2026-12-25.
import type { PostData } from "./schema.ts";

export interface Section {
  /** /media/<slug>. No post may use one of these as its own address. */
  slug: string;
  /** The section, in menus and headings. */
  label: string;
  /** One post of it, as its label. */
  one: string;
  kinds: readonly PostData["kind"][];
  /** Search title and description of the section page. */
  title: string;
  description: string;
  /** What belongs here, in one line. */
  about: string;
}

export const SECTIONS: readonly Section[] = [
  {
    slug: "ai-news",
    label: "AI News",
    one: "AI News",
    kinds: ["news", "issue"],
    title: "AI news in plain English",
    description: "What changed in AI and what it means for people and small businesses. Plain English, with every source linked.",
    about: "What changed in AI and what it means for your work, with sources linked.",
  },
  {
    slug: "stack-snapshots",
    label: "Stack Snapshots",
    one: "Stack Snapshot",
    kinds: ["snapshot"],
    title: "Stack Snapshots: how our systems fit together",
    description: "Diagrams of the real systems behind Red Oak, with the story of how the parts fit together and what is still being built.",
    about: "A picture of a real system we run, and the story of how it fits together.",
  },
  {
    slug: "guides",
    label: "Guides",
    one: "Guide",
    kinds: ["guide"],
    title: "Practical AI guides",
    description: "Step-by-step AI guides for everyday people and small businesses, with worked examples and honest limits.",
    about: "Practical steps you can follow yourself, with no tech background needed.",
  },
  {
    slug: "build-notes",
    label: "Build Notes",
    one: "Build Note",
    kinds: ["note"],
    title: "Build Notes: what we built and learned",
    description: "Notes from building Red Oak's own software: the problem, what we made, what works and what we learned.",
    about: "One thing we built, why we built it and what we learned.",
  },
];

/** Addresses under /media that belong to the site, so a post can't take them. */
export const RESERVED_SLUGS: readonly string[] = [...SECTIONS.map((s) => s.slug), "page", "tag", "rss"];

export const sectionPath = (section: Section) => `/media/${section.slug}`;

export function sectionOf(kind: PostData["kind"]): Section {
  const found = SECTIONS.find((s) => s.kinds.includes(kind));
  if (!found) throw new Error(`No media section for "${kind}"`);
  return found;
}

import type { PostData } from "./schema.ts";

export const KIND_LABEL: Record<PostData["kind"], string> = {
  news: "AI news",
  guide: "Guide",
  issue: "Issue",
};

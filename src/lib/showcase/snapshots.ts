// Stack Snapshots on /labs come from the published posts. Nothing is copied here: a snapshot shows
// up by itself once Publisher's post is merged. src/data/showcase/snapshots.json can add facts the
// post's front matter has no room for (number, technologies, what changed).
import type { SnapshotFacts } from "./schema";

export interface PostLike {
  id: string;
  data: { kind: string; picture?: string };
}

export function snapshotsFrom<P extends PostLike>(posts: P[], facts: SnapshotFacts[]) {
  return posts
    .filter((post) => post.data.kind === "snapshot")
    .map((post) => ({ post, picture: post.data.picture, facts: facts.find((f) => f.post === post.id) }));
}

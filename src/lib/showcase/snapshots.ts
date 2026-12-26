// Stack Snapshots on /labs come from the published newsletter posts. Nothing is copied here: a
// snapshot shows up by itself once Publisher's post is merged. src/data/showcase/snapshots.json can
// add facts the post's front matter has no room for (engine, technologies, what changed).
import type { SnapshotFacts } from "./schema";

const PICTURE = /\/assets\/snapshots\/[a-z0-9-]+\.svg/;

export interface PostLike {
  id: string;
  body?: string;
  data: { title: string; description: string; pubDate: Date; updatedDate?: Date; kind: string; picture?: string };
}

/** The snapshot's diagram: its own field when the post has one, else the picture in the article. */
export function pictureOf(post: PostLike): string | undefined {
  return post.data.picture ?? post.body?.match(PICTURE)?.[0];
}

export function snapshotsFrom<P extends PostLike>(posts: P[], facts: SnapshotFacts[]) {
  return posts.flatMap((post) => {
    const picture = pictureOf(post);
    if (!picture && post.data.kind !== "snapshot") return [];
    return [{ post, picture, facts: facts.find((f) => f.post === post.id) }];
  });
}

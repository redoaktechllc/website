// The skill graph as plain data plus a deterministic layered layout. React Flow (graph view) and
// the ordered list (phones, screen readers) both render from this, so they never disagree.
import { idx, nodeStatus, type Campaign, type Index, type NodeStatus } from "./engine";
import type { LearnerState, NodeKind } from "./types";

export type Scope = "campaign" | "all";

export interface GraphNode {
  id: string;
  kind: NodeKind;
  title: string;
  track?: string;
  status: NodeStatus;
  inCampaign: boolean;
  difficulty?: number;
  x: number;
  y: number;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  kind: "prerequisite" | "related" | "milestone";
}

export const COL_W = 270;
export const ROW_H = 96;

export function graphModel(campaign: Campaign, state: LearnerState, scope: Scope, index: Index = idx) {
  const inCampaign = new Set(campaign.nodeIds);
  const skillIds = scope === "campaign" ? [...campaign.nodeIds, ...campaign.electives] : index.curriculum.nodes.map((n) => n.id);
  const shown = new Set(skillIds);
  const prereqs = new Map<string, string[]>();
  const edges: GraphEdge[] = [];

  for (const id of skillIds) {
    const n = index.nodes.get(id)!;
    const ps = n.prerequisites.filter((p) => shown.has(p));
    prereqs.set(id, ps);
    for (const p of ps) edges.push({ id: `${p}>${id}`, from: p, to: id, kind: "prerequisite" });
    for (const r of n.related) {
      // One dashed edge per related pair, only when both ends are shown.
      if (shown.has(r) && id < r && !n.prerequisites.includes(r) && !index.nodes.get(r)!.prerequisites.includes(id)) {
        edges.push({ id: `${id}~${r}`, from: id, to: r, kind: "related" });
      }
    }
  }

  const milestoneIds: string[] = [];
  if (scope === "campaign") {
    let prev: string | undefined;
    for (const step of campaign.steps) {
      const m = step.milestone;
      const ps = [...m.needs, ...(prev ? [prev] : [])];
      prereqs.set(m.id, ps);
      for (const p of ps) edges.push({ id: `${p}>${m.id}`, from: p, to: m.id, kind: "milestone" });
      milestoneIds.push(m.id);
      prev = m.id;
    }
  }

  // Depth = longest prerequisite chain, so every edge points left to right.
  const depth = new Map<string, number>();
  const depthOf = (id: string): number => {
    const d = depth.get(id);
    if (d !== undefined) return d;
    const ps = prereqs.get(id) ?? [];
    const v = ps.length ? 1 + Math.max(...ps.map(depthOf)) : 0;
    depth.set(id, v);
    return v;
  };
  const all = [...skillIds, ...milestoneIds];
  all.forEach(depthOf);

  const trackOrder = (id: string) => index.tracks.get(index.nodes.get(id)?.track ?? "")?.order ?? 99;
  const columns = new Map<number, string[]>();
  for (const id of all) columns.set(depth.get(id)!, [...(columns.get(depth.get(id)!) ?? []), id]);
  const order = new Map(all.map((id, i) => [id, i]));

  const nodes: GraphNode[] = [];
  for (const [col, ids] of [...columns.entries()].sort((a, b) => a[0] - b[0])) {
    ids
      .sort((a, b) => {
        const ma = index.milestones.has(a) ? 1 : 0;
        const mb = index.milestones.has(b) ? 1 : 0;
        return ma - mb || (scope === "all" ? trackOrder(a) - trackOrder(b) : 0) || order.get(a)! - order.get(b)!;
      })
      .forEach((id, row) => {
        const ms = index.milestones.get(id);
        const n = index.nodes.get(id);
        nodes.push({
          id,
          kind: ms ? "milestone" : n!.kind,
          title: ms ? ms.milestone.title : n!.title,
          track: n?.track,
          status: nodeStatus(id, state, campaign, index),
          inCampaign: ms ? true : inCampaign.has(id),
          difficulty: n?.difficulty,
          x: col * COL_W,
          y: row * ROW_H,
        });
      });
  }
  return { nodes, edges };
}

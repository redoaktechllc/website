// Geometry of the ecosystem map, shared by the still drawing (server) and the React Flow canvas
// (browser), so the two line up exactly. No dependencies: safe to ship to the browser.
import type { Engine, Relation } from "./schema";

export const MAP = { width: 960, height: 760 } as const;
export const BOX = { width: 152, height: 56 } as const;
export const CORE = { id: "core", radius: 58 } as const;

type Point = { x: number; y: number };

/** Growth rings around Core: a little uneven, like a real tree. rx, ry and a small tilt. */
export const RINGS = [
  { rx: 96, ry: 86, tilt: -4 },
  { rx: 150, ry: 128, tilt: 3 },
  { rx: 212, ry: 172, tilt: -2 },
  { rx: 268, ry: 222, tilt: 4 },
  { rx: 334, ry: 268, tilt: -3 },
  { rx: 398, ry: 318, tilt: 2 },
  { rx: 462, ry: 366, tilt: -1 },
] as const;

/** Where a line leaving `from` toward `to` crosses the edge of the box (or of Core's circle). */
export function edgePoint(id: string, at: Point, toward: Point, gap = 5): Point {
  const dx = toward.x - at.x;
  const dy = toward.y - at.y;
  const length = Math.hypot(dx, dy) || 1;
  if (id === CORE.id) {
    const r = CORE.radius + gap;
    return { x: at.x + (dx / length) * r, y: at.y + (dy / length) * r };
  }
  const w = BOX.width / 2 + gap;
  const h = BOX.height / 2 + gap;
  const t = Math.min(dx ? w / Math.abs(dx) : Infinity, dy ? h / Math.abs(dy) : Infinity);
  return { x: at.x + dx * t, y: at.y + dy * t };
}

/** Start, control and end of a relation's curve. `bend` moves the middle to the right of travel. */
export function curve(from: Engine, to: Engine, bend = 0): [Point, Point, Point] {
  const mid = { x: (from.at.x + to.at.x) / 2, y: (from.at.y + to.at.y) / 2 };
  const dx = to.at.x - from.at.x;
  const dy = to.at.y - from.at.y;
  const length = Math.hypot(dx, dy) || 1;
  const control = { x: mid.x - (dy / length) * bend, y: mid.y + (dx / length) * bend };
  return [edgePoint(from.id, from.at, control), control, edgePoint(to.id, to.at, control)];
}

const n = (v: number) => Math.round(v * 10) / 10;
export function curvePath([a, c, b]: [Point, Point, Point]): string {
  return `M${n(a.x)} ${n(a.y)}Q${n(c.x)} ${n(c.y)} ${n(b.x)} ${n(b.y)}`;
}

/** The boxes a curve passes under, other than its own ends. Used by the tests. */
export function crossedBoxes(relation: Relation, engines: Engine[], margin = 3): string[] {
  const find = (id: string) => engines.find((e) => e.id === id)!;
  const [a, c, b] = curve(find(relation.from), find(relation.to), relation.bend);
  const hit = new Set<string>();
  for (let i = 0; i <= 200; i++) {
    const t = i / 200;
    const u = 1 - t;
    const x = u * u * a.x + 2 * u * t * c.x + t * t * b.x;
    const y = u * u * a.y + 2 * u * t * c.y + t * t * b.y;
    for (const e of engines) {
      if (e.id === relation.from || e.id === relation.to) continue;
      const inside =
        e.id === CORE.id
          ? Math.hypot(x - e.at.x, y - e.at.y) < CORE.radius + margin
          : Math.abs(x - e.at.x) < BOX.width / 2 + margin && Math.abs(y - e.at.y) < BOX.height / 2 + margin;
      if (inside) hit.add(e.id);
    }
  }
  return [...hit];
}

export const relationKey = (r: Pick<Relation, "from" | "to">) => `${r.from}-${r.to}`;
/** Relations that touch an engine. */
export const linksOf = (id: string, relations: Relation[]) => relations.filter((r) => r.from === id || r.to === id);
export const shortName = (e: Engine) => e.short ?? e.name;

/** A small arrowhead at the end of a curve, pointing the way the curve arrives. */
export function arrowPath([, c, b]: [Point, Point, Point], size = 8): string {
  const a = Math.atan2(b.y - c.y, b.x - c.x);
  const wing = (turn: number) => `${n(b.x - size * Math.cos(a + turn))} ${n(b.y - size * Math.sin(a + turn))}`;
  return `M${wing(0.45)}L${n(b.x)} ${n(b.y)}L${wing(-0.45)}`;
}
/** Every stroke of one relation: the curve, its arrowhead, and one at the start when work flows both ways. */
export function relationPaths(from: Engine, to: Engine, r: Pick<Relation, "bend" | "both">) {
  const k = curve(from, to, r.bend);
  return { line: curvePath(k), heads: arrowPath(k) + (r.both ? arrowPath([k[2], k[1], k[0]]) : "") };
}

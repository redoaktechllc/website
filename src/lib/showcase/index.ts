// Loads and checks the public showcase records at build time. A typo in an engine id, a planned
// engine that claims to work, or a line to nowhere fails the build instead of reaching the page.
// Import this from .astro files and tests only; islands get plain records as props (types from ./schema).
import { z } from "astro/zod";
import enginesJson from "@/data/showcase/engines.json";
import relationsJson from "@/data/showcase/relations.json";
import technologiesJson from "@/data/showcase/technologies.json";
import infrastructureJson from "@/data/showcase/infrastructure.json";
import workforceJson from "@/data/showcase/workforce.json";
import workflowsJson from "@/data/showcase/workflows.json";
import milestonesJson from "@/data/showcase/milestones.json";
import snapshotsJson from "@/data/showcase/snapshots.json";
import * as s from "./schema.ts";

export const engines = z.array(s.engineSchema).parse(enginesJson);
export const relations = z.array(s.relationSchema).parse(relationsJson);
export const layers = z.array(s.layerSchema).parse(technologiesJson.layers);
export const technologies = z.array(s.technologySchema).parse(technologiesJson.technologies);
export const stations = z.array(s.stationSchema).parse(infrastructureJson.stations);
export const flows = z.array(s.flowSchema).parse(infrastructureJson.flows);
export const workforce = z.array(s.workerSchema).parse(workforceJson);
export const workflows = z.array(s.workflowSchema).parse(workflowsJson);
export const milestones = z.array(s.milestoneSchema).parse(milestonesJson);
export const snapshotFacts = z.array(s.snapshotSchema).parse(snapshotsJson);

/** Everything wrong with how the records refer to each other. Empty means good. */
export function problems(): string[] {
  const out: string[] = [];
  const unique = (name: string, ids: string[]) => {
    for (const id of new Set(ids)) if (ids.filter((x) => x === id).length > 1) out.push(`${name}: "${id}" appears twice`);
  };
  const known = (name: string, ids: string[], set: Set<string>) => {
    for (const id of ids) if (!set.has(id)) out.push(`${name}: unknown id "${id}"`);
  };
  const engineIds = new Set(engines.map((e) => e.id));
  const stationIds = new Set(stations.map((x) => x.id));
  const layerIds = new Set(layers.map((l) => l.id));
  const techIds = new Set(technologies.map((t) => t.id));
  unique("engines", engines.map((e) => e.id));
  unique("technologies", technologies.map((t) => t.id));
  unique("infrastructure", stations.map((x) => x.id));
  unique("relations", relations.map((r) => [r.from, r.to].sort().join(" and ")));
  const rank = { planned: 0, building: 1, working: 2 } as const;
  const status = new Map(engines.map((e) => [e.id, e.status]));
  for (const r of relations) {
    known("relations", [r.from, r.to], engineIds);
    // A line can't be further along than a planned engine at either end.
    for (const end of [r.from, r.to]) {
      const st = status.get(end);
      if (st === "planned" && rank[r.status] > 0) out.push(`relations: ${r.from} to ${r.to} is "${r.status}" but ${end} is planned`);
    }
  }
  for (const e of engines) {
    if (e.status === "planned" && e.today.length) out.push(`engines: ${e.id} is planned but lists things that work today`);
    if (e.status !== "planned" && !e.today.length) out.push(`engines: ${e.id} is ${e.status} but lists nothing that works today`);
    if (e.status !== "working" && !e.next.length) out.push(`engines: ${e.id} is ${e.status} but says nothing about what's next`);
    if (!relations.some((r) => r.from === e.id || r.to === e.id)) out.push(`engines: ${e.id} connects to nothing`);
  }
  for (const t of technologies) {
    known(`technologies (${t.id})`, t.engines, engineIds);
    known(`technologies (${t.id})`, [t.layer], layerIds);
  }
  for (const f of flows) known("infrastructure", [f.from, f.to], stationIds);
  for (const x of snapshotFacts) {
    if (x.engine) known(`snapshots (${x.number})`, [x.engine], engineIds);
    known(`snapshots (${x.number})`, x.technologies, techIds);
  }
  return out;
}

const found = problems();
if (found.length) throw new Error(`src/data/showcase has mistakes:\n- ${found.join("\n- ")}`);

export const engine = (id: string): s.Engine => {
  const e = engines.find((x) => x.id === id);
  if (!e) throw new Error(`No engine "${id}" in src/data/showcase/engines.json`);
  return e;
};
export const technologiesOf = (id: string) => technologies.filter((t) => t.engines.includes(id));

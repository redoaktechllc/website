// The shape of every public record on /labs (src/data/showcase/*.json).
// PUBLIC DATA ONLY: this repository and the page bundle are public. Never add addresses, folder
// paths, machine or account names, client details, or anything copied from a private document.
// tests/showcase/data.test.ts scans the records for the common mistakes.
import { z } from "astro/zod";

const id = z.string().regex(/^[a-z][a-z0-9-]*$/);
const line = z.string().min(1).max(320);

/** working = in use today · building = partly there · planned = agreed, not started */
export const STATUSES = ["working", "building", "planned"] as const;
export const AREAS = ["infrastructure", "intelligence", "business", "education"] as const;
const status = z.enum(STATUSES);

export const engineSchema = z
  .object({
    id,
    name: z.string().min(1).max(40),
    /** Short name for the map, when `name` is too long. */
    short: z.string().min(1).max(18).optional(),
    areas: z.array(z.enum(AREAS)).min(1),
    status,
    /** One plain-English sentence: what it is for. */
    purpose: line,
    /** What it is responsible for, technically. */
    does: z.array(line).min(1).max(5),
    /** What it makes possible for the business. */
    enables: line,
    /** Works today / still to build. A planned engine has no `today`. */
    today: z.array(line).default([]),
    next: z.array(line).default([]),
    /** Centre of its box on the map (960 × 760). */
    at: z.object({ x: z.number().min(0).max(960), y: z.number().min(0).max(760) }),
    /** Slugs of published posts about it. Unpublished slugs are skipped. */
    articles: z.array(z.string()).default([]),
  })
  .strict();

export const relationSchema = z
  .object({
    from: id,
    to: id,
    /** Reads as a sentence on its own, e.g. "Asks the founder before a job starts." */
    says: line,
    status,
    /** Work flows both ways. */
    both: z.boolean().default(false),
    /** Curves the line so it passes beside other boxes. Pixels, + is to the right of travel. */
    bend: z.number().default(0),
  })
  .strict();

export const technologySchema = z
  .object({
    id,
    name: z.string().min(1).max(40),
    layer: id,
    status,
    /** Why we use it. */
    why: line,
    /** The engineering problem it solves here. */
    solves: line,
    engines: z.array(id).min(1),
  })
  .strict();

export const layerSchema = z.object({ id, name: z.string().min(1).max(40) }).strict();

export const stationSchema = z
  .object({
    id,
    name: z.string().min(1).max(40),
    place: z.enum(["ours", "cloud"]),
    status,
    says: line,
  })
  .strict();
export const flowSchema = z.object({ from: id, to: id, says: line, status, both: z.boolean().default(false) }).strict();

export const workerSchema = z
  .object({
    id,
    name: z.string().min(1).max(40),
    maker: z.string().min(1).max(40),
    role: line,
    /** How it is connected today, in one or two sentences. */
    how: line,
    /** connected = Core or Ledger runs it · by-hand = a person carries the work · proposed = not in use */
    link: z.enum(["connected", "by-hand", "proposed"]),
  })
  .strict();

export const workflowSchema = z
  .object({
    id,
    name: z.string().min(1).max(40),
    intro: line,
    /** What a visitor should know about how real this is today. */
    honest: line,
    steps: z
      .array(
        z
          .object({
            name: z.string().min(1).max(28),
            who: z.enum(["Founder", "AI", "Software", "Learner"]),
            says: line,
            status,
          })
          .strict(),
      )
      .min(4)
      .max(8),
  })
  .strict();

export const milestoneSchema = z
  .object({
    id,
    /** Shown as written. Only dates that a repository or a dated record proves. */
    when: z.string().min(1).max(30),
    title: z.string().min(1).max(60),
    problem: line,
    built: line,
    status,
  })
  .strict();

/** Extra facts for a published Stack Snapshot. The article itself stays in the newsletter content. */
export const snapshotSchema = z
  .object({
    post: z.string().min(1),
    number: z.string().regex(/^\d{3}$/),
    engine: id.optional(),
    technologies: z.array(id).default([]),
    changed: line.optional(),
    can: z.array(line).default([]),
    cannot: z.array(line).default([]),
  })
  .strict();

export type Status = (typeof STATUSES)[number];
export type Area = (typeof AREAS)[number];
export type Engine = z.output<typeof engineSchema>;
export type Relation = z.output<typeof relationSchema>;
export type Technology = z.output<typeof technologySchema>;
export type Layer = z.output<typeof layerSchema>;
export type Station = z.output<typeof stationSchema>;
export type Flow = z.output<typeof flowSchema>;
export type Worker = z.output<typeof workerSchema>;
export type Workflow = z.output<typeof workflowSchema>;
export type Milestone = z.output<typeof milestoneSchema>;
export type SnapshotFacts = z.output<typeof snapshotSchema>;

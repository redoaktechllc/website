import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { engines, problems, relations, stations, technologies, workflows } from "@/lib/showcase/index";
import { crossedBoxes, relationKey } from "@/lib/showcase/map";
import { snapshotsFrom } from "@/lib/showcase/snapshots";

const folder = new URL("../../src/data/showcase/", import.meta.url);
const files = readdirSync(folder).filter((f) => f.endsWith(".json"));

describe("showcase records", () => {
  it("refer to each other correctly", () => {
    expect(problems()).toEqual([]);
    expect(engines.length).toBeGreaterThan(0);
    expect(stations.length).toBeGreaterThan(0);
  });

  it("carry nothing private", () => {
    const patterns: [string, RegExp][] = [
      ["an IP address", /\b\d{1,3}(\.\d{1,3}){3}\b/],
      ["a folder path", /(\/Users\/|\/home\/|~\/|[A-Z]:\\)/],
      ["a private network name", /\.ts\.net|localhost|\.local\b/i],
      ["a port", /:\d{4,5}\b/],
      ["an email address", /[\w.+-]+@[\w-]+\.\w+/],
      ["a job number", /RO-\d{8}/],
      ["a key", /\b(sk|pk|rk|ghp|eyJ)[_-]?[A-Za-z0-9]{12,}/],
      ["a web address", /https?:\/\//],
    ];
    for (const file of files) {
      const text = readFileSync(new URL(file, folder), "utf8");
      for (const [what, pattern] of patterns) expect(text.match(pattern)?.[0], `${file} contains ${what}`).toBeUndefined();
    }
  });

  it("use none of the brand's banned words", () => {
    const banned = /game-chang|revolutionary|\bunlock|\bleverag|\b10x\b|\bdisrupt|supercharge|synerg|dive in|cutting-edge|seamless/i;
    for (const file of files) expect(readFileSync(new URL(file, folder), "utf8").match(banned)?.[0], file).toBeUndefined();
  });

  it("only call a workflow finished when its steps are", () => {
    for (const w of workflows) {
      const open = w.steps.some((s) => s.status !== "working");
      expect(/today/.test(w.honest) && !open || open, w.id).toBe(true);
    }
  });

  it("list each technology's engines without repeats", () => {
    for (const t of technologies) expect(new Set(t.engines).size, t.id).toBe(t.engines.length);
  });
});

describe("map", () => {
  it("never draws a line under an engine it doesn't belong to", () => {
    const crossed = relations.flatMap((r) => crossedBoxes(r, engines).map((e) => `${relationKey(r)} passes under ${e}`));
    expect(crossed).toEqual([]);
  });
});

describe("snapshots", () => {
  const post = (id: string, data = {}, body = "") => ({
    id, body, data: { title: id, description: "", pubDate: new Date("2027-01-01"), kind: "guide", ...data },
  });

  it("finds a snapshot by its picture, wherever the post keeps it", () => {
    const found = snapshotsFrom(
      [
        post("core", {}, "![Diagram](https://www.redoakllc.tech/assets/snapshots/core.svg)\n\nText"),
        post("site", { kind: "snapshot", picture: "/assets/snapshots/site.svg" }),
        post("plain-guide", {}, "No picture."),
      ],
      [{ post: "core", number: "002", technologies: [], can: [], cannot: [] }],
    );
    expect(found.map((s) => [s.post.id, s.picture, s.facts?.number])).toEqual([
      ["core", "/assets/snapshots/core.svg", "002"],
      ["site", "/assets/snapshots/site.svg", undefined],
    ]);
  });
});

describe("infrastructure drawing", () => {
  it("has a shape for every station and a route for every flow", async () => {
    const { drawn } = await import("@/components/labs/InfraDrawing");
    const { flows } = await import("@/lib/showcase/index");
    expect([...drawn.stations].sort()).toEqual(stations.map((s) => s.id).sort());
    expect([...drawn.flows].sort()).toEqual(flows.map((f) => `${f.from}-${f.to}`).sort());
  });
});

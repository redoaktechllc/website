// Isometric drawing of where Red Oak's systems run. Every shape is plotted from grid coordinates,
// so it stays sharp at any size and a new machine is one more shape. Decorative to screen readers:
// the numbered list beside it says the same things in words.
import type { ReactNode } from "react";
import type { Flow, Station } from "@/lib/showcase/schema";
import { cn } from "cn";

type P3 = [number, number, number?];
const U = 40;
const O = { x: 300, y: 150 };
const at = ([x, y, z = 0]: P3) => [O.x + (x - y) * 0.866 * U, O.y + (x + y) * 0.5 * U - z * U] as const;
const pt = (p: P3) => at(p).map((v) => Math.round(v * 10) / 10).join(" ");
const poly = (...ps: P3[]) => `M${ps.map(pt).join("L")}Z`;
const lineOf = (...ps: P3[]) => `M${ps.map(pt).join("L")}`;

const LINE = "stroke-white/80 transition-[stroke] duration-200 group-data-[on=true]:stroke-brand-300";
const TOP = "fill-[#2B2832] transition-[fill] duration-200 group-data-[on=true]:fill-[#4A1C24]";
const SIDE = "fill-[#1F1C24] transition-[fill] duration-200 group-data-[on=true]:fill-[#34141A]";
const DARK = "fill-char-900 transition-[fill] duration-200 group-data-[on=true]:fill-oxblood";

function Box({ x, y, z = 0, w, d, h }: { x: number; y: number; z?: number; w: number; d: number; h: number }) {
  const t = z + h;
  return (
    <>
      <path className={cn(SIDE, LINE)} d={poly([x, y + d, z], [x + w, y + d, z], [x + w, y + d, t], [x, y + d, t])} />
      <path className={cn(DARK, LINE)} d={poly([x + w, y, z], [x + w, y + d, z], [x + w, y + d, t], [x + w, y, t])} />
      <path className={cn(TOP, LINE)} d={poly([x, y, t], [x + w, y, t], [x + w, y + d, t], [x, y + d, t])} />
    </>
  );
}

/** Hosted platforms float to the right: same grid, their own origin in screen space. */
const PLATFORM = { models: [870, 34], git: [900, 204], site: [870, 384] } as const;
function Platform({ id, children }: { id: keyof typeof PLATFORM; children: ReactNode }) {
  const [x, y] = PLATFORM[id];
  return (
    <g transform={`translate(${x - O.x} ${y - O.y})`}>
      <Box x={0} y={0} z={-0.3} w={3} d={3} h={0.3} />
      {children}
    </g>
  );
}

const shapes: Record<string, ReactNode> = {
  network: (
    <path
      className={cn(LINE, "fill-none stroke-white/55")}
      strokeDasharray="7 6"
      d={poly([-0.7, -0.7], [9.7, -0.7], [9.7, 7.7], [6, 7.7], [6, 10.9], [2.6, 10.9], [2.6, 7.7], [-0.7, 7.7])}
    />
  ),
  workstation: (
    <>
      <Box x={1} y={1.2} w={2.7} d={1.8} h={0.12} />
      <path className={cn(DARK, LINE)} d={poly([1, 1.2, 0.12], [3.7, 1.2, 0.12], [3.7, 0.75, 1.85], [1, 0.75, 1.85])} />
      <path className={cn(LINE, "fill-none stroke-white/45")} d={[0.45, 0.75, 1.05, 1.35].map((z, i) => lineOf([1.3, 1.2 - z * 0.26, 0.12 + z], [[2.9, 2.3, 3.2, 2.0][i], 1.2 - z * 0.26, 0.12 + z])).join("")} />
      <path className={cn(LINE, "fill-none stroke-white/45")} d={[1.5, 1.8, 2.1].map((y) => lineOf([1.25, y, 0.12], [3.45, y, 0.12])).join("") + poly([1.95, 2.4, 0.12], [2.75, 2.4, 0.12], [2.75, 2.85, 0.12], [1.95, 2.85, 0.12])} />
    </>
  ),
  notes: (
    <>
      {[0, 1, 2, 3, 4].map((i) => (
        <Box key={i} x={5.4 + (i % 2) * 0.12} y={0.9 + (i % 3) * 0.07} z={i * 0.17} w={1.5} d={1.15} h={0.08} />
      ))}
      <path className={cn(LINE, "fill-none stroke-white/45")} d={[1.3, 1.5, 1.7].map((y) => lineOf([5.65, y, 0.76], [6.6, y, 0.76])).join("")} />
    </>
  ),
  node: (
    <>
      <Box x={1.1} y={4.3} w={2.7} d={1.9} h={0.4} />
      <path className={cn(LINE, "fill-none stroke-white/45")} d={[1.4, 1.65, 1.9, 2.15, 2.4].map((x) => lineOf([x, 6.2, 0.12], [x, 6.2, 0.28])).join("") + lineOf([1.5, 4.75, 0.4], [3.4, 5.8, 0.4]) + lineOf([2.45, 5.28, 0.4], [2.2, 5.9, 0.4]) + lineOf([2.45, 5.28, 0.4], [3.2, 5.2, 0.4])} />
    </>
  ),
  gpu: (
    <>
      <path className={cn(LINE, "fill-none stroke-white/40")} strokeDasharray="3 4" d={lineOf([1.75, 5.85, 0.4], [1.75, 5.85, 1.5]) + lineOf([3.05, 5.85, 0.4], [3.05, 5.85, 1.5]) + lineOf([3.05, 4.55, 0.4], [3.05, 4.55, 1.5])} />
      <Box x={1.75} y={4.55} z={1.5} w={1.3} d={1.3} h={0.16} />
      <path className={cn(LINE, "fill-none")} d={poly([2.1, 4.9, 1.66], [2.7, 4.9, 1.66], [2.7, 5.5, 1.66], [2.1, 5.5, 1.66])} />
      <path className={cn(LINE, "fill-none stroke-white/45")} d={[1.95, 2.2, 2.45, 2.7, 2.9].map((x) => lineOf([x, 5.85, 1.5], [x, 6.05, 1.42])).join("") + [4.75, 5, 5.25, 5.5, 5.7].map((y) => lineOf([3.05, y, 1.5], [3.25, y, 1.42])).join("")} />
    </>
  ),
  storage: (
    <>
      <Box x={5.6} y={4.5} w={1.2} d={1.5} h={0.32} />
      <path className={cn(LINE, "fill-none stroke-white/45")} d={lineOf([5.8, 4.8, 0.32], [6.6, 4.8, 0.32]) + lineOf([5.8, 5.75, 0.32], [5.95, 5.75, 0.32])} />
    </>
  ),
  phone: (
    <>
      <Box x={3.5} y={8.4} w={1.05} d={2} h={0.1} />
      <path className={cn(DARK, LINE)} d={poly([3.62, 8.55, 0.1], [4.43, 8.55, 0.1], [4.43, 10.25, 0.1], [3.62, 10.25, 0.1])} />
      <path className={cn(LINE, "fill-none stroke-white/45")} d={lineOf([3.75, 8.9, 0.1], [4.2, 8.9, 0.1]) + lineOf([3.75, 9.15, 0.1], [4.05, 9.15, 0.1]) + poly([3.75, 9.7, 0.1], [4.3, 9.7, 0.1], [4.3, 10, 0.1], [3.75, 10, 0.1])} />
    </>
  ),
  models: (
    <Platform id="models">
      {[0, 1, 2].map((i) => <Box key={i} x={0.6} y={0.6} z={0.15 + i * 0.45} w={1.8} d={1.8} h={0.14} />)}
    </Platform>
  ),
  git: (
    <Platform id="git">
      <path className={cn(LINE, "fill-none")} d={lineOf([0.4, 1.9], [2.6, 1.9]) + lineOf([0.9, 1.9], [1.3, 1], [1.9, 1], [2.25, 1.9])} />
      {([[0.4, 1.9], [0.9, 1.9], [1.3, 1], [1.9, 1], [2.25, 1.9], [2.6, 1.9]] as P3[]).map((p) => {
        const [cx, cy] = at(p);
        return <ellipse key={p.join()} cx={cx} cy={cy} rx="6" ry="3.6" className={cn(TOP, LINE)} />;
      })}
    </Platform>
  ),
  site: (
    <Platform id="site">
      <Box x={0.45} y={1.2} w={2.1} d={0.14} h={1.5} />
      <path className={cn(LINE, "fill-none stroke-white/45")} d={lineOf([0.45, 1.34, 1.25], [2.55, 1.34, 1.25]) + lineOf([0.65, 1.34, 0.95], [1.7, 1.34, 0.95]) + lineOf([0.65, 1.34, 0.75], [1.4, 1.34, 0.75]) + poly([0.65, 1.34, 0.25], [1.15, 1.34, 0.25], [1.15, 1.34, 0.45], [0.65, 1.34, 0.45]) + poly([1.85, 1.34, 0.25], [2.35, 1.34, 0.25], [2.35, 1.34, 1.05], [1.85, 1.34, 1.05])} />
    </Platform>
  ),
};

/** Back to front, so nearer shapes cover farther ones. */
const ORDER = ["network", "models", "git", "site", "workstation", "notes", "node", "gpu", "storage", "phone"];

const MARK: Record<string, readonly [number, number]> = {
  workstation: at([1, 0.75, 2.45]), notes: at([6, 0.9, 1.6]), node: at([1.1, 6.2, 0.85]), gpu: at([1.75, 4.55, 2.25]),
  storage: at([6.8, 4.5, 0.95]), phone: at([3.5, 10.4, 0.6]), network: at([9.7, 3.4]),
  models: [870, 22], git: [1004, 236], site: [974, 416],
};

const exit = at([9, 2.6]);
const s = (...p: (readonly [number, number])[]) => `M${p.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}`;
const ROUTE: Record<string, string> = {
  "workstation-node": lineOf([2.35, 3.2], [2.35, 4.15]),
  "node-gpu": lineOf([2.4, 5.2, 0.55], [2.4, 5.2, 1.35]),
  "node-storage": lineOf([3.95, 5.3], [5.45, 5.3]),
  "workstation-notes": lineOf([3.85, 1.6], [5.25, 1.6]),
  "phone-workstation": lineOf([4.2, 8.2], [4.2, 3.4], [3.4, 3.4], [3.4, 3.15]),
  "workstation-models": `${lineOf([3.85, 2.6], [9, 2.6])}${s(exit, [690, 293], [690, 132], [760, 92])}`,
  "workstation-git": `${lineOf([3.85, 2.6], [9, 2.6])}${s(exit, [788, 266])}`,
  "git-site": s([900, 342], [900, 396]),
  "workstation-site": `${lineOf([3.85, 2.6], [9, 2.6])}${s(exit, [705, 486], [760, 454])}`,
};

export default function InfraDrawing({ stations, flows, active }: { stations: Station[]; flows: Flow[]; active?: string }) {
  const numbered = new Map(stations.map((x, i) => [x.id, i + 1]));
  return (
    <svg viewBox="0 0 1060 560" aria-hidden="true" className="w-full overflow-visible" fill="none" strokeWidth="1.25" strokeLinejoin="round" strokeLinecap="round">
      <defs>
        {(["off", "on"] as const).map((k) => (
          <marker key={k} id={`infra-${k}`} viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M1.5 1 6.5 4l-5 3" fill="none" stroke={k === "on" ? "#F2616B" : "#fff"} strokeWidth="1.4" />
          </marker>
        ))}
      </defs>
      <path d={poly([0, 0], [9, 0], [9, 7], [0, 7])} className="fill-[#1B181F] stroke-white/25" />
      <path className="stroke-white/[0.07]" d={[1, 2, 3, 4, 5, 6, 7, 8].map((x) => lineOf([x, 0], [x, 7])).join("") + [1, 2, 3, 4, 5, 6].map((y) => lineOf([0, y], [9, y])).join("")} />
      {ORDER.filter((id) => numbered.has(id)).map((id) => (
        <g key={id} className="group" data-on={active === id}>
          {shapes[id]}
        </g>
      ))}
      {flows.map((f) => {
        const on = active === f.from || active === f.to;
        const mark = `url(#infra-${on ? "on" : "off"})`;
        return (
          <path
            key={`${f.from}-${f.to}`}
            d={ROUTE[`${f.from}-${f.to}`]}
            stroke={on ? "#F2616B" : "#fff"}
            strokeWidth={on ? 2.5 : 1.6}
            opacity={active && active !== "network" && !on ? 0.3 : 1}
            strokeDasharray={f.status === "working" ? undefined : "8 5"}
            markerEnd={mark}
            markerStart={f.both ? mark : undefined}
            className="transition-opacity duration-200"
          />
        );
      })}
      {stations.map((x) => {
        const [cx, cy] = MARK[x.id] ?? [0, 0];
        const on = active === x.id;
        return (
          <g key={x.id} className="[transform-box:fill-box] origin-center max-sm:scale-[1.9]">
            <circle cx={cx} cy={cy} r="13" fill={on ? "#D81E2C" : "#F7F6F4"} />
            <text x={cx} y={cy + 5} textAnchor="middle" fontSize="14" fontWeight="700" fill={on ? "#fff" : "#17161A"} fontFamily="Archivo Variable, sans-serif">{numbered.get(x.id)}</text>
          </g>
        );
      })}
    </svg>
  );
}

/** Stations and flows the drawing knows how to draw. The tests compare these with the records. */
export const drawn = { stations: Object.keys(shapes), flows: Object.keys(ROUTE) };

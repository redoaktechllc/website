// The ecosystem map as a still SVG, drawn from the same records and geometry as the live canvas.
// Server-rendered: it is what people see before (or without) JavaScript, and the source of the
// sharing image (scripts/labs/share-image.mjs).
import type { Engine, Relation } from "@/lib/showcase/schema";
import { STATUS_LABEL } from "@/lib/showcase/labels";
import { BOX, CORE, MAP, RINGS, relationKey, relationPaths, shortName } from "@/lib/showcase/map";

/** The engineering grid and oak rings behind the map. Dark, after the Red Oak Media ecosystem art. */
export function Rings() {
  const lines = (length: number) => Array.from({ length: Math.floor(length / 40) + 5 }, (_, i) => i * 40 - 80);
  return (
    <g fill="none">
      <path d={lines(MAP.width).map((x) => `M${x} -80V${MAP.height + 80}`).join("") + lines(MAP.height).map((y) => `M-80 ${y}H${MAP.width + 80}`).join("")} stroke="#fff" strokeOpacity="0.035" />
      {RINGS.map((r) => (
        <path key={r.path} d={r.path} stroke={r.strong ? "#F2616B" : "#fff"} strokeOpacity={r.strong ? 0.3 : 0.1} strokeWidth={r.strong ? 1.4 : 1} />
      ))}
    </g>
  );
}

/** Core's dial, drawn around 0,0. */
export function Dial() {
  const ticks = Array.from({ length: 48 }, (_, i) => {
    const a = (i / 48) * Math.PI * 2;
    const inner = i % 4 ? 52 : 49;
    const p = (r: number) => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
    return `M${p(inner)}L${p(55)}`;
  }).join("");
  return (
    <g>
      <circle r={CORE.radius - 1} fill="#2A0E14" stroke="#D81E2C" strokeWidth="2" />
      <path d={ticks} stroke="#F2616B" strokeOpacity="0.6" />
    </g>
  );
}

export const strokeOf = (status: Relation["status"]) => (status === "planned" ? "3 6" : status === "building" ? "9 5" : undefined);

export default function MapStill({ engines, relations, className }: { engines: Engine[]; relations: Relation[]; className?: string }) {
  const at = new Map(engines.map((e) => [e.id, e]));
  return (
    <svg viewBox={`0 0 ${MAP.width} ${MAP.height}`} className={className} data-map-still aria-hidden="true">
      <Rings />
      <g fill="none" stroke="#A9A5AE" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
        {relations.map((r) => {
          const p = relationPaths(at.get(r.from)!, at.get(r.to)!, r);
          return (
            <g key={relationKey(r)}>
              <path d={p.line} strokeDasharray={strokeOf(r.status)} />
              <path d={p.heads} />
            </g>
          );
        })}
      </g>
      {engines.map((e) =>
        e.id === CORE.id ? (
          <g key={e.id} textAnchor="middle" fontFamily="Archivo Variable, sans-serif">
            <g transform={`translate(${e.at.x} ${e.at.y})`}><Dial /></g>
            <text x={e.at.x} y={e.at.y + 3} fill="#fff" fontSize="25" fontWeight="800">{shortName(e)}</text>
            <text x={e.at.x} y={e.at.y + 23} fill="#fff" fillOpacity=".75" fontSize="13.5" fontFamily="Inter Variable, sans-serif">{STATUS_LABEL[e.status]}</text>
          </g>
        ) : (
          <g key={e.id}>
            <rect x={e.at.x - BOX.width / 2} y={e.at.y - BOX.height / 2} width={BOX.width} height={BOX.height} fill="#1F1C24" stroke="#fff" strokeOpacity="0.45" strokeWidth="1.25" strokeDasharray={e.status === "planned" ? "4 4" : undefined} />
            <text x={e.at.x - 62} y={e.at.y - 3} fill="#fff" fontSize="17" fontWeight="750" fontFamily="Archivo Variable, sans-serif">{shortName(e)}</text>
            <text x={e.at.x - 62} y={e.at.y + 16} fill="#fff" fillOpacity=".72" fontSize="13.5" fontFamily="Inter Variable, sans-serif">{STATUS_LABEL[e.status]}</text>
          </g>
        ),
      )}
    </svg>
  );
}

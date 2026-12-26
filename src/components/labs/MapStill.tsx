// The ecosystem map as a still SVG, drawn from the same records and geometry as the live canvas.
// Server-rendered: it is what people see before (or without) JavaScript, and the source of the
// sharing image (scripts/labs/share-image.mjs).
import type { Engine, Relation } from "@/lib/showcase/schema";
import { STATUS_LABEL } from "@/lib/showcase/labels";
import { BOX, CORE, MAP, RINGS, relationKey, relationPaths, shortName } from "@/lib/showcase/map";

export function Rings() {
  return (
    <g fill="none" stroke="#17161A">
      {RINGS.map((r, i) => (
        <ellipse
          key={r.rx}
          cx={480 + (i % 2 ? 3 : -3)}
          cy={350 + (i % 3) * 2}
          rx={r.rx}
          ry={r.ry}
          transform={`rotate(${r.tilt} 480 350)`}
          strokeOpacity={i % 2 ? 0.07 : 0.13}
          strokeWidth={i % 2 ? 1 : 1.75}
        />
      ))}
    </g>
  );
}

export const strokeOf = (status: Relation["status"]) => (status === "planned" ? "3 6" : status === "building" ? "9 5" : undefined);

export default function MapStill({ engines, relations, className }: { engines: Engine[]; relations: Relation[]; className?: string }) {
  const at = new Map(engines.map((e) => [e.id, e]));
  return (
    <svg viewBox={`0 0 ${MAP.width} ${MAP.height}`} className={className} data-map-still aria-hidden="true">
      <Rings />
      <g fill="none" stroke="#6F6B74" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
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
            <circle cx={e.at.x} cy={e.at.y} r={CORE.radius} fill="#17161A" />
            <text x={e.at.x} y={e.at.y + 3} fill="#fff" fontSize="25" fontWeight="800">{shortName(e)}</text>
            <text x={e.at.x} y={e.at.y + 23} fill="#fff" fillOpacity=".75" fontSize="13.5" fontFamily="Inter Variable, sans-serif">{STATUS_LABEL[e.status]}</text>
          </g>
        ) : (
          <g key={e.id}>
            <rect x={e.at.x - BOX.width / 2} y={e.at.y - BOX.height / 2} width={BOX.width} height={BOX.height} fill="#fff" stroke="#17161A" strokeWidth="1.25" strokeDasharray={e.status === "planned" ? "4 4" : undefined} />
            <text x={e.at.x - 62} y={e.at.y - 3} fill="#17161A" fontSize="17" fontWeight="750" fontFamily="Archivo Variable, sans-serif">{shortName(e)}</text>
            <text x={e.at.x - 62} y={e.at.y + 16} fill="#55535B" fontSize="13.5" fontFamily="Inter Variable, sans-serif">{STATUS_LABEL[e.status]}</text>
          </g>
        ),
      )}
    </svg>
  );
}

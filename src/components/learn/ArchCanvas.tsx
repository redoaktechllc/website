// React Flow diagram of a project's architecture in four columns of layers. Lazy-loaded like the
// skill graph. Each component shows how many of its skills the learner has finished.
import { memo, useMemo } from "react";
import { Background, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { layerLabel, type ArchComponent, type ArchLink, type Layer } from "@/lib/learn/types";
import { cx } from "./ui";

const column: Record<Layer, number> = { frontend: 0, deploy: 0, backend: 1, data: 1, integration: 2, ai: 3 };

type Data = { comp: ArchComponent; done: number; total: number; selected: boolean; onOpen: (id: string) => void };

const CompView = memo(function CompView({ data }: NodeProps<Node<Data>>) {
  const { comp, done, total, selected } = data;
  return (
    <>
      <Handle type="target" position={Position.Left} className="!size-1.5 !min-h-0 !min-w-0 !border-0 !bg-transparent" />
      <button
        type="button"
        onClick={() => data.onOpen(comp.id)}
        aria-pressed={selected}
        aria-label={`${comp.title}, ${layerLabel[comp.layer]}. ${done} of ${total} skills done.`}
        className={cx(
          "nodrag w-[210px] rounded-lg border bg-card px-3 py-2.5 text-left transition-colors duration-200",
          selected ? "border-ink ring-2 ring-ink ring-offset-2 ring-offset-paper" : "border-line hover:border-ink/50",
        )}
      >
        <span className="block text-[0.7rem] uppercase tracking-[0.06em] text-ink-70">{layerLabel[comp.layer]}</span>
        <span className="block text-[0.92rem] font-semibold leading-snug">{comp.title}</span>
        <span className="mt-2 flex items-center gap-2 text-[0.75rem] tabular-nums text-ink-70">
          <span className="h-1 flex-1 overflow-hidden rounded-full bg-line">
            <span className="block h-full bg-ink" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
          </span>
          {done}/{total}
        </span>
      </button>
      <Handle type="source" position={Position.Right} className="!size-1.5 !min-h-0 !min-w-0 !border-0 !bg-transparent" />
    </>
  );
});

const nodeTypes = { comp: CompView };

export default function ArchCanvas({
  components,
  links,
  progress,
  selected,
  onOpen,
}: {
  components: ArchComponent[];
  links: ArchLink[];
  progress: Record<string, { done: number; total: number }>;
  selected?: string;
  onOpen: (id: string) => void;
}) {
  const nodes = useMemo<Node<Data>[]>(() => {
    // Four columns read left to right: what people touch, the server and its data, the APIs it
    // calls, the AI. Compact enough to stay legible without zooming out.
    const rows = new Map<number, number>();
    return components.map((c) => {
      const col = column[c.layer];
      const row = rows.get(col) ?? 0;
      rows.set(col, row + 1);
      return {
        id: c.id,
        type: "comp",
        position: { x: col * 290, y: row * 115 },
        data: { comp: c, ...progress[c.id], selected: c.id === selected, onOpen },
        draggable: false,
        selectable: false,
        focusable: false,
      };
    });
  }, [components, progress, selected, onOpen]);
  const edges = useMemo<Edge[]>(
    () =>
      links.map((l) => ({
        id: `${l.from}>${l.to}`,
        source: l.from,
        target: l.to,
        label: l.label,
        type: "smoothstep",
        focusable: false,
        style: { stroke: "#8E8A93", strokeWidth: 1.25 },
        labelStyle: { fill: "#55535B", fontSize: 11, fontFamily: "Inter Variable, system-ui" },
        labelBgStyle: { fill: "#F7F6F4" },
        markerEnd: { type: MarkerType.ArrowClosed, width: 14, height: 14, color: "#8E8A93" },
      })),
    [links],
  );
  return (
    <ReactFlow
      nodes={nodes}
      edges={edges}
      nodeTypes={nodeTypes}
      fitView
      fitViewOptions={{ padding: 0.12, maxZoom: 1, minZoom: 0.6 }}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      panOnScroll={false}
      zoomOnScroll={false}
      aria-label="Project architecture"
    >
      <Background gap={24} size={1} color="#E3DFD9" />
    </ReactFlow>
  );
}

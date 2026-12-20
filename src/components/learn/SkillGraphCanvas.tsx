// React Flow canvas for the skill graph. Loaded lazily from SkillMap, so @xyflow/react and its CSS
// ship only to people who open the graph view. Layout comes from src/lib/learn/graph.ts.
import { memo, useMemo } from "react";
import { Background, Controls, Handle, MarkerType, Position, ReactFlow, type Edge, type Node, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { statusLabel } from "@/lib/learn/engine";
import type { GraphEdge, GraphNode } from "@/lib/learn/graph";
import { StatusMark, cx } from "./ui";

const kindLabel: Record<GraphNode["kind"], string> = {
  concept: "Concept",
  technology: "Technology",
  skill: "Skill",
  challenge: "Challenge",
  milestone: "Milestone",
};

type Data = { n: GraphNode; selected: boolean; onOpen: (id: string) => void };

const SkillNodeView = memo(function SkillNodeView({ data: { n: data, selected, onOpen } }: NodeProps<Node<Data>>) {
  const milestone = data.kind === "milestone";
  return (
    <>
      <Handle type="target" position={Position.Left} className="!size-1.5 !min-h-0 !min-w-0 !border-0 !bg-transparent" />
      <button
        type="button"
        onClick={() => onOpen(data.id)}
        aria-label={`${data.title}. ${kindLabel[data.kind]}. ${statusLabel[data.status]}.`}
        aria-pressed={selected}
        className={cx(
          "nodrag flex w-[230px] items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-[border-color,opacity] duration-200",
          milestone ? "bg-char text-white" : "bg-card text-ink",
          selected ? "border-ink ring-2 ring-ink ring-offset-2 ring-offset-paper" : milestone ? "border-char" : data.status === "outline" ? "border-dashed border-ink/35" : "border-line hover:border-ink/50",
          !data.inCampaign && "opacity-55",
        )}
      >
        <span className={cx("mt-0.5", milestone && "[&>span]:border-white [&>span]:bg-transparent")}>
          <StatusMark status={data.status} size={16} />
        </span>
        <span className="min-w-0">
          <span className={cx("block text-[0.7rem] uppercase tracking-[0.06em]", milestone ? "text-white/70" : "text-ink-70")}>
            {kindLabel[data.kind]} · {statusLabel[data.status]}
          </span>
          <span className="block text-[0.9rem] font-semibold leading-snug">{data.title}</span>
        </span>
      </button>
      <Handle type="source" position={Position.Right} className="!size-1.5 !min-h-0 !min-w-0 !border-0 !bg-transparent" />
    </>
  );
});

const nodeTypes = { skill: SkillNodeView };

export default function SkillGraphCanvas({
  nodes,
  edges,
  selected,
  onOpen,
}: {
  nodes: GraphNode[];
  edges: GraphEdge[];
  selected?: string;
  onOpen: (id: string) => void;
}) {
  const rfNodes = useMemo<Node<Data>[]>(
    () =>
      nodes.map((n) => ({
        id: n.id,
        type: "skill",
        position: { x: n.x, y: n.y },
        data: { n, selected: n.id === selected, onOpen },
        draggable: false,
        selectable: false,
        focusable: false,
      })),
    [nodes, selected, onOpen],
  );
  const rfEdges = useMemo<Edge[]>(
    () =>
      edges.map((e) => ({
        id: e.id,
        source: e.from,
        target: e.to,
        type: "smoothstep",
        focusable: false,
        selectable: false,
        style:
          e.kind === "related"
            ? { stroke: "#C9C4BC", strokeDasharray: "4 4", strokeWidth: 1.25 }
            : e.kind === "milestone"
              ? { stroke: "#17161A", strokeWidth: 1.5 }
              : { stroke: "#8E8A93", strokeWidth: 1.25 },
        markerEnd: e.kind === "related" ? undefined : { type: MarkerType.ArrowClosed, width: 14, height: 14, color: e.kind === "milestone" ? "#17161A" : "#8E8A93" },
      })),
    [edges],
  );

  return (
    <ReactFlow
      nodes={rfNodes}
      edges={rfEdges}
      nodeTypes={nodeTypes}
      // Open at a readable zoom on the start of the campaign; the fit button shows the whole graph.
      defaultViewport={{ x: 24, y: 24, zoom: 0.85 }}
      fitViewOptions={{ padding: 0.08 }}
      minZoom={0.3}
      maxZoom={1.6}
      nodesDraggable={false}
      nodesConnectable={false}
      elementsSelectable={false}
      proOptions={{ hideAttribution: false }}
      aria-label="Skill graph"
    >
      <Background gap={24} size={1} color="#E3DFD9" />
      <Controls showInteractive={false} position="bottom-right" />
    </ReactFlow>
  );
}

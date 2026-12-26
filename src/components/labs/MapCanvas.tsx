// React Flow canvas for the ecosystem map. Loaded lazily by EcosystemMap, so @xyflow/react and its
// CSS only reach people who scroll to the map on a tablet or larger.
import { memo, useCallback, useEffect, useMemo, useRef, type CSSProperties } from "react";
import { BaseEdge, Controls, Handle, Position, ReactFlow, ReactFlowProvider, ViewportPortal, useReactFlow, type Edge, type EdgeProps, type Node, type NodeProps } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { Area, Engine, Relation } from "@/lib/showcase/schema";
import { STATUS_LABEL } from "@/lib/showcase/labels";
import { BOX, CORE, MAP, linksOf, relationKey, relationPaths, shortName } from "@/lib/showcase/map";
import { Dial, Rings, strokeOf } from "./MapStill";
import { StatusMark } from "./Status";
import { cn } from "cn";

type Look = "on" | "off" | "plain";
type EngineData = { engine: Engine; selected: boolean; look: Look; onSelect: (id: string) => void };
type LinkData = { line: string; heads: string; dash?: string; look: Look };

const hidden = "!pointer-events-none !top-1/2 !left-1/2 !size-px !min-h-0 !min-w-0 !border-0 !bg-transparent";

const EngineNode = memo(function EngineNode({ data: { engine, selected, look, onSelect } }: NodeProps<Node<EngineData>>) {
  const core = engine.id === CORE.id;
  return (
    <>
      <Handle type="target" position={Position.Top} className={hidden} />
      <button
        type="button"
        aria-pressed={selected}
        onClick={() => onSelect(engine.id)}
        style={core ? { width: CORE.radius * 2, height: CORE.radius * 2 } : { width: BOX.width, height: BOX.height }}
        className={cn(
          "nodrag flex cursor-pointer flex-col justify-center transition-[opacity,box-shadow,border-color] duration-200 motion-reduce:transition-none",
          core ? "relative isolate items-center rounded-full text-white" : "items-start border-[1.25px] border-white/45 bg-char-800 px-[13px] text-left text-white hover:border-white",
          engine.status === "planned" && "border-dashed",
          selected && (core ? "shadow-[0_0_0_4px_#161419,0_0_0_6px_#F2616B]" : "border-solid border-brand-300 shadow-[inset_0_0_0_1px_#F2616B]"),
          look === "off" && "opacity-50 hover:opacity-100 focus-visible:opacity-100",
        )}
      >
        {core && (
          <svg viewBox="-58 -58 116 116" aria-hidden="true" className="absolute inset-0 -z-10 size-full">
            <Dial />
          </svg>
        )}
        <span className={cn("font-heading leading-tight font-extrabold tracking-[-0.01em]", core ? "text-[25px]" : "text-[17px]")}>{shortName(engine)}</span>
        <span className={cn("mt-[2px] inline-flex items-center gap-[6px] text-[13.5px] leading-tight", "text-white/72")}>
          <StatusMark status={engine.status} />
          {STATUS_LABEL[engine.status]}
        </span>
      </button>
      <Handle type="source" position={Position.Top} className={hidden} />
    </>
  );
});

function LinkEdge({ id, data }: EdgeProps<Edge<LinkData>>) {
  if (!data) return null;
  const on = data.look === "on";
  const style = {
    stroke: on ? "#F2616B" : "#A9A5AE",
    strokeWidth: on ? 2.25 : 1.4,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    opacity: data.look === "off" ? 0.22 : 1,
    fill: "none",
    transition: "opacity 200ms, stroke 200ms",
  };
  return (
    <>
      <BaseEdge id={id} path={data.line} interactionWidth={0} style={{ ...style, strokeDasharray: data.dash }} />
      <path d={data.heads} style={style} />
    </>
  );
}

const nodeTypes = { engine: EngineNode };
const edgeTypes = { link: LinkEdge };

interface Props {
  engines: Engine[];
  relations: Relation[];
  selected: string;
  area: Area | "all";
  onSelect: (id: string) => void;
}

function Canvas({ engines, relations, selected, area, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const flow = useReactFlow();
  const fit = useCallback(() => {
    const width = box.current?.clientWidth;
    if (width) void flow.setViewport({ x: 0, y: 0, zoom: width / MAP.width });
  }, [flow]);
  useEffect(() => {
    if (!box.current) return;
    const watch = new ResizeObserver(fit);
    watch.observe(box.current);
    return () => watch.disconnect();
  }, [fit]);

  const near = useMemo(() => new Set(linksOf(selected, relations).flatMap((r) => [r.from, r.to])), [selected, relations]);
  const nodes = useMemo<Node<EngineData>[]>(
    () =>
      engines.map((engine) => {
        const isSelected = engine.id === selected;
        // A filter narrows by area. Without one, the selected engine's neighbors stay lit.
        const lit = isSelected || (area === "all" ? near.has(engine.id) : engine.areas.includes(area));
        const size = engine.id === CORE.id ? { width: CORE.radius * 2, height: CORE.radius * 2 } : BOX;
        return {
          id: engine.id,
          type: "engine",
          position: { x: engine.at.x - size.width / 2, y: engine.at.y - size.height / 2 },
          ...size,
          data: { engine, selected: isSelected, look: lit ? "on" : "off", onSelect },
          draggable: false,
          selectable: false,
          focusable: false,
        };
      }),
    [engines, selected, area, near, onSelect],
  );
  const edges = useMemo<Edge<LinkData>[]>(() => {
    const at = new Map(engines.map((e) => [e.id, e]));
    const inArea = (id: string) => area === "all" || at.get(id)!.areas.includes(area);
    return relations.map((r) => {
      const touches = r.from === selected || r.to === selected;
      const look: Look = touches ? "on" : area !== "all" && inArea(r.from) && inArea(r.to) ? "plain" : "off";
      return {
        id: relationKey(r),
        source: r.from,
        target: r.to,
        type: "link",
        focusable: false,
        selectable: false,
        zIndex: touches ? 1 : 0,
        data: { ...relationPaths(at.get(r.from)!, at.get(r.to)!, r), dash: strokeOf(r.status), look },
      };
    });
  }, [engines, relations, selected, area]);

  return (
    <div ref={box} className="h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onInit={fit}
        style={{ "--xy-attribution-background-color": "transparent" } as CSSProperties}
        minZoom={0.4}
        maxZoom={2}
        translateExtent={[[-60, -60], [MAP.width + 60, MAP.height + 60]]}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        // A finger scrolls the page; a mouse can drag the map. The wheel always scrolls the page.
        panOnDrag={window.matchMedia("(hover: hover)").matches}
        zoomOnScroll={false}
        zoomOnDoubleClick={false}
        preventScrolling={false}
        aria-label="Map of Red Oak's systems. Use Tab to move between them and Enter to read about one."
      >
        <ViewportPortal>
          <svg width={MAP.width} height={MAP.height} aria-hidden="true" className="pointer-events-none absolute top-0 left-0 -z-10 overflow-visible">
            <Rings />
          </svg>
        </ViewportPortal>
        <Controls showInteractive={false} position="bottom-right" onFitView={fit} fitViewOptions={{ padding: 0 }} />
      </ReactFlow>
    </div>
  );
}

export default function MapCanvas(props: Props) {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}

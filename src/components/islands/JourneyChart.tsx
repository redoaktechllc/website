// /education hero chart (owner, 2026-12-15: "a clean shadcn chart, start with a red line").
// Topics covered so far at each stop of the AI Journey, counted from src/lib/education.ts (real
// data, passed in by the page). One series, so no legend; the level list under it is the table view.
// Hydrated on visible for the hover tooltip; the box keeps its size before hydration (no layout shift).
import { Area, AreaChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

const config = {
  topics: { label: "Topics covered", color: "#D81E2C" },
} satisfies ChartConfig;

export default function JourneyChart({ data }: { data: { stop: string; topics: number }[] }) {
  const last = data.length - 1;
  return (
    <ChartContainer config={config} className="aspect-[16/8] w-full" aria-label="Topics covered across the AI Journey">
      <AreaChart data={data} margin={{ top: 22, right: 22, bottom: 0, left: 22 }} accessibilityLayer>
        <defs>
          <linearGradient id="journey-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--color-topics)" stopOpacity={0.18} />
            <stop offset="100%" stopColor="var(--color-topics)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--color-line)" />
        <XAxis dataKey="stop" tickLine={false} axisLine={false} tickMargin={8} interval={0} fontSize={12} />
        <YAxis hide domain={[0, 20]} />
        <ChartTooltip
          cursor={{ stroke: "var(--color-line)" }}
          content={
            <ChartTooltipContent
              indicator="line"
              formatter={(v, _n, item) => (
                <div className="flex items-stretch gap-2">
                  <span className="w-[2px] shrink-0 rounded-full bg-[var(--color-topics)]" />
                  <div className="grid gap-0.5">
                    <span className="font-medium text-foreground">{String(item?.payload?.stop ?? "")}</span>
                    <span className="text-muted-foreground">
                      Topics covered <span className="ml-1 font-medium tabular-nums text-foreground">{String(v)}</span>
                    </span>
                  </div>
                </div>
              )}
            />
          }
        />
        <Area
          dataKey="topics"
          type="monotone"
          stroke="var(--color-topics)"
          strokeWidth={2}
          fill="url(#journey-fill)"
          dot={{ r: 4, fill: "#fff", stroke: "var(--color-topics)", strokeWidth: 2 }}
          activeDot={{ r: 5, fill: "var(--color-topics)", stroke: "#fff", strokeWidth: 2 }}
          isAnimationActive={false}
        >
          <LabelList
            dataKey="topics"
            content={({ x, y, index }) =>
              index === last ? (
                <text x={Number(x) + 6} y={Number(y) - 12} textAnchor="end" className="fill-foreground" fontSize={12} fontWeight={600}>
                  {data[last].topics} topics
                </text>
              ) : null
            }
          />
        </Area>
      </AreaChart>
    </ChartContainer>
  );
}

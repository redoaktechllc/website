// The infrastructure exhibit: the isometric drawing and its numbered key. Everything is readable
// without JavaScript; choosing a number lights up that machine and what it's connected to.
import { useState } from "react";
import type { Flow, Station } from "@/lib/showcase/schema";
import InfraDrawing from "./InfraDrawing";
import { cn } from "cn";

const PLACES = [
  { id: "ours", name: "Ours" },
  { id: "cloud", name: "Hosted" },
] as const;

export default function InfraBlueprint({ stations, flows }: { stations: Station[]; flows: Flow[] }) {
  const [active, setActive] = useState<string>();
  const name = (id: string) => stations.find((s) => s.id === id)!.name;
  return (
    <div>
      <div className="mx-auto max-w-[66rem]">
        <InfraDrawing stations={stations} flows={flows} active={active} />
      </div>
      <div className="mt-[55px] grid gap-x-[55px] gap-y-[34px] lg:grid-cols-[1.618fr_1fr]">
        {PLACES.map((place) => (
          <div key={place.id}>
            <h3 className="font-heading text-[1.3125rem] font-extrabold">{place.name}</h3>
            <ol className={cn("mt-[13px] grid gap-x-[34px]", place.id === "ours" && "sm:grid-cols-2")}>
              {stations.map((s, i) => {
                if (s.place !== place.id) return null;
                const on = active === s.id;
                const mine = flows.filter((f) => f.from === s.id || f.to === s.id);
                return (
                  <li key={s.id} className="border-t border-white/20">
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setActive(on ? undefined : s.id)}
                      className="grid w-full cursor-pointer grid-cols-[2rem_1fr] py-[13px] text-left"
                    >
                      <span className={cn("font-heading font-extrabold tabular-nums", on ? "text-brand-300" : "text-white/60")}>{i + 1}</span>
                      <span>
                        <span className="font-heading font-bold">
                          {s.name}
                          {s.status !== "working" && <span className="ml-[8px] font-sans text-sm font-normal text-white/65">In progress</span>}
                        </span>
                        <span className="mt-[3px] block text-[0.95rem] text-pretty text-white/72">{s.says}</span>
                      </span>
                    </button>
                    {on && mine.length > 0 && (
                      <ul className="mb-[13px] ml-[2rem] space-y-[5px] border-l-2 border-brand-300 pl-[13px] text-sm text-white/85">
                        {mine.map((f) => (
                          <li key={f.from + f.to}>
                            <span className="font-medium">{name(f.from === s.id ? f.to : f.from)}:</span> {f.says}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}

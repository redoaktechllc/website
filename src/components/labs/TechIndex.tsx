// The technology index: each layer is a row of names; choosing one opens its reason underneath.
// The server renders every entry's text in the plain list below (see labs.astro), so this island
// only adds the browsing.
import { useState } from "react";
import type { Layer, Technology } from "@/lib/showcase/schema";
import Status, { StatusMark } from "./Status";
import { cn } from "cn";

interface Props {
  layers: Layer[];
  technologies: Technology[];
  /** Engine names by id. */
  engineNames: Record<string, string>;
}

export default function TechIndex({ layers, technologies, engineNames }: Props) {
  const [picked, setPicked] = useState<string | undefined>("langgraph");
  const [engine, setEngine] = useState("all");
  const used = Object.entries(engineNames).filter(([id]) => technologies.some((t) => t.engines.includes(id)));
  return (
    <div>
      <label className="flex flex-col gap-[5px] text-sm font-medium sm:flex-row sm:items-center sm:gap-[13px]">
        Show what's used in
        <select
          value={engine}
          onChange={(e) => {
            setEngine(e.target.value);
            setPicked(undefined);
          }}
          className="h-11 rounded-lg border border-ink/25 bg-white px-[13px] text-[1rem] font-normal text-ink hover:border-ink sm:w-[17rem]"
        >
          <option value="all">Every system</option>
          {used.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <div className="mt-[21px] border-t-2 border-ink">
        {layers.map((layer) => {
          const items = technologies.filter((t) => t.layer === layer.id);
          const open = items.find((t) => t.id === picked);
          return (
            <section key={layer.id} aria-label={layer.name} className="grid gap-x-[34px] gap-y-[8px] border-b border-ink/20 py-[21px] md:grid-cols-[1fr_3.236fr]">
              <h3 className="pt-[8px] text-[0.95rem] text-ink-70">{layer.name}</h3>
              <div>
                <ul className="flex flex-wrap gap-x-[21px] gap-y-[3px] md:gap-x-[34px]">
                  {items.map((t) => {
                    const on = t.id === picked;
                    const off = engine !== "all" && !t.engines.includes(engine);
                    return (
                      <li key={t.id}>
                        <button
                          type="button"
                          aria-expanded={on}
                          aria-controls={on ? `tech-${layer.id}` : undefined}
                          onClick={() => setPicked(on ? undefined : t.id)}
                          className={cn(
                            "inline-flex min-h-11 cursor-pointer items-center gap-[8px] font-heading text-[1.1875rem] font-extrabold tracking-[-0.01em] decoration-2 underline-offset-[7px] transition-[color,opacity] duration-200 hover:underline md:text-[1.4375rem]",
                            on ? "text-brand-ink underline" : "text-ink",
                            off && "opacity-25",
                          )}
                        >
                          {t.name}
                          {t.status !== "working" && <StatusMark status={t.status} className="size-[0.6em]" />}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {open && (
                  <div id={`tech-${layer.id}`} className="mt-[13px] mb-[8px] grid gap-x-[34px] gap-y-[13px] border-l-2 border-brand pl-[17px] sm:grid-cols-2">
                    <div>
                      <h4 className="font-heading text-[0.95rem] font-bold">Why {open.name}</h4>
                      <p className="mt-[3px] text-pretty text-ink-70">{open.why}</p>
                    </div>
                    <div>
                      <h4 className="font-heading text-[0.95rem] font-bold">What it solves here</h4>
                      <p className="mt-[3px] text-pretty text-ink-70">{open.solves}</p>
                    </div>
                    <p className="flex flex-wrap items-center gap-x-[13px] text-sm text-ink-70 sm:col-span-2">
                      <Status status={open.status} />
                      <span>Part of {open.engines.map((id) => engineNames[id]).join(", ")}</span>
                    </p>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

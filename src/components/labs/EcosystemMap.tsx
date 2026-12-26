// "The map": every Red Oak system and how the systems depend on each other.
// Tablet and up: the React Flow canvas with a panel beside it. Phones: a list, and a sheet for details.
// The server renders the still drawing and the list, so the exhibit reads without JavaScript.
import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import type { Area, Engine, Relation } from "@/lib/showcase/schema";
import { AREA_LABEL } from "@/lib/showcase/labels";
import { linksOf, relationKey, shortName } from "@/lib/showcase/map";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import MapStill from "./MapStill";
import Status, { StatusMark } from "./Status";
import { cn } from "cn";

const MapCanvas = lazy(() => import("./MapCanvas"));

interface Props {
  engines: Engine[];
  relations: Relation[];
  /** Technology names per engine id. */
  builtWith: Record<string, string[]>;
}

const FILTERS: (Area | "all")[] = ["all", "infrastructure", "intelligence", "business", "education"];

function Details({ engine, engines, relations, builtWith, onSelect }: { engine: Engine; engines: Engine[]; relations: Relation[]; builtWith: string[]; onSelect: (id: string) => void }) {
  const links = linksOf(engine.id, relations);
  const heading = "font-heading text-[0.95rem] font-bold";
  return (
    <div className="space-y-[21px]">
      <div>
        <Status status={engine.status} className="text-ink-70" />
        <p className="mt-[8px] text-pretty">{engine.purpose}</p>
      </div>
      {engine.today.length > 0 && (
        <div>
          <h4 className={heading}>Works today</h4>
          <ul className="mt-[5px] space-y-[3px] text-[0.95rem] text-ink-70">{engine.today.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      )}
      {engine.next.length > 0 && (
        <div>
          <h4 className={heading}>Still to come</h4>
          <ul className="mt-[5px] space-y-[3px] text-[0.95rem] text-ink-70">{engine.next.map((t) => <li key={t}>{t}</li>)}</ul>
        </div>
      )}
      <div>
        <h4 className={heading}>Connections</h4>
        <ul className="mt-[5px] border-t border-ink/15">
          {links.map((r) => {
            const other = engines.find((e) => e.id === (r.from === engine.id ? r.to : r.from))!;
            return (
              <li key={relationKey(r)} className="border-b border-ink/15">
                <button type="button" onClick={() => onSelect(other.id)} className="group w-full cursor-pointer py-[8px] text-left">
                  <span className="flex items-center gap-[7px] font-medium underline decoration-ink/30 underline-offset-4 group-hover:decoration-ink">
                    <StatusMark status={r.status} className="text-ink-70" />
                    {shortName(other)}
                  </span>
                  <span className="mt-[2px] block text-sm text-pretty text-ink-70">{r.says}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {builtWith.length > 0 && (
        <div>
          <h4 className={heading}>Built with</h4>
          <p className="mt-[5px] text-[0.95rem] text-ink-70">{builtWith.join(", ")}</p>
        </div>
      )}
    </div>
  );
}

export default function EcosystemMap({ engines, relations, builtWith }: Props) {
  const [selected, setSelected] = useState("core");
  const [area, setArea] = useState<Area | "all">("all");
  const [wide, setWide] = useState(false);
  const [open, setOpen] = useState(false);
  const engine = engines.find((e) => e.id === selected)!;

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const sync = () => {
      setWide(mq.matches);
      if (mq.matches) setOpen(false);
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const pick = useCallback((id: string) => setSelected(id), []);
  // Filtering moves the selection into the area when the current system isn't part of it.
  const choose = (f: Area | "all") => {
    setArea(f);
    if (f !== "all" && !engine.areas.includes(f)) setSelected(engines.find((e) => e.areas.includes(f))!.id);
  };
  const still = <MapStill engines={engines} relations={relations} className="h-full w-full" />;
  const details = <Details engine={engine} engines={engines} relations={relations} builtWith={builtWith[selected] ?? []} onSelect={pick} />;

  return (
    <div>
      <div role="group" aria-label="Show systems by area" className="hidden flex-wrap gap-[8px] [.js_&]:flex">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={area === f}
            onClick={() => choose(f)}
            className={cn(
              "min-h-11 cursor-pointer rounded-lg border px-[13px] text-[0.95rem] font-medium transition-colors duration-200",
              area === f ? "border-ink bg-ink text-white" : "border-ink/25 bg-white text-ink hover:border-ink",
            )}
          >
            {f === "all" ? "Everything" : AREA_LABEL[f]}
          </button>
        ))}
      </div>

      <div className="mt-[21px] hidden gap-[34px] md:grid xl:grid-cols-[1fr_19rem]">
        <div className="relative aspect-[960/760] w-full on-dark overflow-hidden bg-char">
          {wide ? (
            <Suspense fallback={still}>
              <MapCanvas engines={engines} relations={relations} selected={selected} area={area} onSelect={pick} />
            </Suspense>
          ) : (
            still
          )}
        </div>
        <section aria-label="About the selected system" className="border-t-2 border-ink pt-[13px] xl:max-h-[calc((100vw-10vw-21rem)*0.79)] xl:overflow-y-auto xl:pr-[8px]">
          <h3 aria-live="polite" className="font-heading text-[1.5rem] leading-tight font-extrabold">{engine.name}</h3>
          <div className="mt-[8px]">{details}</div>
        </section>
      </div>

      <ul className="mt-[21px] border-t border-ink/25 md:hidden">
        {engines
          .filter((e) => area === "all" || e.areas.includes(area))
          .map((e) => (
            <li key={e.id} className="border-b border-ink/15">
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => {
                  setSelected(e.id);
                  setOpen(true);
                }}
                className="grid w-full cursor-pointer grid-cols-[1fr_auto] items-baseline gap-x-[13px] py-[13px] text-left"
              >
                <span className="font-heading text-[1.125rem] font-extrabold">{shortName(e)}</span>
                <Status status={e.status} className="text-ink-70" />
              </button>
            </li>
          ))}
      </ul>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="md:hidden">
          <SheetTitle className="pr-[55px]">{engine.name}</SheetTitle>
          <div className="mt-[8px]">{details}</div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

// "Follow the workflow": four worked examples a visitor can play or step through. A demonstration
// built from src/data/showcase/workflows.json. It never contacts Core or any other system.
import { useEffect, useId, useRef, useState } from "react";
import type { Workflow } from "@/lib/showcase/schema";
import { STATUS_LABEL } from "@/lib/showcase/labels";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { StatusMark } from "./Status";
import { cn } from "cn";

const SECONDS = 4.5;
const control =
  "inline-flex min-h-11 cursor-pointer items-center justify-center rounded-lg border px-[17px] text-[0.95rem] font-medium transition-colors duration-200 disabled:cursor-default disabled:opacity-40";

function Player({ flow }: { flow: Workflow }) {
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const label = useId();
  const last = flow.steps.length - 1;
  const now = flow.steps[step];

  useEffect(() => {
    if (!playing) return;
    if (step >= last) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setStep((s) => Math.min(s + 1, last)), SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [playing, step, last]);

  // Pause when the exhibit scrolls away.
  useEffect(() => {
    if (!playing || !box.current) return;
    const io = new IntersectionObserver(([e]) => !e.isIntersecting && setPlaying(false));
    io.observe(box.current);
    return () => io.disconnect();
  }, [playing]);

  const go = (to: number) => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(last, to)));
  };

  return (
    <div ref={box}>
      <p className="max-w-[60ch] text-pretty text-ink-70">
        {flow.intro} {flow.honest}
      </p>

      <ol
        aria-label={`Steps: ${flow.name}`}
        className="mt-[34px] grid lg:grid-cols-[repeat(var(--steps),minmax(0,1fr))]"
        style={{ "--steps": flow.steps.length } as React.CSSProperties}
      >
        {flow.steps.map((s, i) => {
          const done = i < step;
          const on = i === step;
          return (
            <li key={s.name} className="relative">
              {i < last && (
                <span aria-hidden="true" className="absolute top-[33px] bottom-[-11px] left-[21px] w-[2px] bg-ink/15 lg:top-[21px] lg:right-0 lg:bottom-auto lg:left-[42px] lg:h-[2px] lg:w-auto">
                  <span
                    className={cn(
                      "block h-full w-full origin-top bg-brand transition-transform duration-500 ease-[var(--ease-out)] motion-reduce:transition-none lg:origin-left",
                      done ? "scale-100" : "scale-y-0 lg:scale-x-0 lg:scale-y-100",
                    )}
                  />
                </span>
              )}
              <button
                type="button"
                aria-current={on ? "step" : undefined}
                onClick={() => go(i)}
                className="group flex w-full cursor-pointer items-center gap-[13px] py-[5px] text-left lg:block lg:py-0 lg:pr-[13px]"
              >
                <span
                  className={cn(
                    "relative z-10 flex size-[43px] shrink-0 items-center justify-center border-2 bg-paper font-heading font-extrabold tabular-nums transition-colors duration-200",
                    s.who === "Founder" || s.who === "Learner" ? "rounded-full" : "rounded-none",
                    on ? "border-brand bg-brand text-white" : done ? "border-brand text-ink" : "border-ink/30 text-ink-70 group-hover:border-ink",
                    s.status !== "working" && !on && "border-dashed",
                  )}
                >
                  {i + 1}
                </span>
                <span className="lg:mt-[13px] lg:block">
                  <span className={cn("block font-heading leading-tight font-bold", on ? "text-ink" : "text-ink-70")}>{s.name}</span>
                  <span className="mt-[2px] block text-sm text-ink-70">{s.who}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="mt-[34px] grid gap-[21px] border-t-2 border-ink pt-[21px] md:grid-cols-[1fr_auto] md:items-start">
        <div aria-live={playing ? "off" : "polite"} aria-labelledby={label} className="min-h-[9.5rem] md:min-h-[7.5rem]">
          <h3 id={label} className="font-heading text-[1.5rem] leading-tight font-extrabold">{now.name}</h3>
          <p className="mt-[8px] max-w-[52ch] text-[1.125rem] leading-[1.618] text-pretty">{now.says}</p>
          {now.status !== "working" && (
            <p className="mt-[8px] inline-flex items-center gap-[7px] text-sm font-medium text-ink-70">
              <StatusMark status={now.status} />
              {STATUS_LABEL[now.status]}
            </p>
          )}
        </div>
        <div role="group" aria-label="Playback" className="flex flex-wrap gap-[8px]">
          <button
            type="button"
            onClick={() => {
              if (!playing && step >= last) setStep(0);
              setPlaying(!playing);
            }}
            className={cn(control, "min-w-[5.5rem] border-ink bg-ink text-white hover:bg-[#2C2A32]")}
          >
            {playing ? "Pause" : "Play"}
          </button>
          <button type="button" onClick={() => go(step - 1)} disabled={step === 0} className={cn(control, "border-ink/25 bg-white not-disabled:hover:border-ink")}>Back</button>
          <button type="button" onClick={() => go(step + 1)} disabled={step === last} className={cn(control, "border-ink/25 bg-white not-disabled:hover:border-ink")}>Next</button>
          <button type="button" onClick={() => go(0)} disabled={step === 0 && !playing} className={cn(control, "border-ink/25 bg-white not-disabled:hover:border-ink")}>Reset</button>
        </div>
      </div>
    </div>
  );
}

export default function WorkflowPlayer({ workflows }: { workflows: Workflow[] }) {
  return (
    <Tabs defaultValue={workflows[0].id} className="gap-[21px]">
      <TabsList className="grid grid-cols-2 md:inline-flex md:w-auto md:self-start">
        {workflows.map((w) => (
          <TabsTrigger key={w.id} value={w.id} className="min-h-11 md:px-[21px]">{w.name}</TabsTrigger>
        ))}
      </TabsList>
      {workflows.map((w) => (
        <TabsContent key={w.id} value={w.id}>
          <Player flow={w} />
        </TabsContent>
      ))}
    </Tabs>
  );
}

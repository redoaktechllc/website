// Small shared pieces for the Learning Engine views. Tokens only: ink, paper, line, brand.
import type { ReactNode } from "react";
import { Check, Lock } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { statusLabel, tierLabel, type MasteryTier, type NodeStatus } from "@/lib/learn/engine";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export const primaryCta = buttonVariants({ variant: "default", size: "xl" });
export const secondaryCta = buttonVariants({ variant: "outline", size: "xl" }) + " bg-card";
export const quietButton = buttonVariants({ variant: "outline", size: "lg" }) + " h-11 px-4 bg-card";

export const link = "font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-ink";

/** Marks anything that isn't real yet. Every simulated result in the UI carries one. */
export function SimTag({ children = "Simulated", title }: { children?: ReactNode; title?: string }) {
  return (
    <span
      title={title}
      className="inline-flex h-6 items-center rounded-md border border-dashed border-ink/40 px-2 font-mono text-[0.7rem] uppercase tracking-[0.06em] text-ink-70"
    >
      {children}
    </span>
  );
}

export function Meter({ value, label, className }: { value: number; label: string; className?: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={cx("h-1.5 w-full overflow-hidden rounded-full bg-line", className)}
    >
      <div className="h-full rounded-full bg-ink transition-[width] duration-200 ease-(--ease-out) motion-reduce:transition-none" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Status mark for a node or milestone. Shape and text carry meaning; color never does alone. */
export function StatusMark({ status, size = 18 }: { status: NodeStatus; size?: number }) {
  const s = { width: size, height: size };
  const common = "inline-flex shrink-0 items-center justify-center rounded-full";
  switch (status) {
    case "done":
      return (
        <span className={cx(common, "bg-ink text-white")} style={s} aria-hidden="true">
          <Check className="size-[65%]" strokeWidth={3} />
        </span>
      );
    case "in-progress":
      return (
        <span className={cx(common, "border-2 border-ink")} style={s} aria-hidden="true">
          <span className="size-full rounded-full" style={{ background: "conic-gradient(var(--color-ink) 0 50%, transparent 50% 100%)" }} />
        </span>
      );
    case "review":
      return (
        <span className={cx(common, "border-2 border-ink")} style={s} aria-hidden="true">
          <span className="size-[35%] rounded-full bg-ink" />
        </span>
      );
    case "available":
      return <span className={cx(common, "border-2 border-ink bg-card")} style={s} aria-hidden="true" />;
    case "locked":
      return (
        <span className={cx(common, "border border-ink/30 text-ink-70")} style={s} aria-hidden="true">
          <Lock className="size-[55%]" />
        </span>
      );
    default:
      return <span className={cx(common, "border border-dashed border-ink/40")} style={s} aria-hidden="true" />;
  }
}

export function StatusText({ status }: { status: NodeStatus }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-ink-70">
      <StatusMark status={status} size={14} />
      {statusLabel[status]}
    </span>
  );
}

export function TierText({ tier }: { tier: MasteryTier }) {
  return <span className="text-sm text-ink-70">{tierLabel[tier]}</span>;
}

/** Difficulty as four ticks plus text, so it reads without color or counting. */
export function Difficulty({ level, label }: { level: number; label: string }) {
  return (
    <span className="inline-flex items-center gap-2 text-sm text-ink-70">
      <span className="inline-flex gap-0.5" aria-hidden="true">
        {[1, 2, 3, 4].map((i) => (
          <span key={i} className={cx("h-2.5 w-1 rounded-sm", i <= level ? "bg-ink" : "bg-line")} />
        ))}
      </span>
      {label}
    </span>
  );
}

export function PageHead({ kicker, title, children }: { kicker?: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-8 md:mb-10">
      {kicker && <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-ink-70">{kicker}</div>}
      <h1 className="font-heading text-h1 font-extrabold text-balance">{title}</h1>
      {children && <div className="mt-3 max-w-[65ch] text-lede text-pretty text-ink-70">{children}</div>}
    </header>
  );
}

export function SectionTitle({ children, aside, id }: { children: ReactNode; aside?: ReactNode; id?: string }) {
  return (
    <div className="mb-4 flex items-baseline justify-between gap-4 border-b border-line pb-3">
      <h2 id={id} className="font-heading text-h3 font-extrabold">
        {children}
      </h2>
      {aside}
    </div>
  );
}

/** Format an ISO date for display, in the learner's locale. */
export const fmtDate = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "";

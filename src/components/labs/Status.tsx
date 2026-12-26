// The one status mark used across /labs: a filled, half-filled or dashed ring, always with its word.
// Shape carries the meaning, so it reads the same without color.
import type { Status as S } from "@/lib/showcase/schema";
import { STATUS_LABEL } from "@/lib/showcase/labels";
import { cn } from "cn";

export function StatusMark({ status, className }: { status: S; className?: string }) {
  return (
    <svg viewBox="0 0 12 12" aria-hidden="true" className={cn("size-[0.75em] shrink-0", className)}>
      <circle cx="6" cy="6" r="4.75" fill={status === "working" ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" strokeDasharray={status === "planned" ? "2.2 1.9" : undefined} />
      {status === "building" && <path d="M6 1.25a4.75 4.75 0 0 0 0 9.5z" fill="currentColor" />}
    </svg>
  );
}

export default function Status({ status, className }: { status: S; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-[7px] text-sm font-medium whitespace-nowrap", className)}>
      <StatusMark status={status} />
      {STATUS_LABEL[status]}
    </span>
  );
}

// One intake or follow-up question: native radios, checkboxes or a text box.
import { cx, inputClass } from "@/components/portal/ui";
import { ANSWER_MAX } from "@/lib/portal/intake";
import type { FollowUpQuestion } from "@/lib/portal/state";

type Value = string | string[] | undefined;
const choice = "flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border bg-card px-4 py-3 text-ink transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring/50";

/** labelledBy: the heading that already shows the question. Without it the question is printed. */
export default function Question({ q, value, onChange, labelledBy, describedBy }: {
  q: FollowUpQuestion; value: Value; onChange: (v: string | string[]) => void; labelledBy?: string; describedBy?: string;
}) {
  const id = labelledBy ?? `question-${q.key}`;
  const label = labelledBy ? null : <p id={id} className="mb-3 font-medium text-ink">{q.question}</p>;
  if (q.kind === "text")
    return (
      <div>
        {label}
        <textarea aria-labelledby={id} aria-describedby={describedBy} rows={4} maxLength={ANSWER_MAX} value={typeof value === "string" ? value : ""}
          onChange={(e) => onChange(e.target.value)} className={cx(inputClass, "h-auto min-h-32 py-3")} />
      </div>
    );
  const picked = Array.isArray(value) ? value : [];
  return (
    <div role={q.kind === "single" ? "radiogroup" : "group"} aria-labelledby={id} aria-describedby={describedBy}>
      {label}
      <div className="grid gap-2.5">
        {q.choices?.map((c) => {
          const on = q.kind === "single" ? value === c : picked.includes(c);
          return (
            <label key={c} className={cx(choice, on ? "border-ink" : "border-input hover:border-ink-70")}>
              <input type={q.kind === "single" ? "radio" : "checkbox"} name={q.key} checked={on} className="size-5 shrink-0 accent-brand outline-none"
                onChange={() => onChange(q.kind === "single" ? c : on ? picked.filter((p) => p !== c) : [...picked, c])} />
              {c}
            </label>
          );
        })}
      </div>
    </div>
  );
}

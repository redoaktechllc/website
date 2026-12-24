// Up to three questions from the learning plan, answered once (answer_follow_up()).
// TODO(copy): all wording. The questions themselves come from the plan the owner sent.
import { useState } from "react";
import Question from "@/components/portal/Question";
import { InlineError, cx, primaryCta } from "@/components/portal/ui";
import type { PortalError } from "@/lib/portal/errors";
import { answerFollowUp, cleanAnswers, type Answers } from "@/lib/portal/intake";
import type { FollowUpQuestion } from "@/lib/portal/state";
import { portalClient } from "@/lib/portal/supabase";

export default function FollowUp({ questions, onDone }: { questions: FollowUpQuestion[]; onDone: () => void }) {
  const [answers, setAnswers] = useState<Answers>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<PortalError | null>(null);
  const given = cleanAnswers(answers, questions);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const client = portalClient();
    if (!client) return;
    setBusy(true);
    const failed = await answerFollowUp(client, given);
    setBusy(false);
    setError(failed);
    if (!failed) onDone();
  }

  return (
    <section aria-labelledby="follow-up-title" className="mt-12 max-w-[40rem] border-t border-line pt-8">
      <h2 id="follow-up-title" className="font-heading text-h3 font-extrabold text-ink">A few more questions</h2>
      <p className="mt-2 text-pretty text-ink-70">Your answers help us adjust the order of your lessons. Skip any you like.</p>
      <form onSubmit={send} className="mt-6 grid gap-8">
        {questions.map((q) => <Question key={q.key} q={q} value={answers[q.key]} onChange={(v) => setAnswers({ ...answers, [q.key]: v })} />)}
        <div>
          <button type="submit" disabled={busy || !Object.keys(given).length} className={cx(primaryCta, "w-full sm:w-auto")}>{busy ? "Sending…" : "Send answers"}</button>
          {error && <InlineError error={error} />}
        </div>
      </form>
    </section>
  );
}

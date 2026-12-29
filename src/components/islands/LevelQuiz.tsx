import { useEffect, useRef, useState } from "react";
import { pageview } from "@vercel/analytics";
import { buttonVariants } from "@/components/ui/button";
import { bookHref, levelOf, levels, questions, tasks, worries, type Answers } from "@/lib/quiz";

// Four one-tap questions, then the result. See src/lib/quiz.ts. Nothing is sent anywhere: the only
// thing counted is that a quiz was finished (a page view of /quiz/result, since our Vercel plan
// counts page views but not custom events).
const quiet =
  "inline-flex min-h-11 items-center font-medium text-ink underline decoration-ink/30 underline-offset-4 transition-colors duration-200 hover:decoration-ink";

export default function LevelQuiz() {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Partial<Answers>>({});
  const [copied, setCopied] = useState<"prompt" | "link" | null>(null);
  const [failed, setFailed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  const counted = useRef(false);
  const done = step === questions.length;

  useEffect(() => {
    // Move keyboard and screen-reader users to the new question, but not on first load.
    if (moved.current) heading.current?.focus();
    if (done && !counted.current) {
      counted.current = true;
      pageview({ route: "/quiz/result", path: "/quiz/result" });
    }
  }, [step, done]);

  const go = (n: number) => {
    moved.current = true;
    setCopied(null);
    setFailed(false);
    setStep(n);
  };

  async function copy(what: "prompt" | "link", text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }

  async function share() {
    const url = `${location.origin}/quiz?utm_source=share&utm_medium=referral&utm_campaign=quiz`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "What's your AI level?", url });
      } catch {
        // They closed the share sheet.
      }
      return;
    }
    await copy("link", url);
  }

  if (!done) {
    const q = questions[step];
    return (
      <div className="rounded-[13px] border border-line bg-white p-[21px] lg:p-[34px]">
        <div className="flex min-h-11 items-center justify-between gap-[21px] text-sm text-ink-70">
          <p className="tabular-nums">Question {step + 1} of {questions.length}</p>
          {step > 0 && <button type="button" className={quiet} onClick={() => go(step - 1)}>Back</button>}
        </div>
        <h2 ref={heading} tabIndex={-1} id="quiz-q" className="mt-[8px] font-heading text-[1.625rem] leading-[1.15] font-extrabold tracking-[-0.02em] text-balance outline-none">
          {q.ask}
        </h2>
        <ul className="mt-[21px] grid gap-[8px]" aria-labelledby="quiz-q">
          {q.choices.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                aria-pressed={answers[q.key] === c.id}
                onClick={() => {
                  setAnswers({ ...answers, [q.key]: c.id });
                  go(step + 1);
                }}
                className="min-h-[55px] w-full rounded-lg border border-ink/20 px-[21px] py-[13px] text-left font-medium text-ink transition-colors duration-200 hover:border-ink hover:bg-paper aria-pressed:border-ink aria-pressed:bg-paper"
              >
                {c.label}
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const a = answers as Answers;
  const level = levelOf(a);
  const task = tasks[a.task];
  return (
    <div className="rounded-[13px] border border-line bg-white p-[21px] lg:p-[34px]">
      <p className="text-sm text-ink-70">Your AI level: {level.n} of {levels.length}</p>
      <h2 ref={heading} tabIndex={-1} className="mt-[5px] font-heading text-[2.25rem] leading-[1.05] font-black tracking-[-0.03em] outline-none">
        {level.name}
      </h2>
      <p className="mt-[13px] text-pretty text-ink-70">{level.text}</p>

      <h3 className="mt-[34px] font-heading text-[1.3125rem] font-extrabold">Try this today</h3>
      <p className="mt-[5px] text-pretty text-ink-70">Paste it into ChatGPT, Claude or Gemini and fill in the brackets. The free versions are fine.</p>
      <p className="mt-[13px] border-l-2 border-brand bg-paper p-[21px] text-[0.9375rem] leading-[1.6] text-pretty">{task.prompt}</p>
      <button type="button" className={quiet + " mt-[8px]"} onClick={() => copy("prompt", task.prompt)}>
        {copied === "prompt" ? "Copied" : "Copy the prompt"}
      </button>

      <h3 className="mt-[34px] border-t border-line pt-[34px] font-heading text-[1.3125rem] font-extrabold">Want to do it together?</h3>
      <p className="mt-[8px] text-pretty text-ink-70">{task.call}</p>
      <p className="mt-[8px] text-pretty text-ink-70">{worries[a.worry]}</p>
      <a href={bookHref(a.task, location.search)} data-primary-cta className={buttonVariants({ variant: "default", size: "xl" }) + " mt-[21px] w-full"}>
        Book my free 20 minutes
      </a>
      <p className="mt-[13px] text-sm text-ink-70">With Giancarlo, one on one. Free, no card.</p>

      <div className="mt-[21px] flex flex-wrap gap-x-[34px] border-t border-line pt-[13px]">
        <button type="button" className={quiet} onClick={share}>{copied === "link" ? "Link copied" : "Send the quiz to someone"}</button>
        <button type="button" className={quiet} onClick={() => { setAnswers({}); go(0); }}>Start over</button>
      </div>
      <p role="status" className="text-sm text-ink-70">{failed ? "Copying didn't work here. Select the text and copy it instead." : ""}</p>
    </div>
  );
}

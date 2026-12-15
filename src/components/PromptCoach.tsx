import { useEffect, useRef, useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { CoachExample, CoachPrompt, PartKind } from "@/lib/content"

// Hero card for the consumer homepage draft (owner pick 2026-12-14: "prompt gets better").
// Same card as PlaybookDemo, one new idea: it types what most people type, strikes it, then
// builds the better prompt one part at a time (Context → Limits → Format), lighting each legend
// item as it lands. That is what a coaching session does, shown in a few seconds, on any screen.
//
// Accessibility: the full before/after text is always in the DOM for screen readers and no-JS;
// the animated layer is aria-hidden. Reduced motion shows the finished state at once. The final
// height is reserved up front, so nothing below the card moves while it types.
//
// Rotation (owner, 2026-12-14): each tab holds three prompts and the card moves to the next one
// every 15 seconds. It pauses while the pointer or keyboard focus is on the card, the dots let a
// visitor pick one, and with reduced motion it never rotates on its own (WCAG 2.2.2).

interface Props {
  examples: CoachExample[]
  legend: Record<PartKind, string>
}

const CPS = 70 // characters per second, same as PlaybookDemo
const PAUSE_AFTER_VAGUE = 650
const PAUSE_BETWEEN_PARTS = 320
const ROTATE_MS = 15_000

const mark: Record<PartKind, string> = {
  Context: "decoration-ink/25",
  Limits: "decoration-ink/45",
  Format: "decoration-brand/70",
}
const dash: Record<PartKind, string> = {
  Context: "bg-ink/25",
  Limits: "bg-ink/45",
  Format: "bg-brand/70",
}

type Stage = { vague: number; struck: boolean; after: number }

function useSequence(example: CoachPrompt, key: string, run: boolean): Stage {
  const afterLen = example.parts.reduce((n, p) => n + p.text.length, 0)
  const done: Stage = { vague: example.vague.length, struck: true, after: afterLen }
  const [stage, setStage] = useState<Stage>(done)
  const raf = useRef(0)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (!run || reduce) {
      setStage(done)
      return
    }
    let cancelled = false
    const type = (len: number, onFrame: (n: number) => void, then: () => void) => {
      const start = performance.now()
      const tick = (t: number) => {
        if (cancelled) return
        const n = Math.min(len, Math.floor(((t - start) / 1000) * CPS))
        onFrame(n)
        if (n < len) raf.current = requestAnimationFrame(tick)
        else then()
      }
      raf.current = requestAnimationFrame(tick)
    }
    const wait = (ms: number, then: () => void) => {
      timer.current = window.setTimeout(() => !cancelled && then(), ms)
    }
    // Ends of each part in the "after" text, so we can pause between parts.
    const ends = example.parts.reduce<number[]>((a, p) => [...a, (a.at(-1) ?? 0) + p.text.length], [])
    const typeParts = (i: number, from: number) => {
      if (i >= ends.length) return
      const startAt = performance.now()
      const len = ends[i] - from
      const tick = (t: number) => {
        if (cancelled) return
        const n = Math.min(len, Math.floor(((t - startAt) / 1000) * CPS))
        setStage((s) => ({ ...s, after: from + n }))
        if (n < len) raf.current = requestAnimationFrame(tick)
        else wait(PAUSE_BETWEEN_PARTS, () => typeParts(i + 1, ends[i]))
      }
      raf.current = requestAnimationFrame(tick)
    }

    setStage({ vague: 0, struck: false, after: 0 })
    type(
      example.vague.length,
      (n) => setStage((s) => ({ ...s, vague: n })),
      () =>
        wait(PAUSE_AFTER_VAGUE, () => {
          setStage((s) => ({ ...s, struck: true }))
          wait(450, () => typeParts(0, 0))
        }),
    )
    return () => {
      cancelled = true
      cancelAnimationFrame(raf.current)
      window.clearTimeout(timer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, run])

  return stage
}

function Coached({
  example,
  id,
  run,
  legend,
  reserve,
}: {
  example: CoachPrompt
  id: string
  run: boolean
  legend: Record<PartKind, string>
  /** Every prompt in this tab, laid out invisibly so the card is as tall as the longest one. */
  reserve: CoachPrompt[]
}) {
  const { vague, struck, after } = useSequence(example, id, run)
  const afterFull = example.parts.map((p) => p.text).join("")
  const typingVague = vague < example.vague.length
  const typingAfter = struck && after < afterFull.length

  // Which part is landing right now (for the legend).
  let acc = 0
  const reached = example.parts.map((p) => {
    const start = acc
    acc += p.text.length
    return after > start
  })

  let left = after
  return (
    <>
      <p className="sr-only">
        What most people type: {example.vague}. A better prompt: {afterFull}
      </p>

      <div aria-hidden="true">
        <p className="text-xs font-medium text-ink-70">What most people type</p>
        <div className="mt-[8px] grid rounded-lg bg-paper px-[13px] py-[8px] lg:px-[21px] lg:py-[13px]">
          {reserve.map((r, i) => (
            <p key={i} className="invisible col-start-1 row-start-1 text-[1.0625rem] leading-[1.618]">
              {r.vague}
            </p>
          ))}
          <p
            className={`col-start-1 row-start-1 text-[1.0625rem] leading-[1.618] transition-colors duration-300 ${
              struck ? "text-ink-70 line-through decoration-brand decoration-2" : "text-ink"
            }`}
          >
            {example.vague.slice(0, vague)}
            {typingVague && <Caret />}
          </p>
        </div>

        <p className="mt-[21px] text-xs font-medium text-ink-70">After we work on it together</p>
        <div className="relative mt-[8px] grid rounded-lg bg-paper p-[13px] pl-[25px] lg:p-[21px] lg:pl-[34px]">
          <span aria-hidden="true" className="absolute top-[13px] bottom-[13px] left-[11px] w-[3px] rounded-full bg-brand lg:top-[21px] lg:bottom-[21px] lg:left-[17px]" />
          {reserve.map((r, i) => (
            <p key={i} className="invisible col-start-1 row-start-1 text-[1.0625rem] leading-[1.618]">
              {r.parts.map((p) => p.text).join("")}
            </p>
          ))}
          <p className="col-start-1 row-start-1 text-[1.0625rem] leading-[1.618] text-ink">
            {example.parts.map((p, i) => {
              const visible = p.text.slice(0, Math.max(0, left))
              left -= p.text.length
              return (
                <span key={i} className={`underline decoration-2 underline-offset-[5px] ${mark[p.kind]}`}>
                  {visible}
                </span>
              )
            })}
            {typingAfter && <Caret />}
          </p>
        </div>
      </div>

      <dl className="mt-[21px] grid grid-cols-3 gap-[13px]">
        {example.parts.map((p, i) => (
          <div key={p.kind} className={`transition-opacity duration-300 ${reached[i] ? "opacity-100" : "opacity-40"}`}>
            <dt className="flex items-center gap-[5px] text-sm font-semibold">
              <span aria-hidden="true" className={`h-[3px] w-[13px] rounded-full ${dash[p.kind]}`} />
              {p.kind}
            </dt>
            <dd className="mt-[3px] text-xs leading-[1.45] text-pretty text-ink-70">{legend[p.kind]}</dd>
          </div>
        ))}
      </dl>
    </>
  )
}

function Caret() {
  return <span className="ml-px inline-block h-[1.1em] w-[2px] translate-y-[3px] animate-pulse bg-ink" />
}

export default function PromptCoach({ examples, legend }: Props) {
  const [value, setValue] = useState(examples[0].id)
  const [mounted, setMounted] = useState(false)
  // Which of the three prompts each tab is showing.
  const [shown, setShown] = useState<Record<string, number>>({})
  const [paused, setPaused] = useState(false)
  // Bumped when a visitor picks a prompt, so the 15-second clock starts over.
  const [clock, setClock] = useState(0)
  useEffect(() => setMounted(true), [])

  const active = examples.find((e) => e.id === value) ?? examples[0]
  const index = shown[value] ?? 0

  useEffect(() => {
    if (!mounted || paused || active.prompts.length < 2) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const t = window.setInterval(() => {
      if (document.visibilityState !== "visible") return
      setShown((s) => ({ ...s, [value]: ((s[value] ?? 0) + 1) % active.prompts.length }))
    }, ROTATE_MS)
    return () => window.clearInterval(t)
  }, [mounted, paused, value, active.prompts.length, clock])

  return (
    <div
      className="relative rounded-[21px] border border-line bg-white p-[21px] shadow-[0_1px_2px_rgb(23_22_26/0.06),0_24px_60px_-24px_rgb(23_22_26/0.28)] lg:p-[34px]"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setPaused(false)
      }}
    >
      <div className="flex items-center justify-between gap-[13px]">
        <p className="font-heading text-[1.0625rem] font-bold">Watch a prompt get better</p>
        <div className="flex items-center" role="group" aria-label="Example prompts in this tab">
          <span className="mr-[5px] text-xs text-ink-70">Example</span>
          {active.prompts.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Example ${i + 1} of ${active.prompts.length}`}
              aria-pressed={i === index}
              onClick={() => {
                setShown((s) => ({ ...s, [value]: i }))
                setClock((c) => c + 1)
              }}
              className="group inline-flex size-6 items-center justify-center rounded-full"
            >
              <span
                aria-hidden="true"
                className={`block h-[8px] rounded-full transition-colors duration-300 ${
                  i === index ? "w-[8px] bg-brand" : "w-[8px] bg-ink/20 group-hover:bg-ink/45"
                }`}
              />
            </button>
          ))}
        </div>
      </div>

      <Tabs value={value} onValueChange={(v) => setValue(v as string)} className="mt-[21px] gap-[21px]">
        <TabsList aria-label="Example prompts">
          {examples.map((e) => (
            <TabsTrigger key={e.id} value={e.id}>
              {e.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {examples.map((e) => {
          const i = shown[e.id] ?? 0
          return (
            <TabsContent key={e.id} value={e.id}>
              {/* Plays in the open tab: on load, on a tab change and on every rotation. */}
              <Coached
                example={e.prompts[i]}
                id={`${e.id}-${i}`}
                reserve={e.prompts}
                legend={legend}
                run={mounted && e.id === value}
              />
            </TabsContent>
          )
        })}
      </Tabs>
    </div>
  )
}

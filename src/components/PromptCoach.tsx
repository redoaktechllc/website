import { useEffect, useRef, useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { CoachExample, PartKind } from "@/lib/content"

// Hero card for the consumer homepage draft (owner pick 2026-12-14: "prompt gets better").
// Same card as PlaybookDemo, one new idea: it types what most people type, strikes it, then
// builds the better prompt one part at a time (Context → Limits → Format), lighting each legend
// item as it lands. That is what a coaching session does, shown in a few seconds, on any screen.
//
// Accessibility: the full before/after text is always in the DOM for screen readers and no-JS;
// the animated layer is aria-hidden. Reduced motion shows the finished state at once. The final
// height is reserved up front, so nothing below the card moves while it types.

interface Props {
  examples: CoachExample[]
  legend: Record<PartKind, string>
}

const CPS = 70 // characters per second, same as PlaybookDemo
const PAUSE_AFTER_VAGUE = 650
const PAUSE_BETWEEN_PARTS = 320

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

function useSequence(example: CoachExample, run: boolean): Stage {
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
  }, [example.id, run])

  return stage
}

function Coached({ example, run, legend }: { example: CoachExample; run: boolean; legend: Record<PartKind, string> }) {
  const { vague, struck, after } = useSequence(example, run)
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
          <p className="invisible col-start-1 row-start-1 text-[1.0625rem] leading-[1.618]">{example.vague}</p>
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
        <div className="mt-[8px] grid rounded-lg bg-paper p-[13px] lg:p-[21px]">
          <p className="invisible col-start-1 row-start-1 text-[1.0625rem] leading-[1.618]">{afterFull}</p>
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
  const [interacted, setInteracted] = useState(false)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  return (
    <div className="relative rounded-[13px] border border-line bg-white p-[21px] shadow-soft lg:p-[34px]">
      <div className="flex items-baseline justify-between gap-[13px]">
        <p className="font-heading text-[1.0625rem] font-bold">Watch a prompt get better</p>
        <p className="text-xs text-ink-70">Example</p>
      </div>

      <Tabs
        value={value}
        onValueChange={(v) => {
          setValue(v as string)
          setInteracted(true)
        }}
        className="mt-[21px] gap-[21px]"
      >
        <TabsList aria-label="Example prompts">
          {examples.map((e) => (
            <TabsTrigger key={e.id} value={e.id}>
              {e.label}
            </TabsTrigger>
          ))}
        </TabsList>

        {examples.map((e) => (
          <TabsContent key={e.id} value={e.id}>
            {/* Play the first tab once on load, then every tab the visitor picks. */}
            <Coached example={e} legend={legend} run={mounted && (interacted || e.id === examples[0].id)} />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}

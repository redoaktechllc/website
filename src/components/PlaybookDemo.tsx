import { useEffect, useRef, useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { PlaybookExample } from "@/lib/content"

interface Props {
  examples: PlaybookExample[]
  legend: Record<string, string>
}

// Marks per prompt part: an underline weight, not a colour per part (one red per screen).
const mark: Record<string, string> = {
  Context: "decoration-ink/25",
  Limits: "decoration-ink/45",
  Format: "decoration-brand/70",
}

const CHARS_PER_SECOND = 70

/** Types the prompt in once per tab change. Full text is always in the DOM for screen readers and no-JS. */
function Prompt({ example, animate }: { example: PlaybookExample; animate: boolean }) {
  const full = example.parts.reduce((n, p) => n + p.text.length, 0)
  const [shown, setShown] = useState(full)
  const frame = useRef(0)

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    if (!animate || reduce) {
      setShown(full)
      return
    }
    setShown(0)
    const start = performance.now()
    const tick = (t: number) => {
      const n = Math.min(full, Math.floor(((t - start) / 1000) * CHARS_PER_SECOND))
      setShown(n)
      if (n < full) frame.current = requestAnimationFrame(tick)
    }
    frame.current = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame.current)
  }, [example.id, animate, full])

  let left = shown
  return (
    <div className="grid">
      {/* Reserves the final height so nothing below jumps while typing. */}
      <p className="invisible col-start-1 row-start-1 text-[1.0625rem] leading-[1.618]" aria-hidden="true">
        {example.parts.map((p) => p.text).join("")}
      </p>
      <p className="sr-only">{example.parts.map((p) => p.text).join("")}</p>
      <p className="col-start-1 row-start-1 text-[1.0625rem] leading-[1.618] text-ink" aria-hidden="true">
        {example.parts.map((p, i) => {
          const visible = p.text.slice(0, Math.max(0, left))
          left -= p.text.length
          return (
            <span key={i} className={`underline decoration-2 underline-offset-[5px] ${mark[p.kind]}`}>
              {visible}
            </span>
          )
        })}
        {shown < full && <span className="ml-px inline-block h-[1.1em] w-[2px] translate-y-[3px] animate-pulse bg-ink" />}
      </p>
    </div>
  )
}

export default function PlaybookDemo({ examples, legend }: Props) {
  const [value, setValue] = useState(examples[0].id)
  const [interacted, setInteracted] = useState(false)
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])

  return (
    <div className="relative rounded-[13px] border border-line bg-white p-[21px] shadow-soft lg:p-[34px]">
      <div className="flex items-baseline justify-between gap-[13px]">
        <p className="font-heading text-[1.0625rem] font-bold">A page from your playbook</p>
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
            <p className="text-xs font-medium text-ink-70">You type</p>
            <div className="mt-[8px] rounded-lg bg-paper p-[13px] lg:p-[21px]">
              {/* Animate the first tab once on load, then every tab the visitor picks. */}
              <Prompt example={e} animate={mounted && (interacted || e.id === examples[0].id)} />
            </div>

            <dl className="mt-[21px] grid grid-cols-3 gap-[13px]">
              {e.parts.map((p) => (
                <div key={p.kind}>
                  <dt className="flex items-center gap-[5px] text-sm font-semibold">
                    <span aria-hidden="true" className={`h-[3px] w-[13px] rounded-full ${p.kind === "Format" ? "bg-brand/70" : p.kind === "Limits" ? "bg-ink/45" : "bg-ink/25"}`} />
                    {p.kind}
                  </dt>
                  <dd className="mt-[3px] text-xs leading-[1.45] text-pretty text-ink-70">{legend[p.kind]}</dd>
                </div>
              ))}
            </dl>

            <a
              href={e.learnedIn.href}
              className="mt-[21px] flex min-h-11 items-center justify-between gap-[13px] border-t border-line pt-[13px] text-sm text-ink-70 transition-colors duration-200 hover:text-ink"
            >
              <span>
                You learn this in the <span className="font-semibold text-ink">{e.learnedIn.name}</span>
              </span>
              <span aria-hidden="true">&rarr;</span>
            </a>
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}

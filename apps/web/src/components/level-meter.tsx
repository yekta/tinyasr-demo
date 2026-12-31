import { cn } from "cn"
import { useEffect, useRef } from "react"

import { onMicLevel } from "@/lib/takes"

const BARS = 72
const QUIETEST_DB = -55

/** The last few seconds of microphone loudness, newest on the right. */
export function LevelMeter({ isOn }: { isOn: boolean }) {
  const root = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const levels = Array.from({ length: BARS }, () => 0)
    return onMicLevel((level) => {
      levels.shift()
      levels.push(Math.min(1, Math.max(0, 1 - (20 * Math.log10(level + 1e-6)) / QUIETEST_DB)))
      for (const [index, bar] of [...(root.current?.children ?? [])].entries()) {
        ;(bar as HTMLElement).style.transform = `scaleY(${Math.max(0.04, levels[index])})`
      }
    })
  }, [])

  return (
    <div ref={root} aria-hidden className={cn("flex h-16 items-center gap-px sm:gap-0.5", !isOn && "opacity-25")}>
      {Array.from({ length: BARS }, (_, index) => (
        <div key={index} className="h-full flex-1 bg-foreground" style={{ transform: "scaleY(0.04)" }} />
      ))}
    </div>
  )
}

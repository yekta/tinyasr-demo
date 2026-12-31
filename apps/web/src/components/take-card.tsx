import {
  ArrowClockwiseIcon,
  CheckIcon,
  CopyIcon,
  DownloadSimpleIcon,
  PauseIcon,
  PlayIcon,
  TrashIcon,
} from "@phosphor-icons/react"
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type RefObject,
  type UIEvent,
} from "react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Spinner } from "@/components/ui/spinner"
import { codeLabel } from "@/engine/catalog"
import type { Word } from "@/engine/protocol"
import { clock } from "@/lib/format"
import { removeTake, transcribeFile, type Take } from "@/lib/takes"
import { isBreak, joinWords, paragraphs, toSrt, toText } from "@/lib/transcript"

export function TakeCard({ take, canRedo }: { take: Take; canRedo: boolean }) {
  const { words, open, tail } = take.transcript
  const player = usePlayer(take.audio, words)
  const isDone = take.status === "done"
  const isEmpty = words.length + open.length + tail.length === 0
  const live = [...open, ...tail]
  const blocks = useMemo(() => paragraphs(words), [words])
  const lastWord = words.at(-1)
  // The sentence being spoken continues the last paragraph, so it doesn't move once it's final.
  const liveBlock = live.length === 0 ? -1 : lastWord && !isBreak(lastWord) ? blocks.length - 1 : blocks.length
  const liveText = (
    <>
      {joinWords(open)}
      {open.length > 0 && !tail[0]?.join && " "}
      <span className="text-muted-foreground">{joinWords(tail)}</span>
    </>
  )
  const onScroll = useFollow(player.transcript, take.transcript, !isDone)

  return (
    <article aria-label={take.name} className="border">
      <header className="flex h-9.25 items-center gap-3 border-b border-dashed pl-3">
        <h2 className="min-w-0 truncate font-mono text-sm">{take.name}</h2>
        <TakeStatus take={take} />
        {isDone && (
          <div className="ml-auto flex shrink-0">
            {!isEmpty && <CopyButton words={words} />}
            <SaveMenu take={take} />
            {take.audio && (
              <Button
                variant="ghost"
                size="icon"
                disabled={!canRedo}
                onClick={() => void transcribeFile(take.audio!, take.name)}
                aria-label="Transcribe again"
                title="Transcribe again with the current language and words"
              >
                <ArrowClockwiseIcon />
              </Button>
            )}
          </div>
        )}
        {take.status !== "recording" && (
          <Button
            variant="ghost"
            size="icon"
            className={isDone ? "-ml-3" : "ml-auto"}
            onClick={() => removeTake(take)}
            aria-label="Delete"
            title="Delete"
          >
            <TrashIcon />
          </Button>
        )}
      </header>
      <div
        ref={player.transcript}
        onClick={player.playWord}
        onScroll={onScroll}
        className="max-h-[60svh] space-y-3 overflow-y-auto px-3 py-4 text-lg leading-relaxed [&_[data-now]]:bg-primary [&_[data-now]]:text-primary-foreground"
      >
        {blocks.map((block, index) => (
          <p key={index} dir="auto">
            <Words words={block} canPlay={isDone && take.audio !== null} />
            {index === liveBlock && (
              <>
                {!live[0].join && " "}
                {liveText}
              </>
            )}
          </p>
        ))}
        {liveBlock === blocks.length && (
          <p key={liveBlock} dir="auto">
            {liveText}
          </p>
        )}
        {isEmpty && !take.error && (
          <p className="text-muted-foreground">{isDone ? "No speech was heard." : "Listening for speech…"}</p>
        )}
        {take.error && <p className="text-destructive">{take.error}</p>}
      </div>
      {player.controls && <div hidden={!isDone}>{player.controls}</div>}
    </article>
  )
}

/** Keeps the newest words in view while they come in, unless the reader scrolled up. */
function useFollow(element: RefObject<HTMLDivElement | null>, content: unknown, isLive: boolean) {
  const isAtEnd = useRef(true)
  useLayoutEffect(() => {
    if (isLive && isAtEnd.current) element.current?.scrollTo({ top: element.current.scrollHeight })
  }, [element, content, isLive])
  return ({ currentTarget: { scrollTop, clientHeight, scrollHeight } }: UIEvent<HTMLDivElement>) => {
    isAtEnd.current = scrollTop + clientHeight >= scrollHeight - 40
  }
}

function TakeStatus({ take }: { take: Take }) {
  const isDone = take.status === "done"
  if (isDone && !take.code) return null
  const progress = take.progress !== null && !isDone ? ` · ${Math.round(take.progress * 100)}%` : ""
  const confidence = take.confidence !== null ? `Detected, ${Math.round(take.confidence * 100)}% sure` : undefined
  return (
    <span title={confidence} className="flex min-w-0 items-center gap-1.5 text-sm text-muted-foreground">
      {!isDone && <Spinner className="size-3.5 shrink-0" />}
      <span className="truncate">
        {take.code ? codeLabel(take.code) : "Detecting language"}
        {progress}
        {take.speed && <span className="hidden sm:inline"> · {Math.round(take.speed)}× real time</span>}
      </span>
    </span>
  )
}

const Words = memo(function Words({ words, canPlay }: { words: Word[]; canPlay: boolean }) {
  return words.map((word, index) => [
    index > 0 && !word.join && " ",
    <span
      key={index}
      data-start={word.start}
      className={canPlay ? "cursor-pointer has-hover:hover:bg-border" : undefined}
    >
      {word.text}
    </span>,
  ])
})

/** Plays a take and marks the word being heard. Clicking a word plays from there. */
function usePlayer(audio: Blob | null, words: Word[]) {
  const element = useRef<HTMLAudioElement>(null)
  const transcript = useRef<HTMLDivElement>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [length, setLength] = useState(0)
  const lastWord = words.at(-1)?.end ?? 0

  useEffect(() => {
    if (!audio || !element.current) return
    const url = URL.createObjectURL(audio)
    element.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [audio])

  const onTimeUpdate = () => {
    const now = element.current!.currentTime
    setTime(now)
    const spans = [...(transcript.current?.querySelectorAll<HTMLElement>("[data-start]") ?? [])]
    const current = spans.findLast((span) => Number(span.dataset.start) <= now + 0.05)
    for (const span of spans) if (span !== current) delete span.dataset.now
    if (current && now > 0) current.dataset.now = ""
  }

  const seek = (seconds: number) => {
    element.current!.currentTime = seconds
    onTimeUpdate()
  }

  const playWord = (event: MouseEvent) => {
    const start = (event.target as HTMLElement).dataset.start
    if (start === undefined || !element.current || window.getSelection()?.toString()) return
    seek(Number(start))
    void element.current.play()
  }

  const toggle = () => void (isPlaying ? element.current!.pause() : element.current!.play())
  const total = Number.isFinite(length) && length > 0 ? length : lastWord

  const controls = audio && (
    <div className="flex items-center gap-3 border-t border-dashed pr-3">
      <audio
        ref={element}
        onTimeUpdate={onTimeUpdate}
        onDurationChange={() => setLength(element.current!.duration)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
      />
      <Button variant="ghost" size="icon" onClick={toggle} aria-label={isPlaying ? "Pause" : "Play"}>
        {isPlaying ? <PauseIcon weight="fill" /> : <PlayIcon weight="fill" />}
      </Button>
      <input
        type="range"
        aria-label="Position"
        min={0}
        max={total}
        step={0.01}
        value={Math.min(time, total)}
        onChange={(event) => seek(Number(event.target.value))}
        className="h-9 min-w-0 flex-1 cursor-pointer appearance-none bg-transparent outline-none [&::-moz-range-thumb]:h-3 [&::-moz-range-thumb]:w-1.5 [&::-moz-range-thumb]:rounded-none [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-foreground [&::-moz-range-track]:h-px [&::-moz-range-track]:bg-input [&::-webkit-slider-runnable-track]:h-px [&::-webkit-slider-runnable-track]:bg-input [&::-webkit-slider-thumb]:-mt-1.5 [&::-webkit-slider-thumb]:h-3 [&::-webkit-slider-thumb]:w-1.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:bg-foreground focus-visible:[&::-webkit-slider-thumb]:ring-2 focus-visible:[&::-webkit-slider-thumb]:ring-ring"
      />
      <span className="shrink-0 font-mono text-sm text-muted-foreground tabular-nums">
        {clock(time)} / {clock(total)}
      </span>
    </div>
  )
  return { transcript, playWord, controls }
}

function CopyButton({ words }: { words: Word[] }) {
  const [isCopied, setIsCopied] = useState(false)
  const copy = async () => {
    await navigator.clipboard.writeText(toText(words))
    setIsCopied(true)
    setTimeout(() => setIsCopied(false), 1500)
  }
  return (
    <Button variant="ghost" size="icon" onClick={copy} aria-label="Copy text" title="Copy text">
      {isCopied ? <CheckIcon /> : <CopyIcon />}
    </Button>
  )
}

function SaveMenu({ take }: { take: Take }) {
  const { words } = take.transcript
  const baseName = useMemo(() => take.name.replace(/\.[^.]+$/, ""), [take.name])
  const isRecording = take.audio !== null && !(take.audio instanceof File)
  if (words.length === 0 && !isRecording) return null
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Save" title="Save" />}>
        <DownloadSimpleIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {words.length > 0 && (
          <>
            <DropdownMenuItem onClick={() => save(new Blob([toText(words)]), `${baseName}.txt`)}>Text (.txt)</DropdownMenuItem>
            <DropdownMenuItem onClick={() => save(new Blob([toSrt(words)]), `${baseName}.srt`)}>
              Subtitles (.srt)
            </DropdownMenuItem>
          </>
        )}
        {isRecording && <DropdownMenuItem onClick={() => save(take.audio!, `${baseName}.wav`)}>Audio (.wav)</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function save(blob: Blob, name: string) {
  const link = document.createElement("a")
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

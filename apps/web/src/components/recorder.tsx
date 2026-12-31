import { CaretDownIcon, FileAudioIcon, MicrophoneIcon, StopIcon } from "@phosphor-icons/react"
import { cn } from "cn"
import { useEffect, useRef, useState } from "react"

import { LevelMeter } from "@/components/level-meter"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { languageById } from "@/engine/catalog"
import { clock } from "@/lib/format"
import { AUTO, chosenCode, updateSettings, useSettings } from "@/lib/settings"
import { chooseLanguage, onMicLevel, startRecording, stopRecording, transcribeFile, useTakes } from "@/lib/takes"

export function Recorder({ isBusy }: { isBusy: boolean }) {
  const { mic, notice, isReady } = useTakes()
  const { words } = useSettings()
  const fileInput = useRef<HTMLInputElement>(null)
  const isRecording = mic === "on"

  return (
    <section aria-label="Record" className="border">
      <LanguageChoice isDisabled={isBusy} />
      <div className="space-y-4 border-b border-dashed p-3 sm:p-4">
        <LevelMeter key={mic} isOn={isRecording} />
        <div className="flex flex-wrap items-center gap-2">
          {isRecording ? (
            <Button size="lg" variant="destructive" onClick={stopRecording} className="min-w-28">
              <StopIcon weight="fill" />
              Stop
            </Button>
          ) : (
            <Button size="lg" onClick={() => void startRecording()} disabled={isBusy} className="min-w-28">
              {mic === "opening" ? <Spinner /> : <MicrophoneIcon weight="fill" />}
              Record
            </Button>
          )}
          <Button size="lg" variant="outline" disabled={isBusy} onClick={() => fileInput.current!.click()}>
            <FileAudioIcon />
            Choose File
          </Button>
          <input
            ref={fileInput}
            type="file"
            hidden
            accept="audio/*,video/*"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) void transcribeFile(file, file.name)
              event.target.value = ""
            }}
          />
          <span className="ml-auto text-sm text-muted-foreground">
            {isRecording ? (
              <Elapsed />
            ) : isReady ? (
              <span className="hidden sm:inline">or drop a file anywhere</span>
            ) : (
              "Loading models…"
            )}
          </span>
        </div>
        {notice && (
          <p role="alert" className="text-sm text-warning">
            {notice}
          </p>
        )}
      </div>
      <label className="flex flex-col gap-x-4 gap-y-2 p-3 sm:flex-row sm:items-center sm:px-4">
        <span className="shrink-0 text-sm text-muted-foreground">Custom words</span>
        <Input
          value={words}
          disabled={isBusy}
          onChange={(event) => updateSettings({ words: event.target.value })}
          placeholder="Names, brands, jargon"
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
        />
      </label>
    </section>
  )
}

function LanguageChoice({ isDisabled }: { isDisabled: boolean }) {
  const settings = useSettings()
  const { languages } = settings
  const chosen = languages.length === 1 ? languages[0] : languages.includes(settings.language) ? settings.language : AUTO
  const options = [
    ...(languages.length > 1 ? [{ id: AUTO, name: "Auto" }] : []),
    ...languages.map((id) => ({ id, name: languageById(id)!.name })),
  ]
  const variants = chosen === AUTO ? [] : languageById(chosen)!.variants
  const code = chosen === AUTO ? null : chosenCode(chosen, settings)

  return (
    <div className="flex flex-wrap items-stretch justify-between border-b border-dashed">
      <div role="radiogroup" aria-label="Language" className="flex flex-wrap">
        {options.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            role="radio"
            aria-checked={id === chosen}
            disabled={isDisabled}
            onClick={() => chooseLanguage(id)}
            className={cn(
              "h-10 cursor-pointer px-3 text-sm text-muted-foreground outline-none select-none focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-inset disabled:pointer-events-none sm:px-4 has-hover:hover:bg-border has-hover:hover:text-foreground active:bg-border active:text-foreground",
              id === chosen ? "text-foreground shadow-[inset_0_-1px_0_var(--foreground)]" : "disabled:opacity-50",
            )}
          >
            {name}
          </button>
        ))}
      </div>
      {variants.length > 1 && (
        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={isDisabled}
            render={<Button variant="ghost" className="ml-auto h-10 text-muted-foreground" aria-label="Script or dialect" />}
          >
            {variants.find((variant) => variant.code === code)?.label}
            <CaretDownIcon className="size-3" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-auto">
            <DropdownMenuRadioGroup value={code} onValueChange={(value: string) => chooseLanguage(chosen, value)}>
              {variants.map((variant) => (
                <DropdownMenuRadioItem key={variant.code} value={variant.code}>
                  {variant.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}

const PIECE_SECONDS = 0.04

function Elapsed() {
  const [pieces, setPieces] = useState(0)
  useEffect(() => onMicLevel(() => setPieces((count) => count + 1)), [])
  return <span className="font-mono tabular-nums">{clock(pieces * PIECE_SECONDS)}</span>
}

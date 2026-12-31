import { createFileRoute, redirect } from "@tanstack/react-router"
import { useEffect, useState } from "react"

import { LanguagesLink, Page } from "@/components/page"
import { Recorder } from "@/components/recorder"
import { TakeCard } from "@/components/take-card"
import { filesFor } from "@/engine/catalog"
import { missingFiles } from "@/engine/storage"
import { getSettings } from "@/lib/settings"
import { prepare, stopRecording, transcribeFile, useTakes } from "@/lib/takes"

export const Route = createFileRoute("/")({
  beforeLoad: async () => {
    const { languages } = getSettings()
    if (languages.length === 0) throw redirect({ to: "/languages" })
    if ((await missingFiles(filesFor(languages))).length > 0) throw redirect({ to: "/download" })
  },
  component: TranscribePage,
})

function TranscribePage() {
  const { takes, mic } = useTakes()
  const isBusy = mic !== "off" || takes.some((take) => take.status !== "done")
  const isDropping = useFileDrop()

  useEffect(() => {
    prepare()
    return stopRecording
  }, [])

  return (
    <Page nav={<LanguagesLink />}>
      <h1 className="sr-only">Transcribe</h1>
      <div className="space-y-4 md:space-y-6">
        <Recorder isBusy={isBusy} />
        {takes.length === 0 && (
          <p className="border border-dashed px-3 py-10 text-center text-base text-muted-foreground">
            Your transcripts will appear here.
          </p>
        )}
        {takes.map((take) => (
          <TakeCard key={take.id} take={take} canRedo={!isBusy} />
        ))}
      </div>
      {isDropping && !isBusy && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4">
          <p className="border border-dashed bg-background px-6 py-4 font-mono text-base">Drop to transcribe</p>
        </div>
      )}
    </Page>
  )
}

/** Transcribes a file dropped anywhere on the page. True while one is dragged over it. */
function useFileDrop() {
  const [isDropping, setIsDropping] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    const options = { signal: controller.signal }
    window.addEventListener(
      "dragover",
      (event) => {
        event.preventDefault()
        setIsDropping(true)
      },
      options,
    )
    window.addEventListener("dragleave", (event) => event.relatedTarget === null && setIsDropping(false), options)
    window.addEventListener(
      "drop",
      (event) => {
        event.preventDefault()
        setIsDropping(false)
        const file = event.dataTransfer?.files[0]
        if (file) void transcribeFile(file, file.name)
      },
      options,
    )
    return () => controller.abort()
  }, [])
  return isDropping
}

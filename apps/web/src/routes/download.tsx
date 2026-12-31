import { CheckIcon } from "@phosphor-icons/react"
import { createFileRoute, redirect, useNavigate } from "@tanstack/react-router"
import { useEffect, useState } from "react"

import { Page, PageTitle } from "@/components/page"
import { Button, LinkButton } from "@/components/ui/button"
import { filesFor, languageById, sharedFiles, totalBytes, type ModelFile } from "@/engine/catalog"
import { download, keepOnly, missingFiles } from "@/engine/storage"
import { megabytes } from "@/lib/format"
import { getSettings } from "@/lib/settings"

export const Route = createFileRoute("/download")({
  beforeLoad: async () => {
    const { languages } = getSettings()
    if (languages.length === 0) throw redirect({ to: "/languages" })
    const files = filesFor(languages)
    await keepOnly(files)
    if ((await missingFiles(files)).length === 0) throw redirect({ to: "/" })
  },
  component: DownloadPage,
})

const PARALLEL = 3

function DownloadPage() {
  const navigate = useNavigate()
  const [ids] = useState(() => getSettings().languages)
  const [files] = useState(() => filesFor(ids))
  const [received, setReceived] = useState<Record<string, number>>({})
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const report = (file: ModelFile, bytes: number) => setReceived((all) => ({ ...all, [file.name]: bytes }))

    const run = async () => {
      const missing = await missingFiles(files)
      for (const file of files) report(file, missing.includes(file) ? 0 : file.bytes)
      const downloadNext = async (): Promise<void> => {
        const file = missing.shift()
        if (!file) return
        await download(file, controller.signal, (bytes) => report(file, bytes))
        return downloadNext()
      }
      await Promise.all(Array.from({ length: PARALLEL }, downloadNext))
      if (!controller.signal.aborted) await navigate({ to: "/", replace: true })
    }
    run().catch((reason) => {
      if (controller.signal.aborted) return
      controller.abort()
      setError(reason instanceof Error ? reason.message : String(reason))
    })
    return () => controller.abort()
  }, [files, attempt, navigate])

  const packs = [...new Set(ids.map((id) => languageById(id)!.pack))]
  const rows = [
    ...packs.map((pack) => ({
      label: ids.map((id) => languageById(id)!).filter((language) => language.pack === pack).map(({ name }) => name).join(", "),
      files: [pack],
    })),
    { label: "Speech and language detection", files: sharedFiles },
  ]
  const receivedOf = (list: ModelFile[]) => list.reduce((sum, file) => sum + (received[file.name] ?? 0), 0)

  return (
    <Page>
      <div className="space-y-6">
        <PageTitle
          title="Downloading your languages"
          description="They come straight from Hugging Face and stay in this browser, so this only happens once."
        />
        <ul className="border">
          {rows.map((row) => (
            <DownloadRow key={row.label} label={row.label} received={receivedOf(row.files)} total={totalBytes(row.files)} />
          ))}
        </ul>
        {error && (
          <p role="alert" className="border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            The download stopped: {error}. Finished files are kept.
          </p>
        )}
        <div className="flex items-center gap-2">
          {error && (
            <Button
              onClick={() => {
                setError(null)
                setAttempt(attempt + 1)
              }}
            >
              Try Again
            </Button>
          )}
          <LinkButton to="/languages" variant="outline">
            Change Languages
          </LinkButton>
          <span className="ml-auto font-mono text-sm text-muted-foreground tabular-nums">
            {megabytes(receivedOf(files))} / {megabytes(totalBytes(files))}
          </span>
        </div>
      </div>
    </Page>
  )
}

function DownloadRow({ label, received, total }: { label: string; received: number; total: number }) {
  const isDone = received >= total
  return (
    <li className="relative flex items-center justify-between gap-4 border-b px-3 py-3 last:border-b-0">
      <span className="min-w-0 text-base">{label}</span>
      <span className="flex shrink-0 items-center gap-2 font-mono text-sm text-muted-foreground tabular-nums">
        {isDone ? <CheckIcon aria-label="Downloaded" className="size-4 text-success" /> : `${Math.floor((received / total) * 100)}%`}
        <span>{megabytes(total)}</span>
      </span>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuenow={Math.round((received / total) * 100)}
        className="absolute inset-x-0 -bottom-px h-px origin-left bg-foreground"
        style={{ transform: `scaleX(${isDone ? 0 : received / total})` }}
      />
    </li>
  )
}

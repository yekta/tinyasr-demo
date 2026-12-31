import { CheckIcon } from "@phosphor-icons/react"
import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { cn } from "cn"
import { useState } from "react"

import { Page, PageTitle } from "@/components/page"
import { SearchInput } from "@/components/search-input"
import { Button } from "@/components/ui/button"
import { filesFor, languages, totalBytes, type Language } from "@/engine/catalog"
import { missingFiles } from "@/engine/storage"
import { megabytes } from "@/lib/format"
import { getSettings, suggestedLanguages, updateSettings } from "@/lib/settings"

export const Route = createFileRoute("/languages")({
  loader: async () => {
    const all = filesFor(languages.map(({ id }) => id))
    const missing = new Set((await missingFiles(all)).map(({ name }) => name))
    return { stored: new Set(all.map(({ name }) => name).filter((name) => !missing.has(name))) }
  },
  component: LanguagesPage,
})

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()

function LanguagesPage() {
  const { stored } = Route.useLoaderData()
  const navigate = useNavigate()
  const saved = getSettings().languages
  const [initial] = useState(() => (saved.length > 0 ? saved : suggestedLanguages()))
  const [selected, setSelected] = useState(initial)
  const [search, setSearch] = useState("")

  const files = filesFor(selected)
  const packs = new Set(files.map(({ name }) => name))
  const toDownload = totalBytes(files.filter(({ name }) => !stored.has(name)))
  const unused = [...new Set(languages.map(({ pack }) => pack))].filter(({ name }) => stored.has(name) && !packs.has(name))

  const query = fold(search.trim())
  const matches = languages
    .filter((language) => [language.name, language.native, language.id].some((text) => fold(text).includes(query)))
    .sort((a, b) => Number(initial.includes(b.id)) - Number(initial.includes(a.id)))

  const toggle = (id: string) =>
    setSelected(selected.includes(id) ? selected.filter((other) => other !== id) : [...selected, id])

  const save = () => {
    updateSettings({ languages: languages.map(({ id }) => id).filter((id) => selected.includes(id)) })
    // Asks the browser not to clear the models when disk space runs low.
    void navigator.storage?.persist?.()
    void navigate({ to: "/download" })
  }

  const summary = [
    `${selected.length} ${selected.length === 1 ? "language" : "languages"}`,
    toDownload > 0 && `${megabytes(toDownload)} to download`,
    unused.length > 0 && `${megabytes(totalBytes(unused))} to delete`,
  ].filter(Boolean)

  return (
    <Page>
      <div className="flex-1 space-y-6">
        <PageTitle
          title="Which languages do you speak?"
          description="Pick every language you want to transcribe. Their models are downloaded once and kept in this browser."
        />
        <SearchInput value={search} onChange={setSearch} placeholder="Search languages" className="sm:max-w-xs" />
        {matches.length === 0 ? (
          <p className="text-base text-muted-foreground">No language matches "{search}".</p>
        ) : (
          <div role="group" aria-label="Languages" className="grid grid-cols-1 pt-px pl-px sm:grid-cols-2 md:grid-cols-3">
            {matches.map((language) => (
              <LanguageTile
                key={language.id}
                language={language}
                isSelected={selected.includes(language.id)}
                size={
                  stored.has(language.pack.name)
                    ? "Downloaded"
                    : packs.has(language.pack.name) && !selected.includes(language.id)
                      ? "Included"
                      : megabytes(language.pack.bytes)
                }
                onToggle={() => toggle(language.id)}
              />
            ))}
          </div>
        )}
      </div>
      <div className="sticky bottom-0 -mx-4 mt-6 -mb-6 flex items-center justify-between gap-4 border-t border-dashed bg-background px-4 py-3 md:-mx-6 md:-mb-8 md:px-6">
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {selected.length > 0 ? summary.join(" · ") : "Pick at least one language"}
        </p>
        <Button onClick={save} disabled={selected.length === 0}>
          {toDownload > 0 ? "Download" : "Continue"}
        </Button>
      </div>
    </Page>
  )
}

function LanguageTile({ language, isSelected, size, onToggle }: {
  language: Language
  isSelected: boolean
  size: string
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={isSelected}
      aria-label={language.name}
      onClick={onToggle}
      className={cn(
        "relative -mt-px -ml-px flex cursor-pointer items-center gap-3 border px-3 py-2.5 text-left outline-none select-none focus-visible:z-20 focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50 has-hover:hover:bg-border active:bg-border",
        isSelected && "z-10 border-foreground/40 bg-accent",
      )}
    >
      <span
        className={cn(
          "flex size-4 shrink-0 items-center justify-center border border-input",
          isSelected && "border-primary bg-primary text-primary-foreground",
        )}
      >
        {isSelected && <CheckIcon weight="bold" className="size-3" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-base font-medium">{language.name}</span>
        <span className="block truncate text-sm text-muted-foreground">{language.native}</span>
      </span>
      <span className="shrink-0 font-mono text-xs text-muted-foreground">{size}</span>
    </button>
  )
}

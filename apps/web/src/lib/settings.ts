import { languageById } from "@/engine/catalog"

import { createStore } from "./store"

export const AUTO = "auto"

type Settings = {
  /** Ids of the languages the user picked. */
  languages: string[]
  /** A picked language, or AUTO. */
  language: string
  /** The chosen script or dialect per language id. */
  variants: Record<string, string>
  /** Comma-separated names and rare words, as typed. */
  words: string
}

const KEY = "tinyasr"
const defaults: Settings = { languages: [], language: AUTO, variants: {}, words: "" }

function load(): Settings {
  try {
    const saved: Settings = { ...defaults, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") }
    return { ...saved, languages: saved.languages.filter(languageById) }
  } catch {
    return defaults
  }
}

const store = createStore(load())

export const getSettings = store.get
export const useSettings = store.use

export function updateSettings(change: Partial<Settings>) {
  store.set({ ...store.get(), ...change })
  try {
    localStorage.setItem(KEY, JSON.stringify(store.get()))
  } catch {
    // Storage is blocked: the settings last until the page closes.
  }
}

/** The model's code for a language, in the script or dialect the user chose. */
export function chosenCode(id: string, { variants }: Settings = store.get()) {
  const options = languageById(id)!.variants
  return (options.find(({ code }) => code === variants[id]) ?? options[0]).code
}

/** The language to recognize in, or every picked one for auto-detection. The last chosen language is never missing. */
export function chosenLanguages({ language, languages }: Settings = store.get()) {
  return languages.includes(language) ? [language] : languages
}

/** Languages from the browser's own settings, as a first suggestion. */
export function suggestedLanguages() {
  const ids = navigator.languages.map((tag) => tag.split("-")[0]).map((id) => (id === "nb" || id === "nn" ? "no" : id))
  return [...new Set(ids)].filter(languageById)
}

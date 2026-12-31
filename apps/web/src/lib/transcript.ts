import type { RecognizerEvent, Word } from "@/engine/protocol"

export type Transcript = {
  words: Word[]
  /** Words of the sentence being spoken; they may still change, the tail most of all. */
  open: Word[]
  tail: Word[]
}

export const emptyTranscript: Transcript = { words: [], open: [], tail: [] }

export const applyEvents = (transcript: Transcript, events: RecognizerEvent[], custom = "") =>
  events.reduce((current, event): Transcript => {
    const spell = (words: Word[]) => restoreCase(words, custom)
    if (event.type === "commit") return { words: [...current.words, ...spell(event.words)], open: [], tail: [] }
    if (event.type === "replace") return { words: spell(event.words), open: [], tail: [] }
    if (event.type === "partial") return { ...current, open: spell(event.open), tail: spell(event.tail) }
    return current
  }, transcript)

export const isBreak = (word: Word) => word.text === "\n" || word.text === "\n\n"

/** Words split at the line breaks the model puts in. */
export function paragraphs(words: Word[]) {
  const result: Word[][] = [[]]
  for (const word of words) {
    if (isBreak(word)) result.push([])
    else result[result.length - 1].push(word)
  }
  return result.filter((paragraph) => paragraph.length > 0)
}

export const joinWords = (words: Word[]) =>
  words.map((word, index) => (index > 0 && !word.join ? " " : "") + word.text).join("")

export const toText = (words: Word[]) => paragraphs(words).map(joinWords).join("\n\n")

const CUE_SECONDS = 6
const CUE_CHARACTERS = 84
const CUE_GAP = 0.8
const SENTENCE_END = /[.!?…。？！।۔။።]["'”’»)]*$/

/** Words grouped into subtitles: a new one after a sentence or a pause, or when one gets too long. */
function cues(words: Word[]) {
  const result: Word[][] = []
  for (const word of words.filter((word) => !isBreak(word))) {
    const cue = result.at(-1)
    const last = cue?.at(-1)
    const fits =
      cue &&
      last &&
      !SENTENCE_END.test(last.text) &&
      word.start - last.end < CUE_GAP &&
      word.end - cue[0].start <= CUE_SECONDS &&
      joinWords([...cue, word]).length <= CUE_CHARACTERS
    if (fits || (cue && word.join)) cue.push(word)
    else result.push([word])
  }
  return result
}

function timestamp(seconds: number) {
  const ms = Math.round(seconds * 1000)
  const pad = (value: number, length = 2) => String(Math.floor(value)).padStart(length, "0")
  return `${pad(ms / 3_600_000)}:${pad((ms / 60_000) % 60)}:${pad((ms / 1000) % 60)},${pad(ms % 1000, 3)}`
}

export const toSrt = (words: Word[]) =>
  cues(words)
    .map((cue, index) => `${index + 1}\n${timestamp(cue[0].start)} --> ${timestamp(cue.at(-1)!.end)}\n${joinWords(cue)}\n`)
    .join("\n")

const customEntries = (words: string) =>
  words
    .split(/[,;\n]/)
    .map((entry) => entry.trim())
    .filter(Boolean)

/** Custom words as TinyASR's context text. The lone commas keep it from pairing words of different entries. */
export const biasText = (words: string) => customEntries(words).join(" , ")

const bare = (text: string) => text.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")

/** Gives custom words the capitals they were entered with; the model may hear "motile" for "Motile". */
export function restoreCase(words: Word[], custom: string) {
  const entries = customEntries(custom)
    .filter((entry) => entry !== entry.toLowerCase())
    .map((entry) => entry.split(/\s+/))
  const result = [...words]
  for (const entry of entries) {
    for (let start = 0; start + entry.length <= result.length; start++) {
      const isMatch = entry.every((part, offset) => bare(result[start + offset].text).toLowerCase() === part.toLowerCase())
      if (!isMatch) continue
      for (const [offset, part] of entry.entries()) {
        const word = result[start + offset]
        result[start + offset] = { ...word, text: word.text.replace(bare(word.text), () => part) }
      }
    }
  }
  return result
}

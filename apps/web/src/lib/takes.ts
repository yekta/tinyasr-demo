import { decodeAudio, openMic, type Mic } from "@/engine/audio"
import type { FromWorker, ToWorker } from "@/engine/protocol"
import { unstored } from "@/engine/storage"

import { AUTO, chosenCode, chosenLanguages, getSettings, updateSettings } from "./settings"
import { createStore } from "./store"
import { applyEvents, biasText, emptyTranscript, type Transcript } from "./transcript"

/** One recording or file and what was said in it. */
export type Take = {
  id: number
  name: string
  status: "recording" | "working" | "done"
  transcript: Transcript
  /** The custom words it was made with, as typed. */
  words: string
  code: string | null
  /** How sure the detection was; null when the user chose the language. */
  confidence: number | null
  /** Null while the length of a file is unknown. */
  progress: number | null
  speed: number | null
  audio: Blob | null
  error: string | null
}

type State = {
  isReady: boolean
  /** Newest first. */
  takes: Take[]
  /** The microphone is opening or open. */
  mic: "off" | "opening" | "on"
  /** A problem that belongs to no take. */
  notice: string | null
}

const store = createStore<State>({ isReady: false, takes: [], mic: "off", notice: null })
export const useTakes = store.use

const update = (change: Partial<State>) => store.set({ ...store.get(), ...change })
const updateTake = (id: number, change: (take: Take) => Partial<Take>) =>
  update({ takes: store.get().takes.map((take) => (take.id === id ? { ...take, ...change(take) } : take)) })
const activeTake = () => store.get().takes.find((take) => take.status !== "done")

let worker: Worker | null = null

function send(message: ToWorker, transfer: Transferable[] = []) {
  worker ??= startWorker()
  worker.postMessage(message, transfer)
}

function startWorker() {
  const started = new Worker(new URL("../engine/worker.ts", import.meta.url), { type: "module" })
  started.onmessage = ({ data }: MessageEvent<FromWorker>) => receive(data)
  started.onerror = (event) => fail(event.message || "The recognizer stopped working.")
  return started
}

/** After an error the recognizer's memory can't be trusted, so the next use starts a new one. */
function fail(message: string) {
  worker?.terminate()
  worker = null
  closeMic()
  const take = activeTake()
  if (take) updateTake(take.id, () => ({ status: "done", error: message }))
  update({ isReady: false, notice: take ? null : message })
}

function receive(message: FromWorker) {
  switch (message.type) {
    case "ready":
      return update({ isReady: true })
    case "language":
      return updateTake(message.take, () => ({ code: message.code, confidence: message.confidence }))
    case "events":
      return updateTake(message.take, ({ transcript, words }) => ({
        transcript: applyEvents(message.reset ? emptyTranscript : transcript, message.events, words),
      }))
    case "progress":
      return updateTake(message.take, () => ({ progress: message.progress }))
    case "finished":
      return updateTake(message.take, (take) => ({
        status: "done",
        audio: message.wav ?? take.audio,
        speed: message.speed ?? null,
      }))
    case "error":
      return fail(message.message)
  }
}

/** Loads the chosen models ahead of time, so a recording starts without a wait. */
export function prepare() {
  if (activeTake()) return
  if (unstored.size > 0) send({ type: "files", unstored })
  send({ type: "prepare", codes: chosenLanguages().map((id) => chosenCode(id)) })
}

let nextId = 1

function addTake(name: string, status: Take["status"], audio: Blob | null = null) {
  const settings = getSettings()
  const id = nextId++
  const take: Take = {
    id,
    name,
    status,
    audio,
    transcript: emptyTranscript,
    words: settings.words,
    code: null,
    confidence: null,
    progress: null,
    speed: null,
    error: null,
  }
  update({ takes: [take, ...store.get().takes], notice: null })
  return { take: id, codes: chosenLanguages(settings).map((language) => chosenCode(language)), words: biasText(settings.words) }
}

let mic: Mic | null = null
const levelListeners = new Set<(level: number) => void>()

/** Calls back with the loudness (0 to 1) of every 40 ms the microphone hears. */
export function onMicLevel(listener: (level: number) => void) {
  levelListeners.add(listener)
  return () => {
    levelListeners.delete(listener)
  }
}

function closeMic() {
  mic?.close()
  mic = null
  update({ mic: "off" })
}

const SILENT_PIECES = 50

export async function startRecording() {
  if (store.get().mic !== "off" || activeTake()) return
  update({ mic: "opening", notice: null })
  let silentPieces = 0
  try {
    mic = await openMic((samples) => {
      if (store.get().mic !== "on") return
      const peak = samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0)
      for (const listener of levelListeners) listener(peak)
      silentPieces = peak < 0.0001 ? silentPieces + 1 : 0
      if (silentPieces === SILENT_PIECES) {
        update({ notice: `No sound is coming from ${mic?.label}. It may be muted, or not the one you're speaking into.` })
      }
      send({ type: "audio", samples }, [samples.buffer])
    })
  } catch (error) {
    update({ mic: "off", notice: micProblem(error) })
    return
  }
  send({ type: "start", ...addTake("Recording", "recording") })
  update({ mic: "on" })
}

export function stopRecording() {
  const take = activeTake()
  if (take?.status !== "recording") return
  closeMic()
  updateTake(take.id, () => ({ status: "working" }))
  send({ type: "stop" })
}

function micProblem(error: unknown) {
  const name = error instanceof DOMException ? error.name : ""
  if (name === "NotAllowedError") return "The browser blocked the microphone. Allow it for this site and try again."
  if (name === "NotFoundError") return "No microphone was found."
  return `The microphone couldn't be opened: ${error instanceof Error ? error.message : String(error)}`
}

export async function transcribeFile(file: Blob, name: string) {
  if (activeTake() || store.get().mic !== "off") return
  const options = addTake(name, "working", file)
  try {
    const samples = await decodeAudio(file)
    if (activeTake()?.id !== options.take) return
    send({ type: "file", samples, ...options }, [samples.buffer])
  } catch {
    updateTake(options.take, () => ({ status: "done", audio: null, error: "This browser can't read audio from that file." }))
  }
}

export function removeTake(take: Take) {
  if (take.status === "working") send({ type: "cancel", take: take.id })
  update({ takes: store.get().takes.filter(({ id }) => id !== take.id) })
}

/** Picks a language for the next takes, or AUTO. */
export function chooseLanguage(language: string, variant?: string) {
  const { variants } = getSettings()
  updateSettings({ language, variants: variant && language !== AUTO ? { ...variants, [language]: variant } : variants })
  prepare()
}

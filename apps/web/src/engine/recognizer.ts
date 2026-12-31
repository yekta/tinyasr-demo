import { LANGUAGE_ID, PARAGRAPHS, VAD, languageByCode } from "./catalog"
import type { RecognizerEvent, Word } from "./protocol"
import { readFile } from "./storage"
import { loadWasm, type Exports } from "./wasm"

export const SAMPLE_RATE = 16000
/** Models kept in memory (about 100 MB each). */
const MAX_LOADED = 3
const DEFAULT = 0
/** How strongly custom words are favored. The library's 1.3 rarely changes anything; from 3, other words suffer. */
const WORDS_SCORE = 2
/** Speech right at the start loses its first word, so recognition begins with this much silence. */
const LEAD_IN_SECONDS = 0.5
const leadIn = new Float32Array(LEAD_IN_SECONDS * SAMPLE_RATE)

/** Typed access to TinyASR's C API (tinyasr.h, tinylid.h). Everything runs on the calling thread. */
export class Recognizer {
  /** Least recently used first. */
  private readonly models = new Map<string, number>()

  private constructor(
    private readonly wasm: Exports,
    readonly threads: number,
    private readonly vad: Uint8Array,
    private readonly paragraphs: Uint8Array,
    private readonly languageId: number,
  ) {}

  static async create() {
    const [{ exports, threads }, vad, paragraphs, languageId] = await Promise.all([
      loadWasm(),
      readFile(VAD.name),
      readFile(PARAGRAPHS.name),
      readFile(LANGUAGE_ID.name),
    ])
    const handle = withBytes(exports, languageId, (pointer) => exports.tinylid_load(pointer, languageId.length))
    if (!handle) throw new Error("The language detector could not be loaded.")
    withBytes(exports, vad, (pointer) => exports.tinylid_set_vad(handle, pointer, vad.length))
    if (threads > 1) exports.tinylid_set_parallel_for(handle, exports.tinyasr_web_parallel_for!(), 0, threads)
    return new Recognizer(exports, threads, vad, paragraphs, handle)
  }

  /** Loads the model that recognizes `code`. May free the oldest one, so close sessions before switching models. */
  async load(code: string): Promise<number> {
    const pack = languageByCode(code)?.pack.name
    if (!pack) throw new Error(`No model recognizes "${code}".`)
    const loaded = this.models.get(pack)
    if (loaded) {
      this.models.delete(pack)
      this.models.set(pack, loaded)
      return loaded
    }
    const bytes = await readFile(pack)
    while (this.models.size >= MAX_LOADED) {
      const [oldest, handle] = this.models.entries().next().value!
      this.wasm.tinyasr_free(handle)
      this.models.delete(oldest)
    }
    const { wasm, vad, paragraphs } = this
    const model = withBytes(wasm, bytes, (asr) =>
      withBytes(wasm, vad, (vadPointer) =>
        withError(wasm, (error, size) => wasm.tinyasr_load(asr, bytes.length, vadPointer, vad.length, error, size)),
      ),
    )
    withBytes(wasm, paragraphs, (pointer) =>
      withError(wasm, (error, size) => wasm.tinyasr_set_para(model, pointer, paragraphs.length, error, size)),
    )
    if (this.threads > 1) {
      wasm.tinyasr_set_parallel_for(model, wasm.tinyasr_web_parallel_for!(), 0, this.threads)
    }
    this.models.set(pack, model)
    return model
  }

  async startSession(code: string, words: string) {
    const { wasm } = this
    const model = await this.load(code)
    const session = withText(wasm, code, (lang) =>
      withError(wasm, (error, size) =>
        wasm.tinyasr_session_new(model, lang, wasm.tinyasr_clock(), DEFAULT, 0, error, size),
      ),
    )
    if (words) withText(wasm, words, (text) => wasm.tinyasr_session_set_context(session, text, 0, 0, WORDS_SCORE))
    const push = (samples: Float32Array) =>
      sessionEvents(
        withSamples(wasm, samples, (pcm) => json(wasm, wasm.tinyasr_session_push(session, pcm, samples.length))),
      )
    push(leadIn)
    return {
      push,
      finish: () => sessionEvents(json(wasm, wasm.tinyasr_session_finish(session))),
      free: () => wasm.tinyasr_session_free(session),
    }
  }

  async startFile(code: string, words: string) {
    const { wasm } = this
    const model = await this.load(code)
    const file = withText(wasm, code, (lang) =>
      withError(wasm, (error, size) => wasm.tinyasr_file_new(model, lang, DEFAULT, error, size)),
    )
    if (words) withText(wasm, words, (text) => wasm.tinyasr_file_set_context(file, text, 0, 0, WORDS_SCORE))
    const push = (samples: Float32Array) =>
      withSamples(wasm, samples, (pcm) => wasm.tinyasr_file_push(file, pcm, samples.length))
    push(leadIn)
    return {
      push,
      finish: () => wasm.tinyasr_file_finish(file),
      next: (): Word[] | null => {
        const words = json(wasm, wasm.tinyasr_file_next(file))
        return words && withoutLeadIn(words)
      },
      seconds: () => Math.max(0, wasm.tinyasr_file_position(file) - LEAD_IN_SECONDS),
      free: () => wasm.tinyasr_file_free(file),
    }
  }

  /** Seconds of speech in the audio; pauses, noise and music don't count. */
  speechSeconds(samples: Float32Array) {
    const { wasm } = this
    const out = wasm.tinyasr_alloc(samples.length * 4)
    const speech = withSamples(wasm, samples, (pcm) =>
      wasm.tinylid_speech(this.languageId, pcm, samples.length, out),
    )
    wasm.tinyasr_dealloc(out, samples.length * 4)
    return Math.max(0, Number(speech)) / SAMPLE_RATE
  }

  /** The likeliest of `codes`, or null when there is no speech. Hears the first 30 s of speech. */
  detect(samples: Float32Array, codes: string[]): { code: string; confidence: number } | null {
    const { wasm } = this
    const out = wasm.tinyasr_alloc(36)
    const found = withSamples(wasm, samples, (pcm) =>
      withText(wasm, codes.join(","), (candidates) =>
        wasm.tinylid_detect(this.languageId, pcm, samples.length, candidates, out + 4, 32, out),
      ),
    )
    const confidence = new Float32Array(wasm.memory.buffer, out, 1)[0]
    const code = text(wasm, out + 4)
    wasm.tinyasr_dealloc(out, 36)
    return found === 1 ? { code, confidence } : null
  }
}

const withoutLeadIn = (words: Word[]) =>
  words.map((word) => ({
    ...word,
    start: Math.max(0, word.start - LEAD_IN_SECONDS),
    end: Math.max(0, word.end - LEAD_IN_SECONDS),
  }))

const sessionEvents = (events: RecognizerEvent[] | null) =>
  (events ?? []).map((event): RecognizerEvent => {
    if (event.type === "eou") return event
    if (event.type === "partial") return { ...event, open: withoutLeadIn(event.open), tail: withoutLeadIn(event.tail) }
    return { ...event, words: withoutLeadIn(event.words) }
  })

function withBytes<T>(wasm: Exports, bytes: Uint8Array, run: (pointer: number) => T): T {
  const pointer = wasm.tinyasr_alloc(bytes.length)
  if (!pointer) throw new Error("Out of memory.")
  new Uint8Array(wasm.memory.buffer).set(bytes, pointer)
  const result = run(pointer)
  wasm.tinyasr_dealloc(pointer, bytes.length)
  return result
}

const withSamples = <T>(wasm: Exports, samples: Float32Array, run: (pointer: number) => T) =>
  withBytes(wasm, new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength), run)

const withText = <T>(wasm: Exports, value: string, run: (pointer: number) => T) =>
  withBytes(wasm, new TextEncoder().encode(`${value}\0`), run)

/** Runs a call that returns 0 on failure, with the reason in an error buffer. */
function withError(wasm: Exports, run: (error: number, size: number) => number) {
  return withBytes(wasm, new Uint8Array(512), (error) => {
    const result = run(error, 512)
    if (!result) throw new Error(text(wasm, error) || "The recognizer failed.")
    return result
  })
}

function text(wasm: Exports, pointer: number) {
  const memory = new Uint8Array(wasm.memory.buffer)
  // Copied, because TextDecoder doesn't take shared memory.
  return new TextDecoder().decode(memory.slice(pointer, memory.indexOf(0, pointer)))
}

const json = (wasm: Exports, pointer: number) => (pointer ? JSON.parse(text(wasm, pointer)) : null)

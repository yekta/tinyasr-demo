import type { FromWorker, TakeOptions } from "./protocol"
import { type Recognizer, SAMPLE_RATE } from "./recognizer"
import { wavBlob } from "./wav"

/** Seconds of speech at which the language is checked. More speech gives a surer answer. */
const CHECKS = [1, 2, 5, 10, 20]
/** The first check only counts when this sure; the second always settles on a language. */
const FIRST_CONFIDENCE = 0.7
/** A language already in use changes only for an answer this sure. */
const SWITCH_CONFIDENCE = 0.8
const DETECT_EVERY = 0.5 * SAMPLE_RATE
const DETECT_WINDOW = 60 * SAMPLE_RATE

type Session = Awaited<ReturnType<Recognizer["startSession"]>>

/** One microphone recording. Until the language is known, audio is only collected; then the session catches up. */
export class LiveTake {
  private readonly chunks: Int16Array<ArrayBuffer>[] = []
  private samples = 0
  private session: Session | null = null
  private code: string | null = null
  private checks: number[]
  private nextCheckAt = DETECT_EVERY

  constructor(
    private readonly recognizer: Recognizer,
    private readonly options: TakeOptions,
    private readonly send: (message: FromWorker) => void,
  ) {
    this.checks = options.codes.length > 1 ? CHECKS : []
  }

  async start() {
    if (this.options.codes.length === 1) await this.use(this.options.codes[0], null)
  }

  async push(samples: Float32Array) {
    this.chunks.push(toInt16(samples))
    this.samples += samples.length
    if (this.session) this.report(this.session.push(samples))
    if (this.checks.length === 0 || this.samples < this.nextCheckAt) return
    this.nextCheckAt = this.samples + DETECT_EVERY
    await this.check()
  }

  async finish() {
    if (this.checks.length > 0) await this.settle()
    if (this.session) this.report(this.session.finish())
    this.free()
    this.send({ type: "finished", take: this.options.take, wav: wavBlob(this.chunks, SAMPLE_RATE) })
  }

  free() {
    this.session?.free()
    this.session = null
  }

  private async check() {
    const audio = this.detectionAudio()
    const speech = this.recognizer.speechSeconds(audio)
    if (speech < this.checks[0]) {
      if (this.code && this.samples > DETECT_WINDOW) this.checks = []
      return
    }
    const isFirst = this.checks[0] === CHECKS[0]
    this.checks = this.checks.filter((seconds) => seconds > speech)
    const answer = this.recognizer.detect(audio, this.options.codes)
    if (!answer) return
    const needed = this.code ? SWITCH_CONFIDENCE : isFirst && speech < CHECKS[1] ? FIRST_CONFIDENCE : 0
    if (answer.confidence >= needed) await this.use(answer.code, answer.confidence)
  }

  /** The last word on the language, with everything that was said. */
  private async settle() {
    const answer = this.recognizer.detect(this.detectionAudio(), this.options.codes)
    if (!answer) return
    if (!this.code || answer.confidence >= SWITCH_CONFIDENCE) await this.use(answer.code, answer.confidence)
  }

  /** The start of the recording; while nobody has spoken yet, its latest minute. */
  private detectionAudio() {
    const start = this.code ? 0 : Math.max(0, this.samples - DETECT_WINDOW)
    return this.audio(start, Math.min(this.samples, start + DETECT_WINDOW))
  }

  private async use(code: string, confidence: number | null) {
    this.send({ type: "language", take: this.options.take, code, confidence })
    if (code === this.code) return
    this.free()
    this.code = code
    this.session = await this.recognizer.startSession(code, this.options.words)
    const events = this.chunks.flatMap((chunk) => this.session!.push(toFloat32(chunk)))
    this.send({ type: "events", take: this.options.take, events, reset: true })
  }

  private report(events: ReturnType<Session["push"]>) {
    if (events.length > 0) this.send({ type: "events", take: this.options.take, events })
  }

  private audio(start: number, end: number) {
    const out = new Float32Array(end - start)
    let at = 0
    for (const chunk of this.chunks) {
      const from = Math.max(0, start - at)
      const to = Math.min(chunk.length, end - at)
      if (from < to) out.set(toFloat32(chunk.subarray(from, to)), at + from - start)
      at += chunk.length
      if (at >= end) break
    }
    return out
  }
}

const toInt16 = (samples: Float32Array) =>
  Int16Array.from(samples, (sample) => Math.round(Math.max(-1, Math.min(1, sample)) * 32767))
const toFloat32 = (samples: Int16Array) => Float32Array.from(samples, (sample) => sample / 32767)

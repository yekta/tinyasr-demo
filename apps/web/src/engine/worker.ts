import { LiveTake } from "./live-take"
import type { FromWorker, TakeOptions, ToWorker } from "./protocol"
import { Recognizer, SAMPLE_RATE } from "./recognizer"
import { unstored } from "./storage"

const DETECT_WINDOW = 60 * SAMPLE_RATE
const FILE_STEP = 5 * SAMPLE_RATE

const send = (message: FromWorker) => postMessage(message)

let recognizer: Recognizer | null = null
let live: LiveTake | null = null
const cancelled = new Set<number>()

async function getRecognizer() {
  if (recognizer) return recognizer
  recognizer = await Recognizer.create()
  send({ type: "ready", threads: recognizer.threads })
  return recognizer
}

async function handle(message: ToWorker) {
  switch (message.type) {
    case "files":
      for (const [name, blob] of message.unstored) unstored.set(name, blob)
      return
    case "prepare": {
      const engine = await getRecognizer()
      // In reverse, so the first languages stay when they don't all fit in memory.
      for (const code of message.codes.slice(0, 3).reverse()) await engine.load(code)
      return
    }
    case "start":
      live = new LiveTake(await getRecognizer(), message, send)
      return live.start()
    case "audio":
      return live?.push(message.samples)
    case "stop":
      await live?.finish()
      live = null
      return
    case "file":
      return transcribeFile(await getRecognizer(), message.samples, message)
  }
}

async function transcribeFile(engine: Recognizer, samples: Float32Array, { take, codes, words }: TakeOptions) {
  const startedAt = performance.now()
  const language = codes.length === 1 ? { code: codes[0], confidence: null } : detectInFile(engine, samples, codes)
  if (!language) return send({ type: "finished", take })
  send({ type: "language", take, ...language })

  const file = await engine.startFile(language.code, words)
  const seconds = samples.length / SAMPLE_RATE
  const report = () => {
    for (let ready = file.next(); ready; ready = file.next()) {
      send({ type: "events", take, events: [{ type: "commit", words: ready }] })
      send({ type: "progress", take, progress: Math.min(1, file.seconds() / seconds) })
    }
  }
  for (let start = 0; start < samples.length && !cancelled.has(take); start += FILE_STEP) {
    file.push(samples.subarray(start, start + FILE_STEP))
    report()
    await new Promise((resolve) => setTimeout(resolve))
  }
  if (!cancelled.has(take)) {
    file.finish()
    report()
  }
  file.free()
  send({ type: "finished", take, speed: (seconds * 1000) / (performance.now() - startedAt) })
}

/** Looks through the file a minute at a time until somebody speaks. */
function detectInFile(engine: Recognizer, samples: Float32Array, codes: string[]) {
  for (let start = 0; start < samples.length; start += DETECT_WINDOW) {
    const answer = engine.detect(samples.subarray(start, start + DETECT_WINDOW), codes)
    if (answer) return answer
  }
  return null
}

// One message at a time and in order, even while a model loads. Only a cancel overtakes the rest.
let queue = Promise.resolve()
onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === "cancel") {
    cancelled.add(data.take)
    return
  }
  queue = queue
    .then(() => handle(data))
    .catch((error) => send({ type: "error", message: error instanceof Error ? error.message : String(error) }))
}

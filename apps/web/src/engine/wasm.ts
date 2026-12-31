// Loads TinyASR's WebAssembly, with threads where the browser allows them. From TinyASR's web demo.
import plain from "./wasm/tinyasr.wasm?url"
import relaxed from "./wasm/tinyasr-relaxed.wasm?url"
import threaded from "./wasm/tinyasr-mt.wasm?url"
import threadedRelaxed from "./wasm/tinyasr-mt-relaxed.wasm?url"

type Pointer = number

export type Exports = {
  memory: WebAssembly.Memory
  tinyasr_alloc(bytes: number): Pointer
  tinyasr_dealloc(pointer: Pointer, bytes: number): void
  tinyasr_clock(): number
  tinyasr_web_parallel_for?(): number
  tinyasr_web_task?(task: number, context: Pointer, index: number): void
  tinyasr_load(asr: Pointer, asrBytes: number, vad: Pointer, vadBytes: number, error: Pointer, errorBytes: number): Pointer
  tinyasr_free(models: Pointer): void
  tinyasr_set_para(models: Pointer, para: Pointer, bytes: number, error: Pointer, errorBytes: number): number
  tinyasr_set_parallel_for(models: Pointer, parallelFor: number, user: Pointer, threads: number): void
  tinyasr_session_new(models: Pointer, lang: Pointer, clock: number, beam: number, lowCpu: number, error: Pointer, errorBytes: number): Pointer
  tinyasr_session_set_context(session: Pointer, title: Pointer, description: Pointer, caption: Pointer, score: number): void
  tinyasr_session_push(session: Pointer, pcm: Pointer, samples: number): Pointer
  tinyasr_session_finish(session: Pointer): Pointer
  tinyasr_session_free(session: Pointer): void
  tinyasr_file_new(models: Pointer, lang: Pointer, beam: number, error: Pointer, errorBytes: number): Pointer
  tinyasr_file_set_context(file: Pointer, title: Pointer, description: Pointer, caption: Pointer, score: number): void
  tinyasr_file_push(file: Pointer, pcm: Pointer, samples: number): void
  tinyasr_file_finish(file: Pointer): void
  tinyasr_file_next(file: Pointer): Pointer
  tinyasr_file_position(file: Pointer): number
  tinyasr_file_free(file: Pointer): void
  tinylid_load(model: Pointer, bytes: number): Pointer
  tinylid_set_vad(model: Pointer, vad: Pointer, bytes: number): number
  tinylid_set_parallel_for(model: Pointer, parallelFor: number, user: Pointer, threads: number): void
  tinylid_speech(model: Pointer, audio: Pointer, samples: number, out: Pointer): bigint
  tinylid_detect(model: Pointer, audio: Pointer, samples: number, candidates: Pointer, lang: Pointer, langBytes: number, p: Pointer): number
}

export type HelperInit = {
  module: WebAssembly.Module
  memory: WebAssembly.Memory
  /** Step, task count, next task, helpers done, task, context. */
  control: Int32Array
  stackTop: Pointer
  tls: Pointer
  spin: number
}

/** Checks before a waiting thread sleeps: the next step usually comes within microseconds. */
const SPIN = 2000
const STACK = 1 << 20
/** The limits the threaded build was linked with. */
const MEMORY_PAGES = { initial: 1024, maximum: 16384 }

const now = () => performance.now() / 1000

export async function loadWasm(): Promise<{ exports: Exports; threads: number }> {
  const threads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1
  if (threads > 1) {
    try {
      const module = (await compile(threadedRelaxed)) ?? (await compile(threaded))
      if (module) return { exports: await startThreads(module, threads), threads }
    } catch (error) {
      console.warn("Using one thread:", error)
    }
  }
  const module = (await compile(relaxed)) ?? (await compile(plain))
  if (!module) throw new Error("This browser can't run the recognizer: it needs WebAssembly with SIMD.")
  const { exports } = await WebAssembly.instantiate(module, { env: { now } })
  return { exports: exports as unknown as Exports, threads: 1 }
}

/** Null when the browser lacks a feature the build uses. */
async function compile(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`${url}: ${response.status}`)
  const bytes = await response.arrayBuffer()
  return WebAssembly.validate(bytes) ? WebAssembly.compile(bytes) : null
}

async function startThreads(module: WebAssembly.Module, threads: number) {
  const memory = new WebAssembly.Memory({ ...MEMORY_PAGES, shared: true })
  const control = new Int32Array(new SharedArrayBuffer(24))
  const helperCount = threads - 1

  function parallel_for(count: number, task: number, context: Pointer) {
    control[1] = count
    control[4] = task
    control[5] = context
    Atomics.store(control, 2, 0)
    Atomics.store(control, 3, 0)
    Atomics.add(control, 0, 1)
    Atomics.notify(control, 0)
    for (;;) {
      const index = Atomics.add(control, 2, 1)
      if (index >= count) break
      exports.tinyasr_web_task!(task, context, index)
    }
    // Every helper reports once per step, so the context is unused once this returns.
    for (let tries = 0; ; tries++) {
      const done = Atomics.load(control, 3)
      if (done >= helperCount) return
      if (tries > SPIN) Atomics.wait(control, 3, done, 1)
    }
  }

  const instance = await WebAssembly.instantiate(module, { env: { memory, now, parallel_for } })
  const exports = { ...instance.exports, memory } as unknown as Exports & { __tls_size: WebAssembly.Global }
  const helpers = Array.from(
    { length: helperCount },
    () => new Worker(new URL("./helper.ts", import.meta.url), { type: "module" }),
  )
  const start = (helper: Worker) =>
    new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("a helper thread didn't start")), 10_000)
      helper.onerror = () => reject(new Error("a helper thread failed"))
      helper.onmessage = () => {
        clearTimeout(timeout)
        resolve()
      }
      const stackTop = exports.tinyasr_alloc(STACK) + STACK
      const tls = exports.tinyasr_alloc(exports.__tls_size.value)
      helper.postMessage({ module, memory, control, stackTop, tls, spin: SPIN } satisfies HelperInit)
    })
  try {
    await Promise.all(helpers.map(start))
  } catch (error) {
    for (const helper of helpers) helper.terminate()
    throw error
  }
  return exports
}

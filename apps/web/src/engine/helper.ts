// A helper thread: the same module on the shared memory, with its own stack and thread-local storage.
// It runs its share of every parallel step (see runParallel in wasm.ts). From TinyASR's web demo.
import type { HelperInit } from "./wasm"

onmessage = (event: MessageEvent<HelperInit>) => {
  const { module, memory, control, stackTop, tls, spin } = event.data
  const parallel_for = () => {
    throw new Error("nested parallel step")
  }
  const env = { memory, now: () => performance.now() / 1000, parallel_for }
  const exports = new WebAssembly.Instance(module, { env }).exports as Record<string, CallableFunction> & {
    __stack_pointer: WebAssembly.Global
  }
  exports.__stack_pointer.value = stackTop
  exports.__wasm_init_tls(tls)
  postMessage("up")

  let seen = 0
  for (;;) {
    for (let tries = 0; Atomics.load(control, 0) === seen; tries++) if (tries > spin) Atomics.wait(control, 0, seen)
    seen = Atomics.load(control, 0)
    const [, count, , , task, context] = control
    for (;;) {
      const index = Atomics.add(control, 2, 1)
      if (index >= count) break
      exports.tinyasr_web_task(task, context, index)
    }
    Atomics.add(control, 3, 1)
    Atomics.notify(control, 3)
  }
}

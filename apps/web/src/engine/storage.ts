import { MODEL_BASE, type ModelFile } from "./catalog"

const CACHE = "models"

/** Files this browser refused to store (storage full or blocked). They last until the page closes. */
export const unstored = new Map<string, Blob>()

const url = (name: string) => MODEL_BASE + name

async function openCache() {
  if (!("caches" in globalThis)) return null
  return caches.open(CACHE).catch(() => null)
}

export async function missingFiles(files: ModelFile[]): Promise<ModelFile[]> {
  const cache = await openCache()
  const stored = new Set((await cache?.keys())?.map((request) => request.url))
  return files.filter((file) => !stored.has(url(file.name)) && !unstored.has(file.name))
}

export async function download(file: ModelFile, signal: AbortSignal, onProgress: (bytes: number) => void) {
  const response = await fetch(url(file.name), { signal })
  if (!response.ok || !response.body) throw new Error(`Hugging Face answered ${response.status}`)
  const parts: Uint8Array<ArrayBuffer>[] = []
  let received = 0
  const reader = response.body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    parts.push(value)
    received += value.length
    onProgress(received)
  }
  if (received !== file.bytes) throw new Error("The download was incomplete")

  const blob = new Blob(parts)
  const cache = await openCache()
  try {
    if (!cache) throw new Error("no cache")
    await cache.put(url(file.name), new Response(blob))
  } catch {
    unstored.set(file.name, blob)
  }
}

/** The unpacked file. */
export async function readFile(name: string): Promise<Uint8Array<ArrayBuffer>> {
  const cache = await openCache()
  const stored = (await cache?.match(url(name)))?.body ?? unstored.get(name)?.stream()
  if (!stored) throw new Error(`${name} is no longer stored in this browser. Reload the page to download it again.`)
  const unpacked = stored.pipeThrough(new DecompressionStream("gzip"))
  return new Uint8Array(await new Response(unpacked).arrayBuffer())
}

/** Deletes everything except the given files, including files of an older model revision. */
export async function keepOnly(files: ModelFile[]) {
  const names = new Set(files.map((file) => file.name))
  const urls = new Set(files.map((file) => url(file.name)))
  for (const name of unstored.keys()) if (!names.has(name)) unstored.delete(name)
  const cache = await openCache()
  if (!cache) return
  const requests = await cache.keys()
  await Promise.all(requests.filter((request) => !urls.has(request.url)).map((request) => cache.delete(request)))
}

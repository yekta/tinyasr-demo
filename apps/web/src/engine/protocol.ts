export type Word = { text: string; start: number; end: number; join?: boolean }

/** What TinyASR reports about live audio (tinyasr.h). */
export type RecognizerEvent =
  | { type: "commit" | "replace"; words: Word[] }
  | { type: "partial"; open: Word[]; tail: Word[] }
  | { type: "eou"; at: number; p: number }

export type TakeOptions = {
  take: number
  /** One code: recognize in it. Several: detect which of them is spoken. */
  codes: string[]
  /** Names and rare words to favor, already formatted with `biasText`. */
  words: string
}

export type ToWorker =
  | { type: "files"; unstored: Map<string, Blob> }
  | { type: "prepare"; codes: string[] }
  | ({ type: "start" } & TakeOptions)
  | { type: "audio"; samples: Float32Array<ArrayBuffer> }
  | { type: "stop" }
  | ({ type: "file"; samples: Float32Array<ArrayBuffer> } & TakeOptions)
  | { type: "cancel"; take: number }

export type FromWorker =
  | { type: "ready"; threads: number }
  /** Confidence is null when the user chose the language. */
  | { type: "language"; take: number; code: string; confidence: number | null }
  | { type: "events"; take: number; events: RecognizerEvent[]; reset?: boolean }
  | { type: "progress"; take: number; progress: number }
  /** `wav` is the recording the microphone made; `speed` is how many times faster than real time a file went. */
  | { type: "finished"; take: number; wav?: Blob; speed?: number }
  | { type: "error"; message: string }

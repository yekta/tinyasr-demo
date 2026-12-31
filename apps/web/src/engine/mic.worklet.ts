// Turns the microphone's own sample rate into 16 kHz and posts 40 ms pieces.

declare const sampleRate: number
declare class AudioWorkletProcessor {
  readonly port: MessagePort
}
declare function registerProcessor(name: string, processor: new () => AudioWorkletProcessor): void

const TARGET_RATE = 16000
const PIECE = 640
/** Zero crossings of the low-pass filter on each side, and how finely its position is rounded. */
const CROSSINGS = 12
const PHASES = 512

const ratio = sampleRate / TARGET_RATE
const cutoff = Math.min(1, 1 / ratio) * 0.95
const reach = Math.ceil(CROSSINGS / cutoff)

/** A windowed sinc for one fractional position, scaled so silence and full level stay as they are. */
function makeFilter(phase: number) {
  const taps = Float32Array.from({ length: 2 * reach }, (_, index) => {
    const distance = index - reach + 1 - phase
    if (Math.abs(distance) >= reach) return 0
    const x = Math.PI * distance * cutoff
    const window = 0.5 + 0.5 * Math.cos((Math.PI * distance) / reach)
    return (x === 0 ? 1 : Math.sin(x) / x) * window
  })
  const sum = taps.reduce((total, tap) => total + tap, 0)
  return taps.map((tap) => tap / sum)
}

const filters = Array.from({ length: PHASES }, (_, index) => makeFilter(index / PHASES))

class MicProcessor extends AudioWorkletProcessor {
  private input = new Float32Array(2 * reach)
  private position = reach
  private piece = new Float32Array(PIECE)
  private filled = 0

  process([[channel]]: Float32Array[][]) {
    if (!channel) return true
    const input = new Float32Array(this.input.length + channel.length)
    input.set(this.input)
    input.set(channel, this.input.length)

    while (Math.floor(this.position) + reach < input.length) {
      const whole = Math.floor(this.position)
      const filter = filters[Math.floor((this.position - whole) * PHASES)]
      let sample = 0
      for (let tap = 0; tap < filter.length; tap++) sample += input[whole - reach + 1 + tap] * filter[tap]
      this.add(sample)
      this.position += ratio
    }
    const used = Math.floor(this.position) - reach
    this.input = input.slice(used)
    this.position -= used
    return true
  }

  private add(sample: number) {
    this.piece[this.filled++] = sample
    if (this.filled < PIECE) return
    this.port.postMessage(this.piece, [this.piece.buffer])
    this.piece = new Float32Array(PIECE)
    this.filled = 0
  }
}

registerProcessor("mic", MicProcessor)

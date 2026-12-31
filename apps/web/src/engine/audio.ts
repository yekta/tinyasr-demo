import micWorklet from "./mic.worklet.ts?worker&url"

const SAMPLE_RATE = 16000

export type Mic = { label: string; close: () => void }

/** Opens the microphone and hands over 16 kHz pieces. The models expect audio without the browser's processing. */
export async function openMic(onSamples: (samples: Float32Array<ArrayBuffer>) => void): Promise<Mic> {
  // Everything is ready before the microphone opens, so the first word isn't lost.
  const context = new AudioContext()
  let stream: MediaStream | null = null
  const close = () => {
    for (const track of stream?.getTracks() ?? []) track.stop()
    void context.close()
  }
  try {
    await context.audioWorklet.addModule(micWorklet)
    const node = new AudioWorkletNode(context, "mic", { numberOfOutputs: 0 })
    node.port.onmessage = (event: MessageEvent<Float32Array<ArrayBuffer>>) => onSamples(event.data)
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    })
    context.createMediaStreamSource(stream).connect(node)
    await context.resume()
  } catch (error) {
    close()
    throw error
  }
  return { label: stream.getAudioTracks()[0]?.label || "the microphone", close }
}

/** Any audio or video the browser can play, as 16 kHz mono. */
export async function decodeAudio(file: Blob): Promise<Float32Array<ArrayBuffer>> {
  const context = new OfflineAudioContext(1, 1, SAMPLE_RATE)
  const audio = await context.decodeAudioData(await file.arrayBuffer())
  const mono = new Float32Array(audio.length)
  for (let channel = 0; channel < audio.numberOfChannels; channel++) {
    const samples = audio.getChannelData(channel)
    for (let index = 0; index < samples.length; index++) mono[index] += samples[index] / audio.numberOfChannels
  }
  return mono
}

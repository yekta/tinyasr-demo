/** 16-bit mono samples as a WAV file. */
export function wavBlob(chunks: Int16Array<ArrayBuffer>[], sampleRate: number) {
  const bytes = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0)
  const header = new DataView(new ArrayBuffer(44))
  const tag = (offset: number, text: string) => {
    for (const [index, letter] of [...text].entries()) header.setUint8(offset + index, letter.charCodeAt(0))
  }
  tag(0, "RIFF")
  header.setUint32(4, 36 + bytes, true)
  tag(8, "WAVEfmt ")
  header.setUint32(16, 16, true)
  header.setUint16(20, 1, true)
  header.setUint16(22, 1, true)
  header.setUint32(24, sampleRate, true)
  header.setUint32(28, sampleRate * 2, true)
  header.setUint16(32, 2, true)
  header.setUint16(34, 16, true)
  tag(36, "data")
  header.setUint32(40, bytes, true)
  return new Blob([header, ...chunks], { type: "audio/wav" })
}

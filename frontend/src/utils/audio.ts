/**
 * Encodes mono Float32 PCM chunks into a 16-bit uncompressed WAV ArrayBuffer.
 * Matches the wire format expected by POST /api/speech (and static/index.html).
 */
export function encodeWavPcm16(chunks: Float32Array[], sampleRate: number): ArrayBuffer {
  const totalSamples = chunks.reduce((sum, chunk) => sum + chunk.length, 0)
  const buffer = new ArrayBuffer(44 + totalSamples * 2)
  const view = new DataView(buffer)

  const writeAscii = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i))
    }
  }

  writeAscii(0, 'RIFF')
  view.setUint32(4, 36 + totalSamples * 2, true)
  writeAscii(8, 'WAVEfmt ')
  view.setUint32(16, 16, true) // PCM subchunk size
  view.setUint16(20, 1, true) // PCM audio format
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * 2, true) // byte rate (sampleRate * channels * 2)
  view.setUint16(32, 2, true) // block align (channels * 2)
  view.setUint16(34, 16, true) // bits per sample
  writeAscii(36, 'data')
  view.setUint32(40, totalSamples * 2, true)

  let offset = 44
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      const clamped = Math.max(-1, Math.min(1, chunk[i]))
      view.setInt16(offset, clamped * 32767, true)
      offset += 2
    }
  }

  return buffer
}

export async function recordSpeechWav(
  durationSec: number,
  onTick?: (remainingSec: number) => void,
): Promise<ArrayBuffer> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('Microphone access is not available in this browser (HTTPS or localhost required).')
  }

  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const audioCtx = new AudioContext()
  const source = audioCtx.createMediaStreamSource(stream)
  // Reuses ScriptProcessor capture logic from static/index.html for parity.
  const processor = audioCtx.createScriptProcessor(4096, 1, 1)
  const chunks: Float32Array[] = []

  processor.onaudioprocess = (event) => {
    chunks.push(event.inputBuffer.getChannelData(0).slice())
  }

  source.connect(processor)
  processor.connect(audioCtx.destination)

  let timer: number | undefined
  try {
    let remaining = durationSec
    onTick?.(remaining)
    await new Promise<void>((resolve) => {
      timer = window.setInterval(() => {
        remaining -= 1
        onTick?.(Math.max(0, remaining))
        if (remaining <= 0) {
          window.clearInterval(timer)
          resolve()
        }
      }, 1000)
    })
    return encodeWavPcm16(chunks, audioCtx.sampleRate)
  } finally {
    if (timer !== undefined) window.clearInterval(timer)
    processor.disconnect()
    source.disconnect()
    stream.getTracks().forEach((track) => track.stop())
    await audioCtx.close()
  }
}

export function pickSupportedVideoMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return undefined
  }
  const candidates = ['video/webm;codecs=vp8', 'video/webm']
  return candidates.find((type) => MediaRecorder.isTypeSupported(type))
}

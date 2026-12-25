import { describe, expect, it } from 'vitest'
import { encodeWavPcm16 } from './audio'

describe('encodeWavPcm16', () => {
  it('writes a valid mono 16-bit PCM WAV header and clamped samples', () => {
    const chunk1 = new Float32Array([0, 0.5, 2.0])
    const chunk2 = new Float32Array([-0.5, -2.0])
    const buffer = encodeWavPcm16([chunk1, chunk2], 16000)
    const view = new DataView(buffer)

    const ascii = (start: number, len: number) =>
      Array.from({ length: len }, (_, i) => String.fromCharCode(view.getUint8(start + i))).join('')

    expect(buffer.byteLength).toBe(44 + 5 * 2)
    expect(ascii(0, 4)).toBe('RIFF')
    expect(view.getUint32(4, true)).toBe(36 + 5 * 2)
    expect(ascii(8, 8)).toBe('WAVEfmt ')
    expect(view.getUint16(20, true)).toBe(1) // PCM
    expect(view.getUint16(22, true)).toBe(1) // mono
    expect(view.getUint32(24, true)).toBe(16000)
    expect(view.getUint32(28, true)).toBe(32000)
    expect(view.getUint16(32, true)).toBe(2)
    expect(view.getUint16(34, true)).toBe(16)
    expect(ascii(36, 4)).toBe('data')
    expect(view.getUint32(40, true)).toBe(5 * 2)

    expect(view.getInt16(44, true)).toBe(0)
    expect(view.getInt16(48, true)).toBe(32767)
    expect(view.getInt16(52, true)).toBe(-32767)
  })
})

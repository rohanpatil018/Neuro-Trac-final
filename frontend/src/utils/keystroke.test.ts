import { describe, expect, it } from 'vitest'
import { countWords, KeystrokeRecorder } from './keystroke'

describe('KeystrokeRecorder', () => {
  it('captures [down, up, isBackspace], ignores repeats, and handles timestamp 0', () => {
    const rec = new KeystrokeRecorder()
    rec.onKeyDown('KeyA', 0, false)
    rec.onKeyDown('KeyA', 50, true) // repeat ignored
    rec.onKeyUp('KeyA', 'a', 100)

    rec.onKeyDown('Backspace', 200, false)
    rec.onKeyUp('Backspace', 'Backspace', 280)

    expect(rec.getKeys()).toEqual([
      [0, 100, 0],
      [200, 280, 1],
    ])
    expect(rec.getElapsedSeconds()).toBeCloseTo(0.28)

    rec.reset()
    expect(rec.getKeys()).toEqual([])
    expect(rec.getElapsedSeconds()).toBe(0)
  })

  it('ignores keyup without a matching keydown', () => {
    const rec = new KeystrokeRecorder()
    rec.onKeyUp('KeyZ', 'z', 500)
    expect(rec.getKeys()).toEqual([])
  })
})

describe('countWords', () => {
  it('counts words using the same pattern as the backend', () => {
    expect(countWords("I went to the market, and it's sunny!")).toBe(8)
    expect(countWords('   ... --- ')).toBe(0)
  })
})

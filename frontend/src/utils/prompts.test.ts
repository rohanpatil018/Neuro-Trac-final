import { describe, expect, it } from 'vitest'
import { EYES_PROMPT, pickNextPrompt, SPEECH_PROMPTS, TYPING_PROMPTS } from './prompts'

describe('prompt selection', () => {
  it('provides 8 speech prompts, 8 typing prompts, and 1 fixed eyes centre-dot prompt', () => {
    expect(SPEECH_PROMPTS).toHaveLength(8)
    expect(TYPING_PROMPTS).toHaveLength(8)
    expect(EYES_PROMPT.id).toBe('eyes_center_dot')
    expect(SPEECH_PROMPTS.every((p) => p.text.toLowerCase().startsWith('describe'))).toBe(true)
    expect(new Set(SPEECH_PROMPTS.map((p) => p.id)).size).toBe(8)
    expect(new Set(TYPING_PROMPTS.map((p) => p.id)).size).toBe(8)
  })

  it('never repeats the last speech or typing prompt', () => {
    for (const last of SPEECH_PROMPTS) {
      for (const r of [0, 0.25, 0.5, 0.75, 0.99]) {
        expect(pickNextPrompt('speech', last.id, () => r).id).not.toBe(last.id)
      }
    }
    for (const last of TYPING_PROMPTS) {
      for (const r of [0, 0.25, 0.5, 0.75, 0.99]) {
        expect(pickNextPrompt('text', last.id, () => r).id).not.toBe(last.id)
      }
    }
  })

  it('always returns the centre dot prompt for eyes', () => {
    expect(pickNextPrompt('eyes', EYES_PROMPT.id, () => 0.4).id).toBe('eyes_center_dot')
  })
})

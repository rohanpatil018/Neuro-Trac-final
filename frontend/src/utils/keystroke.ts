import type { KeystrokeEvent } from '../types/api'

/**
 * Pure keystroke timing collector matching static/index.html capture logic:
 * records [down_ms, up_ms, is_backspace] tuples while ignoring key repeats.
 */
export class KeystrokeRecorder {
  private keys: KeystrokeEvent[] = []
  private down = new Map<string, number>()
  private startMs: number | null = null

  onKeyDown(code: string, nowMs: number = performance.now(), repeat = false): void {
    if (repeat) return
    if (this.startMs === null) {
      this.startMs = nowMs
    }
    if (!this.down.has(code)) {
      this.down.set(code, nowMs)
    }
  }

  onKeyUp(code: string, key: string, nowMs: number = performance.now()): void {
    const downMs = this.down.get(code)
    if (downMs === undefined) return
    this.keys.push([downMs, nowMs, key === 'Backspace' ? 1 : 0])
    this.down.delete(code)
  }

  getKeys(): KeystrokeEvent[] {
    return [...this.keys]
  }

  getElapsedSeconds(): number {
    if (this.keys.length === 0 || this.startMs === null) return 0
    const lastUp = this.keys[this.keys.length - 1][1]
    return Math.max(0, (lastUp - this.startMs) / 1000)
  }

  reset(): void {
    this.keys = []
    this.down.clear()
    this.startMs = null
  }
}

export function countWords(text: string): number {
  const matches = text.toLowerCase().match(/[a-z']+/g)
  return matches ? matches.length : 0
}

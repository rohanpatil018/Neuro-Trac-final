import '@testing-library/jest-dom/vitest'

// Minimal ResizeObserver mock for Recharts in jsdom
if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}

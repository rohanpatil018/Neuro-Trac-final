export const env = {
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL ?? '').trim(),
  useMocks: String(import.meta.env.VITE_USE_MOCKS ?? 'false').toLowerCase() === 'true',
} as const

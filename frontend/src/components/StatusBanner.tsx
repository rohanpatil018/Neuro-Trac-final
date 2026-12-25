import { useSessionStore } from '../store/sessionStore'

export function StatusBanner() {
  const { statusMessage, errorMessage, setFeedback } = useSessionStore()
  if (!statusMessage && !errorMessage) return null

  if (errorMessage) {
    return (
      <div
        role="alert"
        className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
      >
        <span>{errorMessage}</span>
        <button
          type="button"
          onClick={() => setFeedback(null, null)}
          className="shrink-0 text-xs font-medium text-rose-700 underline hover:text-rose-900"
        >
          Dismiss
        </button>
      </div>
    )
  }

  return (
    <div
      role="status"
      className="flex items-start justify-between gap-3 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-700"
    >
      <span>{statusMessage}</span>
      <button
        type="button"
        onClick={() => setFeedback(null, null)}
        className="shrink-0 text-xs font-medium text-brand-700 underline hover:text-brand-600"
      >
        Dismiss
      </button>
    </div>
  )
}

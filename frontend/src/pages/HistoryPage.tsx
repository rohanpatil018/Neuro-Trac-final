import { useEffect, useState } from 'react'
import { PlotlyZScoreHeatmap } from '../components/PlotlyZScoreHeatmap'
import { useSessionStore } from '../store/sessionStore'
import type { ModuleName } from '../types/api'
import {
  formatFeatureName,
  formatTimestamp,
  getStatusBadgeClass,
  MODULE_LABELS,
  MODULE_ORDER,
} from '../utils/format'

export function HistoryPage() {
  const { token, participant, report, loadingReport, loadReport, removeParticipantData } =
    useSessionStore()
  const [filter, setFilter] = useState<'all' | ModuleName>('all')
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null)

  useEffect(() => {
    if (token && participant.trim()) {
      void loadReport()
    }
  }, [token, participant, loadReport])

  const history = report?.history ?? []
  const filtered = filter === 'all' ? history : history.filter((item) => item.module === filter)

  async function handleConfirmDelete() {
    const ok = await removeParticipantData()
    if (ok) {
      setConfirmingDelete(false)
      setExpandedIndex(null)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">History for {participant || '—'}</h2>
          <p className="text-sm text-slate-600">
            Inspect session records, z-score patterns, or permanently delete participant data.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadReport()}
            disabled={loadingReport || !token || !participant.trim()}
            className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loadingReport ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">Z-score overview (interactive)</h3>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', ...MODULE_ORDER] as const).map((mod) => (
              <button
                key={mod}
                type="button"
                onClick={() => {
                  setFilter(mod)
                  setExpandedIndex(null)
                }}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  filter === mod
                    ? 'bg-brand-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {mod === 'all' ? 'All modules' : MODULE_LABELS[mod]}
              </button>
            ))}
          </div>
        </div>
        <PlotlyZScoreHeatmap items={filtered} />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="mb-3 text-sm font-semibold text-slate-900">
          Sessions ({filtered.length})
        </h3>
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">No matching sessions found.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((item, idx) => {
              const isOpen = expandedIndex === idx
              return (
                <div key={`${item.ts}-${item.module}-${idx}`} className="py-3">
                  <button
                    type="button"
                    onClick={() => setExpandedIndex(isOpen ? null : idx)}
                    className="flex w-full flex-wrap items-center justify-between gap-2 text-left"
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-xs font-mono text-slate-400">#{idx + 1}</span>
                      <span className="font-medium text-slate-900">{MODULE_LABELS[item.module]}</span>
                      <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-600">
                        {item.prompt_id ?? '—'}
                      </span>
                      <span className="text-xs text-slate-500">{formatTimestamp(item.ts)}</span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-xs font-medium ${getStatusBadgeClass(item.status)}`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-sm">
                      <span className="tabular-nums text-slate-700">
                        Score: <strong>{item.score ?? '–'}</strong>
                      </span>
                      <span className="text-xs font-medium text-brand-700">
                        {isOpen ? 'Hide details' : 'Details'}
                      </span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="mt-3 rounded-lg bg-slate-50 p-3 text-xs">
                      <div className="grid gap-2 sm:grid-cols-2 md:grid-cols-3">
                        {Object.entries(item.features).map(([k, v]) => (
                          <div key={k} className="rounded border border-slate-200 bg-white px-2.5 py-1.5">
                            <p className="text-slate-500">{formatFeatureName(k)}</p>
                            <p className="font-medium tabular-nums text-slate-900">
                              {v === null ? 'unavailable' : Number(v.toFixed(3))}
                              {k in item.z && (
                                <span className="ml-2 text-slate-500">(z {item.z[k]})</span>
                              )}
                            </p>
                          </div>
                        ))}
                      </div>
                      {item.persistent.length > 0 && (
                        <p className="mt-2 font-medium text-amber-800">
                          Persistent in 2 sessions: {item.persistent.map(formatFeatureName).join(', ')}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className="rounded-xl border border-rose-200 bg-rose-50/50 p-5">
        <h3 className="text-sm font-semibold text-rose-900">Delete participant data</h3>
        <p className="mt-1 text-sm text-rose-800">
          Permanently removes all stored sessions for <strong>{participant || '—'}</strong> from the backend database.
        </p>

        {!confirmingDelete ? (
          <button
            type="button"
            disabled={!token || !participant.trim() || loadingReport}
            onClick={() => setConfirmingDelete(true)}
            className="mt-3 min-h-[40px] rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Delete participant data
          </button>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-rose-900">
              Confirm permanent deletion for {participant}?
            </span>
            <button
              type="button"
              disabled={loadingReport}
              onClick={() => void handleConfirmDelete()}
              className="min-h-[40px] rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white hover:bg-rose-800 disabled:opacity-50"
            >
              Yes, delete all data
            </button>
            <button
              type="button"
              onClick={() => setConfirmingDelete(false)}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        )}
      </section>
    </div>
  )
}

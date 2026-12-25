import { useCallback, useEffect, useState } from 'react'
import { extractErrorMessage, fetchQualityReport } from '../api/client'
import { useSessionStore } from '../store/sessionStore'
import type { ModuleName, QualityReportResponse } from '../types/api'
import { formatTimestamp, MODULE_LABELS, MODULE_ORDER } from '../utils/format'

export function QualityPage() {
  const { token, participant, setFeedback } = useSessionStore()
  const [data, setData] = useState<QualityReportResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [moduleFilter, setModuleFilter] = useState<'all' | ModuleName>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'accepted' | 'rejected'>('all')

  const load = useCallback(async () => {
    if (!token || !participant.trim()) return
    setLoading(true)
    try {
      const res = await fetchQualityReport(participant.trim(), token)
      setData(res)
    } catch (err) {
      setFeedback(null, extractErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [token, participant, setFeedback])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = (data?.items ?? []).filter((item) => {
    if (moduleFilter !== 'all' && item.module !== moduleFilter) return false
    if (statusFilter === 'accepted' && !item.ok) return false
    if (statusFilter === 'rejected' && item.ok) return false
    return true
  })

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Data Quality for {participant || '—'}
          </h2>
          <p className="text-sm text-slate-600">
            Rejected recordings are never saved — only quality status and rejection reasons are logged.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading || !participant.trim()}
          className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Total checks</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
            {data?.total ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium tracking-wide text-emerald-700 uppercase">Accepted</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-emerald-800">
            {data?.accepted ?? 0}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium tracking-wide text-rose-700 uppercase">Rejected</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-rose-800">
            {data?.rejected ?? 0}
          </p>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', ...MODULE_ORDER] as const).map((mod) => (
              <button
                key={mod}
                type="button"
                onClick={() => setModuleFilter(mod)}
                className={`rounded-full px-3 py-1 text-xs font-medium ${
                  moduleFilter === mod
                    ? 'bg-navy-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {mod === 'all' ? 'All modules' : MODULE_LABELS[mod]}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'accepted', 'rejected'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${
                  statusFilter === st
                    ? 'bg-navy-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            No quality log entries match the current filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 uppercase">
                  <th className="py-2 pr-3">Time</th>
                  <th className="px-3 py-2">Module</th>
                  <th className="px-3 py-2">Version</th>
                  <th className="px-3 py-2">Outcome</th>
                  <th className="py-2 pl-3">Reasons</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-xs text-slate-600">
                      {formatTimestamp(item.ts)}
                    </td>
                    <td className="px-3 py-2.5 font-medium text-slate-900">
                      {MODULE_LABELS[item.module]}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs text-slate-500">
                      v{item.version}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                          item.ok
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-rose-200 bg-rose-50 text-rose-800'
                        }`}
                      >
                        {item.ok ? 'Accepted' : 'Rejected'}
                      </span>
                    </td>
                    <td className="py-2.5 pl-3 text-xs text-slate-700">
                      {item.ok || item.reasons.length === 0 ? '—' : item.reasons.join('; ')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

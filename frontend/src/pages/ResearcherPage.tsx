import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { extractErrorMessage, fetchParticipants } from '../api/client'
import { useSessionStore } from '../store/sessionStore'
import type { ParticipantSummaryItem } from '../types/api'
import { formatTimestamp, MODULE_LABELS } from '../utils/format'

export function ResearcherPage() {
  const { token, participant, setSessionConfig, setFeedback } = useSessionStore()
  const [items, setItems] = useState<ParticipantSummaryItem[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const load = useCallback(async () => {
    if (!token) return
    setLoading(true)
    try {
      const res = await fetchParticipants(token)
      setItems(res.participants)
    } catch (err) {
      setFeedback(null, extractErrorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [token, setFeedback])

  useEffect(() => {
    void load()
  }, [load])

  const filtered = items.filter((item) =>
    item.participant_id.toLowerCase().includes(query.trim().toLowerCase()),
  )

  function openParticipant(pid: string, route: '/results' | '/history' | '/quality') {
    setSessionConfig({ participant: pid })
    navigate(route)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Researcher — Participants</h2>
          <p className="text-sm text-slate-600">
            Select a pseudonymous participant ID to inspect baseline results, history, or data quality.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          {loading ? 'Refreshing…' : 'Refresh'}
        </button>
      </div>

      <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4">
          <label htmlFor="participant-search" className="sr-only">
            Filter participants
          </label>
          <input
            id="participant-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by participant ID…"
            className="min-h-[40px] w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy-700 focus:ring-2 focus:ring-navy-200 focus:outline-none"
          />
        </div>

        {filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">
            No participants recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 uppercase">
                  <th className="py-2 pr-3">Participant ID</th>
                  <th className="px-3 py-2">Sessions</th>
                  <th className="px-3 py-2">Accepted</th>
                  <th className="px-3 py-2">Rejected</th>
                  <th className="px-3 py-2">Modules</th>
                  <th className="px-3 py-2">Last activity</th>
                  <th className="py-2 pl-3 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  const isActive = item.participant_id === participant
                  return (
                    <tr key={item.participant_id} className={isActive ? 'bg-navy-50/50' : ''}>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900">
                        {item.participant_id}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums">{item.session_count}</td>
                      <td className="px-3 py-2.5 tabular-nums text-emerald-800">
                        {item.accepted_count}
                      </td>
                      <td className="px-3 py-2.5 tabular-nums text-rose-800">
                        {item.rejected_count}
                      </td>
                      <td className="px-3 py-2.5 text-xs text-slate-600">
                        {item.modules_present.length > 0
                          ? item.modules_present.map((m) => MODULE_LABELS[m]).join(', ')
                          : '—'}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap text-xs text-slate-500">
                        {item.latest_ts ? formatTimestamp(item.latest_ts) : '—'}
                      </td>
                      <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => openParticipant(item.participant_id, '/results')}
                            className="rounded-md bg-navy-900 px-2.5 py-1 text-xs font-medium text-white hover:bg-navy-800"
                          >
                            Results
                          </button>
                          <button
                            type="button"
                            onClick={() => openParticipant(item.participant_id, '/history')}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            History
                          </button>
                          <button
                            type="button"
                            onClick={() => openParticipant(item.participant_id, '/quality')}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Quality
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

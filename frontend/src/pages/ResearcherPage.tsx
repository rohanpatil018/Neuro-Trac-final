import { useCallback, useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import {
  downloadReportPdf,
  extractErrorMessage,
  fetchExperimentalPrediction,
  fetchParticipants,
} from '../api/client'
import { useSessionStore } from '../store/sessionStore'
import type { ExperimentalModelResponse, ParticipantSummaryItem } from '../types/api'
import { formatFeatureName, formatTimestamp, MODULE_LABELS } from '../utils/format'

export function ResearcherPage() {
  const { token, participant, setSessionConfig, setFeedback } = useSessionStore()
  const [items, setItems] = useState<ParticipantSummaryItem[]>([])
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [expLoading, setExpLoading] = useState(false)
  const [expData, setExpData] = useState<ExperimentalModelResponse | null>(null)
  const [pdfBusy, setPdfBusy] = useState(false)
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

  const loadExperimental = useCallback(
    async (pid: string) => {
      if (!token || !pid.trim()) {
        setExpData(null)
        return
      }
      setExpLoading(true)
      try {
        const res = await fetchExperimentalPrediction(pid.trim(), token)
        setExpData(res)
      } catch (err) {
        setExpData(null)
        setFeedback(null, extractErrorMessage(err))
      } finally {
        setExpLoading(false)
      }
    },
    [token, setFeedback],
  )

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    void loadExperimental(participant)
  }, [participant, loadExperimental])

  const filtered = items.filter((item) =>
    item.participant_id.toLowerCase().includes(query.trim().toLowerCase()),
  )

  function openParticipant(pid: string, route: '/results' | '/history' | '/quality') {
    setSessionConfig({ participant: pid })
    navigate(route)
  }

  async function handlePdfDownload(pid: string) {
    if (!token || !pid.trim()) return
    setPdfBusy(true)
    try {
      await downloadReportPdf(pid.trim(), token)
    } catch (err) {
      setFeedback(null, extractErrorMessage(err))
    } finally {
      setPdfBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Researcher — Participants</h2>
          <p className="text-sm text-slate-600">
            Select a pseudonymous participant ID to inspect baseline results, history, data quality, or experimental model output.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void load()
            void loadExperimental(participant)
          }}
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
                  <th className="px-3 py-2">Latest prompt</th>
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
                        <button
                          type="button"
                          onClick={() => setSessionConfig({ participant: item.participant_id })}
                          className="underline decoration-slate-300 hover:decoration-navy-700"
                        >
                          {item.participant_id}
                        </button>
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
                      <td className="px-3 py-2.5 font-mono text-xs text-slate-600">
                        {item.latest_prompt_id ?? '—'}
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

      <section className="rounded-xl border border-amber-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-semibold text-slate-900">
                Experimental Keystroke Classifier — {participant || '—'}
              </h3>
              <span className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-900 uppercase">
                experimental
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              {expData?.note ??
                'Experimental research classifier output only. Kept separate from the personal baseline score. Not a diagnosis.'}
            </p>
          </div>
          <button
            type="button"
            disabled={pdfBusy || !participant.trim()}
            onClick={() => void handlePdfDownload(participant)}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            {pdfBusy ? 'Generating PDF…' : 'Download researcher PDF'}
          </button>
        </div>

        {expLoading ? (
          <p className="mt-4 text-sm text-slate-500">Loading experimental classifier output…</p>
        ) : !expData || !expData.available ? (
          <div className="mt-4 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-4 text-sm text-slate-700">
            <p className="font-medium">not available</p>
            {expData?.reason && <p className="mt-1 text-xs text-slate-500">{expData.reason}</p>}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-medium text-slate-500 uppercase">Model</p>
                <p className="mt-1 font-semibold text-slate-900">{expData.model_name}</p>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-medium text-slate-500 uppercase">
                  Experimental probability
                </p>
                <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900">
                  {expData.probability !== null ? `${(expData.probability * 100).toFixed(1)}%` : '—'}
                </p>
              </div>
            </div>

            {expData.shap.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs text-slate-600">
                  {expData.contribution_note ??
                    'Linear feature contributions in log-odds (coef * scaled_x). These are NOT exact SHAP values.'}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[440px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 uppercase">
                        <th className="py-2 pr-3">Feature</th>
                        <th className="px-3 py-2">Value</th>
                        <th className="px-3 py-2">Log-odds contrib.</th>
                        <th className="py-2 pl-3">Direction</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {expData.shap.map((row) => (
                        <tr key={row.feature}>
                          <td className="py-2 pr-3 font-medium text-slate-800">
                            {formatFeatureName(row.feature)}
                          </td>
                          <td className="px-3 py-2 tabular-nums">{row.value}</td>
                          <td className="px-3 py-2 tabular-nums">
                            {row.shap_value >= 0 ? `+${row.shap_value}` : row.shap_value}
                          </td>
                          <td className="py-2 pl-3 text-xs">
                            <span
                              className={`rounded-full border px-2 py-0.5 font-medium ${
                                row.direction === 'increases'
                                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                                  : 'border-navy-200 bg-navy-50 text-navy-700'
                              }`}
                            >
                              {row.direction}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}

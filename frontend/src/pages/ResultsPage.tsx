import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { downloadReportPdf, extractErrorMessage } from '../api/client'
import { BaselineProgressCard } from '../components/BaselineProgressCard'
import { useSessionStore } from '../store/sessionStore'
import {
  formatFeatureName,
  getStatusBadgeClass,
  MODULE_LABELS,
  MODULE_ORDER,
} from '../utils/format'

export function ResultsPage() {
  const { token, participant, report, loadingReport, loadReport, setFeedback } = useSessionStore()
  const [pdfBusy, setPdfBusy] = useState(false)

  useEffect(() => {
    if (token && participant.trim()) {
      void loadReport()
    }
  }, [token, participant, loadReport])

  async function handleDownloadPdf() {
    if (!token || !participant.trim()) return
    setPdfBusy(true)
    try {
      await downloadReportPdf(participant.trim(), token)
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
          <h2 className="text-lg font-semibold text-slate-900">Results for {participant || '—'}</h2>
          <p className="text-sm text-slate-600">
            Baseline uses the first 5 good sessions per module. Scores are descriptive, not diagnostic.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handleDownloadPdf()}
            disabled={pdfBusy || !token || !participant.trim()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            {pdfBusy ? 'Generating PDF…' : 'Download PDF'}
          </button>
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

      {report && (
        <>
          <section className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Overall score</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
                {report.overall ?? '–'}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Status</p>
              <div className="mt-2">
                <span
                  className={`inline-block rounded-full border px-2.5 py-0.5 text-sm font-medium ${getStatusBadgeClass(report.status)}`}
                >
                  {report.status}
                </span>
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Modules scored</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900">
                {report.modules_used} / 3
              </p>
            </div>
          </section>

          <section className="flex flex-col gap-3">
            <h3 className="text-sm font-semibold tracking-wide text-slate-700 uppercase">
              Baseline progress per module
            </h3>
            <div className="grid gap-4 lg:grid-cols-3">
              {MODULE_ORDER.map((mod) => (
                <BaselineProgressCard
                  key={mod}
                  module={mod}
                  items={report.history.filter((item) => item.module === mod)}
                  showFeatures={false}
                />
              ))}
            </div>
          </section>

          {report.explanation.length > 0 && (
            <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-semibold text-slate-900">Plain-language summary</h3>
              <ul className="mt-2 space-y-2 text-sm text-slate-700">
                {report.explanation.map((line, i) => (
                  <li key={i} className="rounded-lg bg-slate-50 px-3 py-2">
                    {line}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {report.history.length === 0 ? (
            <section className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No accepted sessions recorded yet for this participant ID.
            </section>
          ) : (
            MODULE_ORDER.map((mod) => {
              const items = report.history.filter((item) => item.module === mod)
              if (items.length === 0) return null
              const latest = items[items.length - 1]
              const trendData = items.map((item, idx) => ({
                session: `#${idx + 1}`,
                score: item.score ?? 0,
              }))
              const maxScore = Math.max(4, ...trendData.map((d) => d.score))
              const whyData = latest.why.map((w) => ({
                ...w,
                label: formatFeatureName(w.feature),
              }))

              return (
                <section
                  key={mod}
                  className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-semibold text-slate-900">
                      {MODULE_LABELS[mod]} ({items.length}{' '}
                      {items.length === 1 ? 'session' : 'sessions'})
                    </h3>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${getStatusBadgeClass(latest.status)}`}
                    >
                      {latest.status}
                    </span>
                  </div>

                  {latest.persistent.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                      Persistent in 2 sessions: {latest.persistent.map(formatFeatureName).join(', ')}
                    </div>
                  )}

                  {/* Shows measured features even while baseline is building (sessions 1-5) */}
                  <BaselineProgressCard module={mod} items={items} showFeatures />

                  <div className="grid gap-6 lg:grid-cols-2">
                    <div>
                      <h4 className="mb-2 text-sm font-medium text-slate-700">Score by session</h4>
                      <div className="h-56 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={trendData} margin={{ top: 8, right: 16, left: -16, bottom: 4 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis dataKey="session" tick={{ fontSize: 12 }} />
                            <YAxis domain={[0, Math.ceil(maxScore)]} tick={{ fontSize: 12 }} />
                            <Tooltip />
                            <ReferenceLine y={2} stroke="#d97706" strokeDasharray="4 4" label="watch (2)" />
                            <ReferenceLine y={3} stroke="#be123c" strokeDasharray="4 4" label="notable (3)" />
                            <Line
                              type="monotone"
                              dataKey="score"
                              stroke="#1e3a5f"
                              strokeWidth={2.5}
                              dot={{ r: 4, fill: '#1e3a5f' }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    <div>
                      <h4 className="mb-2 text-sm font-medium text-slate-700">
                        Why this score (feature share %)
                      </h4>
                      {whyData.length === 0 ? (
                        <p className="rounded-lg bg-slate-50 px-3 py-6 text-center text-sm text-slate-500">
                          Feature attribution starts after 5 baseline sessions.
                        </p>
                      ) : (
                        <div className="h-56 w-full">
                          <ResponsiveContainer width="100%" height="100%">
                            <BarChart
                              data={whyData}
                              layout="vertical"
                              margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                            >
                              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                              <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fontSize: 12 }} />
                              <YAxis
                                type="category"
                                dataKey="label"
                                width={120}
                                tick={{ fontSize: 11 }}
                              />
                              <Tooltip />
                              <Bar dataKey="share_pct" fill="#1e3a5f" radius={[0, 4, 4, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      )}
                    </div>
                  </div>

                  {latest.why.length > 0 && (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs font-medium text-slate-500 uppercase">
                            <th className="py-2 pr-3">Feature</th>
                            <th className="px-3 py-2">Now</th>
                            <th className="px-3 py-2">Usual</th>
                            <th className="px-3 py-2">z</th>
                            <th className="px-3 py-2">Points</th>
                            <th className="py-2 pl-3 text-right">Share</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {latest.why.map((w) => (
                            <tr key={w.feature}>
                              <td className="py-2 pr-3 font-medium text-slate-800">
                                {formatFeatureName(w.feature)}
                              </td>
                              <td className="px-3 py-2 tabular-nums">{w.value}</td>
                              <td className="px-3 py-2 tabular-nums text-slate-600">{w.usual}</td>
                              <td className="px-3 py-2 tabular-nums">{w.z}</td>
                              <td className="px-3 py-2 tabular-nums">{w.points}</td>
                              <td className="py-2 pl-3 text-right tabular-nums">{w.share_pct}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )
            })
          )}
        </>
      )}
    </div>
  )
}

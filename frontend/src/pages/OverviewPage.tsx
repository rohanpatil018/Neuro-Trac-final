import { useEffect } from 'react'
import { ArrowRight, Eye, Keyboard, Mic, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BaselineProgressCard } from '../components/BaselineProgressCard'
import { useSessionStore } from '../store/sessionStore'
import type { ModuleName } from '../types/api'

const MODULES: {
  key: ModuleName
  to: string
  title: string
  description: string
  icon: typeof Mic
}[] = [
  {
    key: 'speech',
    to: '/speech',
    title: 'Speech Assessment',
    description: '20 s mono 16-bit PCM WAV recording (pitch, pause ratio, loudness variation).',
    icon: Mic,
  },
  {
    key: 'eyes',
    to: '/eyes',
    title: 'Eye Movement Assessment',
    description: '30 s webcam video (blink rate, duration, openness, center gaze %).',
    icon: Eye,
  },
  {
    key: 'text',
    to: '/typing',
    title: 'Typing Assessment',
    description: '50+ words / 200+ keystrokes (hold/gap timings, MATTR, repeats).',
    icon: Keyboard,
  },
]

export function OverviewPage() {
  const { token, participant, report, loadReport } = useSessionStore()

  useEffect(() => {
    if (token && participant.trim()) {
      void loadReport()
    }
  }, [token, participant, loadReport])

  const history = report?.history ?? []

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">
            Session overview for {participant || '—'}
          </h2>
          <p className="text-sm text-slate-600">
            Complete 5 accepted sessions per module to establish your personal baseline.
          </p>
        </div>
        <Link
          to="/quality"
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <ShieldCheck className="h-4 w-4 text-navy-700" aria-hidden="true" />
          Data Quality
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        {MODULES.map(({ key, to, title, description, icon: Icon }) => (
          <Link
            key={key}
            to={to}
            className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-colors hover:border-navy-400"
          >
            <div>
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-navy-50 text-navy-800">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="mt-3 text-base font-semibold text-slate-900">{title}</h3>
              <p className="mt-1 text-sm text-slate-600">{description}</p>
            </div>
            <div className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-navy-800 group-hover:underline">
              Open {key === 'text' ? 'typing' : key}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </div>
          </Link>
        ))}
      </div>

      <section className="flex flex-col gap-4">
        <h3 className="text-sm font-semibold tracking-wide text-slate-700 uppercase">
          Baseline progress & latest measured features
        </h3>
        {MODULES.map(({ key }) => (
          <BaselineProgressCard
            key={key}
            module={key}
            items={history.filter((item) => item.module === key)}
            showFeatures
          />
        ))}
      </section>
    </div>
  )
}

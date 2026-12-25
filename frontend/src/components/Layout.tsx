import { NavLink, Outlet } from 'react-router-dom'
import { SessionBar } from './SessionBar'
import { StatusBanner } from './StatusBanner'

const navItems = [
  { to: '/', label: 'Capture', end: true },
  { to: '/results', label: 'Results', end: false },
  { to: '/history', label: 'History', end: false },
]

export function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">
              NT
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-semibold tracking-tight text-slate-900">NeuroTrace</h1>
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                  Research prototype · Not a diagnosis
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Tracks behavioural change against your own baseline (first 5 sessions).
              </p>
            </div>
          </div>

          <nav aria-label="Primary" className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `min-h-[36px] rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-white text-brand-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-6">
        <SessionBar />
        <StatusBanner />
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-slate-500">
          <span>
            Thresholds: &lt;2 usual · 2 to &lt;3 watch · 3+ notable (engineering cut-offs, not clinical cut-offs).
          </span>
          <span>Research prototype only — never diagnoses.</span>
        </div>
      </footer>
    </div>
  )
}

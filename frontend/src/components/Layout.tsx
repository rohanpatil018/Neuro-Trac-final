import {
  Activity,
  BarChart3,
  Clock,
  Eye,
  Keyboard,
  LogOut,
  Mic,
  ShieldCheck,
  Users,
} from 'lucide-react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useSessionStore } from '../store/sessionStore'
import { SessionBar } from './SessionBar'
import { StatusBanner } from './StatusBanner'

export function Layout() {
  const { user, logout } = useSessionStore()
  const navigate = useNavigate()

  const navItems = [
    { to: '/', label: 'Overview', icon: Activity, end: true },
    { to: '/speech', label: 'Speech', icon: Mic, end: false },
    { to: '/eyes', label: 'Eyes', icon: Eye, end: false },
    { to: '/typing', label: 'Typing', icon: Keyboard, end: false },
    { to: '/results', label: 'Results', icon: BarChart3, end: false },
    { to: '/history', label: 'History', icon: Clock, end: false },
    { to: '/quality', label: 'Data Quality', icon: ShieldCheck, end: false },
    ...(user?.role === 'researcher'
      ? [{ to: '/researcher', label: 'Researcher', icon: Users, end: false }]
      : []),
  ]

  function handleLogout() {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#f4f6f9]">
      <header className="sticky top-0 z-10 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 text-sm font-bold text-white">
              NT
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-semibold tracking-tight text-slate-900">
                  NeuroTrace
                </h1>
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                  Research prototype · Not a diagnosis
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Behavioural baseline tracking across speech, eyes, and typing.
              </p>
            </div>
          </div>

          {user && (
            <div className="flex items-center gap-3 text-sm">
              <div className="text-right">
                <p className="font-medium text-slate-900">{user.email}</p>
                <span className="inline-block rounded-full border border-navy-200 bg-navy-50 px-2 py-0.5 text-xs font-medium text-navy-700">
                  {user.role}
                </span>
              </div>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign out
              </button>
            </div>
          )}
        </div>

        <nav
          aria-label="Primary"
          className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2"
        >
          {navItems.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-navy-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`
              }
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-6">
        <SessionBar />
        <StatusBanner />
        <Outlet />
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-slate-500">
          <span>
            Thresholds: &lt;2 usual · 2 to &lt;3 watch · 3+ notable (engineering cut-offs, not clinical cut-offs).
          </span>
          <span>Research prototype only — never diagnoses.</span>
        </div>
      </footer>
    </div>
  )
}

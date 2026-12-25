import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useSessionStore } from '../store/sessionStore'
import type { Role } from '../types/api'

interface AuthFormValues {
  email: string
  password: string
  role: Role
  inviteCode: string
}

interface SessionFormValues {
  participant: string
  consent: boolean
}

export function SessionBar() {
  const { user, participant, consent, loadingAuth, setSessionConfig, login, register, logout } =
    useSessionStore()
  const [mode, setMode] = useState<'login' | 'register'>('login')

  const authForm = useForm<AuthFormValues>({
    defaultValues: { email: '', password: '', role: 'participant', inviteCode: '' },
  })
  const selectedRole = authForm.watch('role')

  const sessionForm = useForm<SessionFormValues>({
    defaultValues: { participant, consent },
    mode: 'onChange',
  })

  useEffect(() => {
    const subscription = sessionForm.watch((values) => {
      setSessionConfig({
        participant: values.participant ?? '',
        consent: Boolean(values.consent),
      })
    })
    return () => subscription.unsubscribe()
  }, [sessionForm, setSessionConfig])

  async function onAuthSubmit(values: AuthFormValues) {
    const ok =
      mode === 'login'
        ? await login(values.email, values.password)
        : await register(values.email, values.password, values.role, values.inviteCode)
    if (ok) {
      authForm.reset({ email: '', password: '', role: 'participant', inviteCode: '' })
    }
  }

  return (
    <section
      aria-label="Session settings"
      className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
    >
      {!user ? (
        <form
          onSubmit={authForm.handleSubmit(onAuthSubmit)}
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto] lg:items-end"
        >
          <div>
            <label
              htmlFor="auth-email"
              className="mb-1 block text-xs font-medium tracking-wide text-slate-600 uppercase"
            >
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              autoComplete="email"
              placeholder="researcher@example.org"
              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-200 focus:outline-none"
              {...authForm.register('email', { required: true })}
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="mb-1 block text-xs font-medium tracking-wide text-slate-600 uppercase"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              placeholder="At least 8 characters"
              className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-200 focus:outline-none"
              {...authForm.register('password', { required: true, minLength: 8 })}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={loadingAuth}
              className="min-h-[40px] rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {loadingAuth ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
            </button>
            <button
              type="button"
              onClick={() => setMode(mode === 'login' ? 'register' : 'login')}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              {mode === 'login' ? 'Register' : 'Back to sign in'}
            </button>
          </div>

          {mode === 'register' && (
            <>
              <div>
                <label
                  htmlFor="auth-role"
                  className="mb-1 block text-xs font-medium tracking-wide text-slate-600 uppercase"
                >
                  Role
                </label>
                <select
                  id="auth-role"
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:ring-2 focus:ring-brand-200 focus:outline-none"
                  {...authForm.register('role')}
                >
                  <option value="participant">Participant</option>
                  <option value="researcher">Researcher</option>
                </select>
              </div>
              {selectedRole === 'researcher' && (
                <div>
                  <label
                    htmlFor="auth-invite"
                    className="mb-1 block text-xs font-medium tracking-wide text-slate-600 uppercase"
                  >
                    Researcher invite code
                  </label>
                  <input
                    id="auth-invite"
                    type="password"
                    autoComplete="off"
                    placeholder="From server .env"
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-200 focus:outline-none"
                    {...authForm.register('inviteCode')}
                  />
                </div>
              )}
            </>
          )}
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-slate-900">{user.email}</span>
            <span className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-700">
              {user.role}
            </span>
          </div>
          <button
            type="button"
            onClick={logout}
            className="text-xs font-medium text-slate-600 underline hover:text-slate-900"
          >
            Sign out
          </button>
        </div>
      )}

      <form
        onSubmit={(e) => e.preventDefault()}
        className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end"
      >
        <div>
          <label
            htmlFor="participant-id"
            className="mb-1 block text-xs font-medium tracking-wide text-slate-600 uppercase"
          >
            Pseudonymous participant ID
          </label>
          <input
            id="participant-id"
            type="text"
            autoComplete="off"
            placeholder="e.g. P001"
            className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-brand-600 focus:ring-2 focus:ring-brand-200 focus:outline-none"
            {...sessionForm.register('participant', {
              required: 'Participant ID is required',
              validate: (v) => v.trim().length > 0 || 'Participant ID is required',
            })}
          />
          {sessionForm.formState.errors.participant && (
            <p className="mt-1 text-xs text-rose-700">
              {sessionForm.formState.errors.participant.message}
            </p>
          )}
        </div>

        <label
          htmlFor="consent-check"
          className="flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 hover:bg-brand-50/60"
        >
          <input
            id="consent-check"
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 accent-brand-600 focus:ring-brand-500"
            {...sessionForm.register('consent')}
          />
          <span className="font-medium">Consent given</span>
        </label>
      </form>
      <p className="text-xs text-slate-500">
        Sign in and give consent before capturing speech, eye video, or keystrokes. Use pseudonymous test IDs only — never real names.
      </p>
    </section>
  )
}

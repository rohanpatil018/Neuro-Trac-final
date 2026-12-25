import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { StatusBanner } from '../components/StatusBanner'
import { useSessionStore } from '../store/sessionStore'

interface AuthFormValues {
  email: string
  password: string
  role: 'participant' | 'researcher'
  code: string
}

export function AuthPage({ initialMode = 'login' }: { initialMode?: 'login' | 'register' }) {
  const {
    token,
    user,
    loadingAuth,
    login,
    register,
    requestResearcherCode,
    verifyAndRegisterResearcher,
    setFeedback,
  } = useSessionStore()
  const [mode, setMode] = useState<'login' | 'register'>(initialMode)
  const [codeSent, setCodeSent] = useState(false)
  const navigate = useNavigate()
  const location = useLocation()

  const {
    register: field,
    handleSubmit,
    watch,
    trigger,
    getValues,
    formState: { errors },
  } = useForm<AuthFormValues>({
    defaultValues: { email: '', password: '', role: 'participant', code: '' },
  })

  const selectedRole = watch('role')

  if (token && user) {
    const fallback = user.role === 'researcher' ? '/researcher' : '/'
    const from = (location.state as { from?: string } | null)?.from
    const target = from && from !== '/login' && from !== '/register' ? from : fallback
    return <Navigate to={target} replace />
  }

  async function handleSendCode() {
    const valid = await trigger('email')
    if (!valid) return
    const ok = await requestResearcherCode(getValues('email'))
    if (ok) {
      setCodeSent(true)
    }
  }

  async function onSubmit(values: AuthFormValues) {
    let ok = false
    if (mode === 'login') {
      ok = await login(values.email, values.password)
    } else if (values.role === 'researcher') {
      ok = await verifyAndRegisterResearcher(values.email, values.password, values.code)
    } else {
      ok = await register(values.email, values.password, 'participant')
    }
    if (ok) {
      const signedInUser = useSessionStore.getState().user
      const fallback = signedInUser?.role === 'researcher' ? '/researcher' : '/'
      const from = (location.state as { from?: string } | null)?.from
      const target = from && from !== '/login' && from !== '/register' ? from : fallback
      navigate(target, { replace: true })
    }
  }

  function switchMode(next: 'login' | 'register') {
    setMode(next)
    setCodeSent(false)
    setFeedback(null, null)
  }

  const isResearcherRegister = mode === 'register' && selectedRole === 'researcher'

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#f4f6f9] px-4 py-10">
      <div className="w-full max-w-md space-y-5">
        <div className="text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-navy-900 text-base font-bold text-white">
            NT
          </div>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">NeuroTrace</h1>
          <p className="mt-1 text-sm text-slate-600">
            Research prototype for personal behavioural baseline tracking. Not a diagnosis.
          </p>
        </div>

        <StatusBanner />

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="mb-5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`min-h-[36px] rounded-md text-sm font-medium transition-colors ${
                mode === 'login' ? 'bg-white text-navy-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`min-h-[36px] rounded-md text-sm font-medium transition-colors ${
                mode === 'register'
                  ? 'bg-white text-navy-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div>
              <label htmlFor="auth-email" className="mb-1 block text-xs font-medium text-slate-700 uppercase">
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.org"
                className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy-700 focus:ring-2 focus:ring-navy-200 focus:outline-none"
                {...field('email', { required: 'Email is required' })}
              />
              {errors.email && <p className="mt-1 text-xs text-rose-700">{errors.email.message}</p>}
            </div>

            {mode === 'register' && (
              <div>
                <label htmlFor="auth-role" className="mb-1 block text-xs font-medium text-slate-700 uppercase">
                  Account role
                </label>
                <select
                  id="auth-role"
                  className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-navy-700 focus:ring-2 focus:ring-navy-200 focus:outline-none"
                  {...field('role')}
                >
                  <option value="participant">Participant</option>
                  <option value="researcher">Researcher</option>
                </select>
              </div>
            )}

            {isResearcherRegister && (
              <div className="space-y-3 rounded-lg border border-navy-200 bg-navy-50/50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs text-slate-700">
                    Researcher signup requires email verification (10-minute single-use code).
                  </p>
                  <button
                    type="button"
                    disabled={loadingAuth}
                    onClick={() => void handleSendCode()}
                    className="min-h-[34px] rounded-md border border-navy-700 bg-white px-3 py-1 text-xs font-medium text-navy-900 hover:bg-navy-50 disabled:opacity-50"
                  >
                    {codeSent ? 'Resend code' : 'Send code'}
                  </button>
                </div>

                <div>
                  <label
                    htmlFor="auth-code"
                    className="mb-1 block text-xs font-medium text-slate-700 uppercase"
                  >
                    6-digit verification code
                  </label>
                  <input
                    id="auth-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="123456"
                    className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tracking-widest text-slate-900 placeholder:text-slate-400 focus:border-navy-700 focus:ring-2 focus:ring-navy-200 focus:outline-none"
                    {...field('code', {
                      required: 'Verification code is required',
                      pattern: { value: /^\d{6}$/, message: 'Enter the 6-digit code' },
                    })}
                  />
                  {errors.code && <p className="mt-1 text-xs text-rose-700">{errors.code.message}</p>}
                </div>
              </div>
            )}

            <div>
              <label htmlFor="auth-password" className="mb-1 block text-xs font-medium text-slate-700 uppercase">
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder="At least 8 characters"
                className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy-700 focus:ring-2 focus:ring-navy-200 focus:outline-none"
                {...field('password', {
                  required: 'Password is required',
                  minLength: { value: 8, message: 'Password must be at least 8 characters' },
                })}
              />
              {errors.password && <p className="mt-1 text-xs text-rose-700">{errors.password.message}</p>}
            </div>

            <button
              type="submit"
              disabled={loadingAuth}
              className="min-h-[42px] w-full rounded-lg bg-navy-900 px-4 py-2 text-sm font-medium text-white hover:bg-navy-800 disabled:opacity-50"
            >
              {loadingAuth
                ? 'Please wait…'
                : mode === 'login'
                  ? 'Sign in'
                  : isResearcherRegister
                    ? 'Verify & create account'
                    : 'Create account'}
            </button>
          </form>
        </div>

        <p className="text-center text-xs text-slate-500">
          Use pseudonymous test participant IDs only. Never enter real names or clinical records.
        </p>
      </div>
    </div>
  )
}

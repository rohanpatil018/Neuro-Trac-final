import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useSessionStore } from '../store/sessionStore'

interface SessionFormValues {
  participant: string
  consent: boolean
}

export function SessionBar() {
  const { user, participant, consent, setSessionConfig } = useSessionStore()
  const sessionForm = useForm<SessionFormValues>({
    defaultValues: { participant, consent },
    mode: 'onChange',
  })

  // Keep form input synchronized when researcher switches active participant from /researcher.
  useEffect(() => {
    sessionForm.reset({ participant, consent })
  }, [participant, consent, sessionForm])

  useEffect(() => {
    const subscription = sessionForm.watch((values) => {
      const nextParticipant = values.participant ?? ''
      const nextConsent = Boolean(values.consent)
      if (nextParticipant !== participant || nextConsent !== consent) {
        setSessionConfig({ participant: nextParticipant, consent: nextConsent })
      }
    })
    return () => subscription.unsubscribe()
  }, [sessionForm, participant, consent, setSessionConfig])

  return (
    <section
      aria-label="Session settings"
      className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
    >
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
            className="min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-navy-700 focus:ring-2 focus:ring-navy-200 focus:outline-none"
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
          className="flex min-h-[40px] cursor-pointer items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-800 hover:bg-navy-50"
        >
          <input
            id="consent-check"
            type="checkbox"
            className="h-4 w-4 rounded border-slate-300 accent-navy-700 focus:ring-navy-500"
            {...sessionForm.register('consent')}
          />
          <span className="font-medium">Consent given</span>
        </label>
      </form>
      <p className="mt-2 text-xs text-slate-500">
        {user?.role === 'researcher'
          ? 'Researcher mode: select a participant from the Researcher view or type an ID above.'
          : 'Consent is required before recording speech, eye video, or keystrokes. Use pseudonymous test IDs only.'}
      </p>
    </section>
  )
}
